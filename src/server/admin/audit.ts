import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db";
import { auditLogs, memberships } from "../../db/schema";
import type { Role } from "../../domain/access/contracts";

export type AuditEntityType =
  | "SYSTEM"
  | "USER"
  | "COURSE"
  | "PRACTICE"
  | "MEDIA"
  | "ROLE_APPLICATION"
  | "ASSESSMENT_QUESTION"
  | "ASSESSMENT_EXAM"
  | "ORGANIZATION_STUDENT"
  | "ORGANIZATION_API_KEY"
  | "INSTITUTE_SERVICE"
  | "SERVICE_ORDER"
  | "SERVICE_CALL"
  | "PROVIDER_COLLABORATION"
  | "EDUCATOR_AFFILIATION"
  | "ELITE_CLUB_APPLICATION"
  | "ELITE_CLUB_SERVICE"
  | "ELITE_CLUB_SERVICE_REQUEST"
  | "ELITE_CLUB_SCHEDULE";

export const auditActions = [
  "admin.bootstrap.created",
  "role_application.approved",
  "role_application.rejected",
  "elite.membership.approved",
  "elite.membership.rejected",
  "elite.service.created",
  "elite.service.published",
  "elite.service.closed",
  "elite.service.request_reviewed",
  "elite.service.request_declined",
  "elite.service.schedule_recorded",
  "elite.service.schedule_changed",
  "elite.service.schedule_cancelled",
  "elite.service.schedule_accepted",
  "elite.service.schedule_declined",
  "course.supervision.requested",
  "course.supervision.approved",
  "course.supervision.rejected",
  "course.supervision.revoked",
  "course.practice.approved",
  "course.practice.rejected",
  "course.learning_assessment.approved",
  "course.learning_assessment.rejected",
  "institute.assessment.question.created",
  "institute.assessment.question.updated",
  "institute.assessment.question.deleted",
  "admin.dena_question.created",
  "admin.dena_question.updated",
  "institute.exam.created",
  "institute.exam.updated",
  "admin.dena_exam.created",
  "institute.exam.published",
  "institute.exam.cancelled",
  "admin.dena_exam.published",
  "admin.dena_exam.cancelled",
  "institute.service.created",
  "institute.service.updated",
  "student.service_order.created",
  "student.service_order.cancelled",
  "student.profile.phone_changed",
  "institute.service_order.guardian_consent_confirmed",
  "institute.counseling_case.assigned",
  "institute.counseling_case.assignment_ended",
  "institute.private_teacher_booking.created",
  "institute.private_teacher_booking.cancelled",
  "institute.service_call.scheduled",
  "institute.service_call.started",
  "institute.service_call.ended",
  "student.service_call.ended",
  "institute.service_call.follow_up.published",
  "institute.service_call.cancelled",
  "institute.service_call.no_show",
  "provider.collaboration.requested",
  "provider.collaboration.withdrawn",
  "institute.provider_collaboration.accepted",
  "institute.provider_collaboration.rejected",
  "admin.provider_collaboration.approved",
  "admin.provider_collaboration.rejected",
  "educator.affiliation.requested",
  "educator.affiliation.withdrawn",
  "institute.educator_affiliation.approved",
  "institute.educator_affiliation.rejected",
  "institute.educator_affiliation.revoked",
  "institute.course_ownership.transferred",
] as const;
export type AuditAction = (typeof auditActions)[number];

export type AuditInput = {
  actorId: string;
  actorRole: Role;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId?: string | null;
};

const actionSet = new Set<string>(auditActions);

/** Shared record builder for direct and transaction-scoped inserts. It only
 * accepts fixed action keys; caller data such as reason text never enters logs.
 */
export function auditLogRecord(input: AuditInput) {
  if (!actionSet.has(input.action)) throw new Error("invalid_audit_action");
  return {
    actorId: input.actorId,
    actorRole: input.actorRole,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
  };
}

export async function writeAuditLog(input: AuditInput) {
  const [record] = await getDb().insert(auditLogs)
    .values(auditLogRecord(input)).returning({ id: auditLogs.id });
  return record;
}

const auditCursorSchema = z.object({
  createdAt: z.string().datetime(),
  id: z.uuid(),
}).strict();

export function encodeAuditCursor(input: { createdAt: Date | string; id: string }) {
  return Buffer.from(JSON.stringify({
    createdAt: typeof input.createdAt === "string" ? input.createdAt : input.createdAt.toISOString(),
    id: input.id,
  })).toString("base64url");
}

export function decodeAuditCursor(token: string) {
  if (token.length > 1024) return null;
  try {
    const parsed = auditCursorSchema.safeParse(
      JSON.parse(Buffer.from(token, "base64url").toString("utf8")),
    );
    if (!parsed.success) return null;
    return { createdAt: new Date(parsed.data.createdAt), id: parsed.data.id, exactCreatedAt: parsed.data.createdAt };
  } catch {
    return null;
  }
}

/** Bounded, stable keyset pagination for the admin audit panel. */
export async function getRecentAuditLogs(actorUserId: string, cursorToken?: string, action?: AuditAction) {
  if (!z.uuid().safeParse(actorUserId).success) return null;
  return getDb().transaction(async (tx) => {
    const [admin] = await tx.select({ id: memberships.id }).from(memberships).where(and(
      eq(memberships.userId, actorUserId), eq(memberships.role, "admin"), eq(memberships.status, "active"),
    )).limit(1);
    if (!admin) return null;
    const cursor = cursorToken ? decodeAuditCursor(cursorToken) : null;
    if (cursorToken && !cursor) {
      return { events: [], nextCursor: null, invalidCursor: true };
    }
    const rows = await tx.select({
      id: auditLogs.id,
      actorId: auditLogs.actorId,
      actorRole: auditLogs.actorRole,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      createdAt: auditLogs.createdAt,
      exactCreatedAt: sql<string>`to_char(${auditLogs.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
    }).from(auditLogs).where(and(
      action ? eq(auditLogs.action, action) : undefined,
      cursor ? or(
      sql`${auditLogs.createdAt} < ${cursor.exactCreatedAt}::timestamptz`,
      and(sql`${auditLogs.createdAt} = ${cursor.exactCreatedAt}::timestamptz`,
        lt(auditLogs.id, cursor.id)),
    ) : undefined))
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(51);
    const selected = rows.slice(0, 50);
    const events = selected.map(({ id, actorId, actorRole, action, entityType, entityId, createdAt }) =>
      ({ id, actorId, actorRole, action, entityType, entityId, createdAt }));
    const last = selected.at(-1);
    return {
      events,
      nextCursor: rows.length > 50 && last
        ? encodeAuditCursor({ createdAt: last.exactCreatedAt, id: last.id })
        : null,
      invalidCursor: false,
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}
