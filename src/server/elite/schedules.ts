import { and, desc, eq, exists, inArray, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  auditLogs, denaEliteIntake, eliteServiceOffers as offers, eliteServiceRequests as requests,
  eliteServiceSchedules as schedules, eliteServiceScheduleResponses as responses, memberships,
} from "@/db/schema";
import { eliteScheduleCategories, parseEliteTehranTime } from "@/domain/access/elite-service-schedule";
import { auditLogRecord } from "@/server/admin/audit";
import {
  activeEliteRole, approvedEliteMember, EliteServiceError, eliteServicesEnabled,
  type EliteServiceTx,
} from "./services";

export const eliteSchedulesEnabled = () => eliteServicesEnabled() && process.env.DENA_ELITE_SERVICE_SCHEDULING_ENABLED === "1";

export const eliteScheduleResponsesEnabled = () => eliteSchedulesEnabled() && process.env.DENA_ELITE_SERVICE_SCHEDULE_RESPONSE_ENABLED === "1";

const uuid = z.uuid();
const revision = z.union([
  z.number().int().min(0).max(2147483646),
  z.string().regex(/^(0|[1-9]\d{0,9})$/).transform(Number).pipe(z.number().int().min(0).max(2147483646)),
]);
export const eliteScheduleCommand = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["schedule", "reschedule"]), requestId: uuid, expectedRevision: revision,
    tehranTime: z.string().length(16).refine((value) => parseEliteTehranTime(value) !== null) }).strict(),
  z.object({ action: z.literal("cancel"), requestId: uuid, expectedRevision: revision }).strict(),
]);

export const eliteScheduleResponseCommand = z.object({
  requestId: uuid,
  expectedRevision: revision.refine((value) => value > 0),
  decision: z.enum(["accepted", "declined"]),
}).strict();

function demandScheduling() {
  if (!eliteSchedulesEnabled()) throw new EliteServiceError(404);
}

function latestSchedule(tx: EliteServiceTx) {
  return tx.select({
    id: schedules.id, revision: schedules.revision, action: schedules.action, startsAt: schedules.startsAt,
  }).from(schedules).where(eq(schedules.requestId, requests.id))
    .orderBy(desc(schedules.revision)).limit(1).as("latest_elite_schedule");
}

export async function listAdminEliteScheduleTargets(actorId: string, before?: string) {
  demandScheduling();
  return getDb().transaction(async (tx) => {
    if (!(await activeEliteRole(tx, actorId, "admin")).length) return null;
    const activeStudent = tx.select({ id: memberships.id }).from(memberships).where(and(
      eq(memberships.userId, denaEliteIntake.studentUserId), eq(memberships.role, "student"), eq(memberships.status, "active"),
    ));
    const latest = latestSchedule(tx);
    const rows = await tx.select({ id: requests.id, title: offers.title, category: offers.category,
      revision: latest.revision, action: latest.action, startsAt: latest.startsAt, decision: responses.decision,
    }).from(requests).innerJoin(offers, eq(offers.id, requests.offerId))
      .innerJoin(denaEliteIntake, eq(denaEliteIntake.id, requests.applicationId))
      .leftJoinLateral(latest, sql`true`)
      .leftJoin(responses, eq(responses.scheduleId, latest.id))
      .where(and(eq(requests.status, "reviewed"), eq(denaEliteIntake.status, "approved"),
        ne(denaEliteIntake.studentUserId, actorId), exists(activeStudent),
        inArray(offers.category, [...eliteScheduleCategories]),
        before && uuid.safeParse(before).success ? lt(requests.id, before) : undefined))
      .orderBy(desc(requests.id)).limit(21);
    return { items: rows.slice(0, 20), next: rows.length > 20 ? rows[19].id : null };
  });
}

export async function listOwnEliteServiceSchedules(studentId: string, requestIds: string[]) {
  demandScheduling();
  const ids = requestIds.filter((id) => uuid.safeParse(id).success).slice(0, 20);
  if (!ids.length) return [];
  return getDb().transaction(async (tx) => {
    const member = await approvedEliteMember(tx, studentId);
    if (!member) return [];
    const latest = latestSchedule(tx);
    return tx.select({
      requestId: requests.id, action: latest.action, startsAt: latest.startsAt, revision: latest.revision,
      decision: responses.decision, canRespond: sql<boolean>`coalesce(${latest.startsAt} > clock_timestamp(), false)`,
    }).from(requests).innerJoinLateral(latest, sql`true`)
      .leftJoin(responses, eq(responses.scheduleId, latest.id)).where(and(
      inArray(requests.id, ids), eq(requests.applicationId, member.id), eq(requests.status, "reviewed"),
    ));
  });
}

export async function recordEliteServiceSchedule(actorId: string, raw: z.infer<typeof eliteScheduleCommand>) {
  demandScheduling();
  return getDb().transaction(async (tx) => {
    if (!(await activeEliteRole(tx, actorId, "admin")).length) throw new EliteServiceError(403);
    const [target] = await tx.select({ id: requests.id, offerId: requests.offerId, applicationId: requests.applicationId,
      studentId: denaEliteIntake.studentUserId, category: offers.category,
    }).from(requests).innerJoin(offers, eq(offers.id, requests.offerId))
      .innerJoin(denaEliteIntake, eq(denaEliteIntake.id, requests.applicationId))
      .where(and(eq(requests.id, raw.requestId), eq(requests.status, "reviewed"),
        inArray(offers.category, [...eliteScheduleCategories]))).limit(1).for("update", { of: requests });
    if (!target) throw new EliteServiceError(404);
    if (target.studentId === actorId) throw new EliteServiceError(403);
    const member = await approvedEliteMember(tx, target.studentId);
    if (!member || member.id !== target.applicationId) throw new EliteServiceError(409);
    const [last] = await tx.select({ revision: schedules.revision, action: schedules.action, startsAt: schedules.startsAt })
      .from(schedules).where(eq(schedules.requestId, target.id)).orderBy(desc(schedules.revision)).limit(1);
    const active = Boolean(last && last.action !== "cancel");
    if (raw.expectedRevision !== (last?.revision ?? 0) || active === (raw.action === "schedule")) throw new EliteServiceError(409);
    const time = raw.action === "cancel" ? null : parseEliteTehranTime(raw.tehranTime);
    const [databaseClock] = await tx.execute<{ millis: string }>(sql`SELECT extract(epoch from now()) * 1000 AS millis`);
    const nowMillis = Number(databaseClock?.millis);
    if (raw.action !== "cancel" && (!time || !Number.isFinite(nowMillis) || time.valueOf() <= nowMillis || time.valueOf() === last?.startsAt?.valueOf())) throw new EliteServiceError(409);
    const [event] = await tx.insert(schedules).values({
      requestId: target.id, offerId: target.offerId, category: target.category,
      revision: (last?.revision ?? 0) + 1, action: raw.action, startsAt: time, recordedBy: actorId,
    }).returning({ id: schedules.id, revision: schedules.revision });
    await tx.insert(auditLogs).values(auditLogRecord({
      actorId, actorRole: "admin", entityId: event.id, entityType: "ELITE_CLUB_SCHEDULE",
      action: raw.action === "schedule" ? "elite.service.schedule_recorded"
        : raw.action === "reschedule" ? "elite.service.schedule_changed" : "elite.service.schedule_cancelled",
    }));
    return event;
  });
}

/** Serializes with the administrator's edit on the same request row. */
export async function respondToEliteSchedule(studentId: string, command: z.infer<typeof eliteScheduleResponseCommand>) {
  if (!eliteScheduleResponsesEnabled()) throw new EliteServiceError(404);
  return getDb().transaction(async (tx) => {
    const [target] = await tx.select({ id: requests.id, applicationId: requests.applicationId })
      .from(requests).innerJoin(offers, eq(offers.id, requests.offerId))
      .innerJoin(denaEliteIntake, eq(denaEliteIntake.id, requests.applicationId))
      .where(and(eq(requests.id, command.requestId), eq(denaEliteIntake.studentUserId, studentId),
        eq(requests.status, "reviewed"), inArray(offers.category, [...eliteScheduleCategories])))
      .limit(1).for("update", { of: requests });
    if (!target) throw new EliteServiceError(404);
    const member = await approvedEliteMember(tx, studentId);
    if (!member || member.id !== target.applicationId) throw new EliteServiceError(403);
    const [current] = await tx.select({ id: schedules.id, revision: schedules.revision, startsAt: schedules.startsAt,
      actionable: sql<boolean>`coalesce(${schedules.startsAt} > clock_timestamp(), false)`,
    }).from(schedules).where(eq(schedules.requestId, target.id)).orderBy(desc(schedules.revision)).limit(1);
    if (!current?.startsAt || !current.actionable || current.revision !== command.expectedRevision) throw new EliteServiceError(409);
    const [existing] = await tx.select({ decision: responses.decision }).from(responses)
      .where(eq(responses.scheduleId, current.id)).limit(1);
    if (existing) {
      if (existing.decision !== command.decision) throw new EliteServiceError(409);
      return existing;
    }
    const [recorded] = await tx.insert(responses).values({ scheduleId: current.id, decision: command.decision,
      respondedAt: sql`clock_timestamp()` }).returning({ decision: responses.decision, respondedAt: responses.respondedAt });
    if (recorded.respondedAt.valueOf() >= current.startsAt.valueOf()) throw new EliteServiceError(409);
    await tx.insert(auditLogs).values(auditLogRecord({
      actorId: studentId, actorRole: "student", entityId: current.id, entityType: "ELITE_CLUB_SCHEDULE",
      action: command.decision === "accepted" ? "elite.service.schedule_accepted" : "elite.service.schedule_declined",
    }));
    return { decision: recorded.decision };
  });
}
