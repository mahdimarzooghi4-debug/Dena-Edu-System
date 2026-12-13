import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  auditLogs, educatorInstituteAffiliations as affiliation, independentEducatorProfiles as educator,
  instituteServiceOrders as order, memberships, privateTeacherBookings as booking, serviceTimeLedger, verifiedEntities,
} from "@/db/schema";
import { auditLogRecord } from "@/server/admin/audit";
import type { FinancialJournalTransaction } from "@/server/finance/ledger";

export const privateBookingInput = z.object({
  orderId: z.uuid(), affiliationId: z.uuid(), localTime: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  durationMinutes: z.number().int().min(1).max(100_000),
}).strict();

export class PrivateTeacherBookingError extends Error {
  constructor(readonly code: "unavailable" | "invalid_time" | "busy") { super(code); }
}

const validityMilliseconds = 86_400_000;
const ready = (value: { paidAt: Date | null; validityDays: number | null; includedMinutes: number | null;
  guardianConsentRequired: boolean; guardianConsentConfirmedAt: Date | null }, at: Date) => Boolean(
  value.paidAt && value.validityDays !== null && value.includedMinutes &&
  Number(value.paidAt) + value.validityDays * validityMilliseconds >= Number(at) &&
  (!value.guardianConsentRequired || value.guardianConsentConfirmedAt),
);

export function bookingTimeTehran(localTime: string, now: Date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(localTime);
  if (!match) throw new PrivateTeacherBookingError("invalid_time");
  const at = new Date(localTime + ":00+03:30");
  const echoed = new Date(Number(at) + 210 * 60_000);
  if (!Number.isFinite(Number(at)) || Number(at) <= Number(now) ||
    echoed.toISOString().slice(0, 16) !== localTime) throw new PrivateTeacherBookingError("invalid_time");
  return at;
}

async function member(tx: FinancialJournalTransaction, actor: string, instituteId: string) {
  const [row] = await tx.select({ id: memberships.id }).from(memberships)
    .innerJoin(verifiedEntities, and(eq(verifiedEntities.id, memberships.instituteId), eq(verifiedEntities.role, "institute")))
    .where(and(eq(memberships.userId, actor), eq(memberships.status, "active"),
      eq(memberships.role, "institute"), eq(memberships.instituteId, instituteId))).limit(1)
    .for("share", { of: memberships });
  if (!row) throw new PrivateTeacherBookingError("unavailable");
}

export async function schedulePrivateTeacher(actor: string, input: unknown, now = new Date()) {
  const parsed = privateBookingInput.parse(input);
  const at = bookingTimeTehran(parsed.localTime, now);
  const end = new Date(Number(at) + parsed.durationMinutes * 60_000);
  return getDb().transaction(async (tx) => {
    const [context] = await tx.select().from(order).where(and(eq(order.id, parsed.orderId),
      eq(order.categorySnapshot, "private_tutoring"))).limit(1).for("update");
    if (!context) throw new PrivateTeacherBookingError("unavailable");
    await member(tx, actor, context.instituteId);
    if (context.status !== "paid" || !ready(context, end)) throw new PrivateTeacherBookingError("unavailable");
    const [balance] = await tx.select({ seconds: sql<number>`coalesce(sum(case when ${serviceTimeLedger.eventType} = 'grant' then ${serviceTimeLedger.seconds} else -${serviceTimeLedger.seconds} end), 0)::int` }).from(serviceTimeLedger).where(eq(serviceTimeLedger.serviceOrderId, context.id));
    if (!balance || balance.seconds < parsed.durationMinutes * 60) throw new PrivateTeacherBookingError("unavailable");
    const [teacher] = await tx.select({ id: affiliation.id, profileId: educator.id })
      .from(affiliation).innerJoin(educator, eq(educator.id, affiliation.educatorProfileId))
      .innerJoin(memberships, and(eq(memberships.userId, educator.userId), eq(memberships.status, "active"), eq(memberships.role, "student")))
      .where(and(eq(affiliation.id, parsed.affiliationId), eq(affiliation.instituteId, context.instituteId),
        eq(affiliation.status, "approved"), sql`${educator.userId} <> ${context.studentUserId}`))
      .limit(1).for("share", { of: [affiliation, memberships] });
    if (!teacher) throw new PrivateTeacherBookingError("unavailable");
    // All appointments for this educator serialize across institute scopes.
    // The overlap SELECT is a separate statement after the transaction lock.
    // Conflicting records are never returned to the calling institute.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"dena-private-teacher-booking-v1:" + teacher.profileId}, 0))`);
    const [current] = await tx.select().from(booking).where(and(eq(booking.orderId, context.id), isNull(booking.cancelledAt))).limit(1);
    if (current?.affiliationId === teacher.id && Number(current.scheduledAt) === Number(at) && current.durationMinutes === parsed.durationMinutes) return current.id;
    if (current) throw new PrivateTeacherBookingError("busy");
    const [overlap] = await tx.select({ id: booking.id }).from(booking).where(and(
      eq(booking.educatorProfileId, teacher.profileId), isNull(booking.cancelledAt), lt(booking.scheduledAt, end),
      or(
        // Historical appointments have no known duration: do not infer one or
        // book across an outstanding legacy start. Past legacy starts do not block.
        and(isNull(booking.durationMinutes), gte(booking.scheduledAt, now)),
        sql`${booking.scheduledAt} + (${booking.durationMinutes} * interval '1 minute') > ${at.toISOString()}::timestamptz`,
      ),
    )).limit(1);
    if (overlap) throw new PrivateTeacherBookingError("busy");
    const [created] = await tx.insert(booking).values({
      orderId: context.id, affiliationId: teacher.id, educatorProfileId: teacher.profileId, scheduledAt: at, durationMinutes: parsed.durationMinutes,
    }).onConflictDoNothing().returning({ id: booking.id });
    if (!created) throw new PrivateTeacherBookingError("busy");
    await tx.insert(auditLogs).values(auditLogRecord({
      actorId: actor, actorRole: "institute", action: "institute.private_teacher_booking.created",
      entityType: "SERVICE_ORDER", entityId: context.id,
    }));
    return created.id;
  }, { isolationLevel: "read committed" });
}

export async function cancelPrivateTeacher(actor: string, orderId: string, bookingId: string, now = new Date()) {
  await getDb().transaction(async (tx) => {
    const [context] = await tx.select({ id: order.id, instituteId: order.instituteId }).from(order)
      .where(and(eq(order.id, orderId), eq(order.categorySnapshot, "private_tutoring"))).limit(1).for("update");
    if (!context) throw new PrivateTeacherBookingError("unavailable");
    await member(tx, actor, context.instituteId);
    const [record] = await tx.select({ id: booking.id, cancelledAt: booking.cancelledAt, scheduledAt: booking.scheduledAt })
      .from(booking).where(and(eq(booking.id, bookingId), eq(booking.orderId, context.id))).limit(1).for("update");
    if (!record) throw new PrivateTeacherBookingError("unavailable");
    if (record.cancelledAt) return;
    if (record.scheduledAt <= now) throw new PrivateTeacherBookingError("unavailable");
    await tx.update(booking).set({ cancelledAt: now }).where(eq(booking.id, record.id));
    await tx.insert(auditLogs).values(auditLogRecord({
      actorId: actor, actorRole: "institute", action: "institute.private_teacher_booking.cancelled",
      entityType: "SERVICE_ORDER", entityId: orderId,
    }));
  });
}

const consent = or(eq(order.guardianConsentRequired, false), isNotNull(order.guardianConsentConfirmedAt));
const notExpired = sql`${order.paidAt} + (${order.validityDays} * interval '1 day') >= now()`;

export async function getPrivateTeacherInstituteWorkspace(actor: string) {
  const db = getDb();
  const scope = db.select({ id: verifiedEntities.id }).from(verifiedEntities)
    .innerJoin(memberships, eq(memberships.instituteId, verifiedEntities.id))
    .where(and(eq(memberships.userId, actor), eq(memberships.role, "institute"),
      eq(memberships.status, "active"), eq(verifiedEntities.role, "institute")));
  const orders = await db.select({
    id: order.id, instituteId: order.instituteId, serviceTitle: order.serviceTitleSnapshot,
    createdAt: order.createdAt, bookingId: booking.id, scheduledAt: booking.scheduledAt, durationMinutes: booking.durationMinutes, teacherName: educator.displayName,
    affiliationStatus: affiliation.status,
  }).from(order).leftJoin(booking, and(eq(booking.orderId, order.id), isNull(booking.cancelledAt)))
    .leftJoin(affiliation, and(eq(affiliation.id, booking.affiliationId), eq(affiliation.instituteId, order.instituteId)))
    .leftJoin(educator, eq(educator.id, affiliation.educatorProfileId))
    .where(and(inArray(order.instituteId, scope), eq(order.status, "paid"), eq(order.categorySnapshot, "private_tutoring"),
      consent, notExpired, isNotNull(order.includedMinutes)))
    .orderBy(desc(order.createdAt), desc(order.id)).limit(100);
  const teachers = await db.select({
    id: affiliation.id, instituteId: affiliation.instituteId, displayName: educator.displayName,
  }).from(affiliation).innerJoin(educator, eq(educator.id, affiliation.educatorProfileId))
    .innerJoin(memberships, and(eq(memberships.userId, educator.userId), eq(memberships.status, "active"), eq(memberships.role, "student")))
    .where(and(inArray(affiliation.instituteId, scope), eq(affiliation.status, "approved")))
    .orderBy(asc(educator.displayName), asc(affiliation.id)).limit(200);
  return { orders, teachers };
}

export async function getPrivateTeacherAppointments(actor: string) {
  const db = getDb();
  return db.select({
    id: booking.id, scheduledAt: booking.scheduledAt, durationMinutes: booking.durationMinutes, serviceTitle: order.serviceTitleSnapshot,
  }).from(booking).innerJoin(order, eq(booking.orderId, order.id))
    .innerJoin(affiliation, and(eq(booking.affiliationId, affiliation.id), eq(affiliation.instituteId, order.instituteId),
      eq(affiliation.educatorProfileId, booking.educatorProfileId)))
    .innerJoin(educator, eq(educator.id, affiliation.educatorProfileId))
    .innerJoin(memberships, and(eq(memberships.userId, educator.userId), eq(memberships.status, "active"), eq(memberships.role, "student")))
    .where(and(eq(educator.userId, actor), eq(affiliation.status, "approved"), eq(order.status, "paid"),
      eq(order.categorySnapshot, "private_tutoring"), consent, notExpired,
      gt(booking.scheduledAt, new Date()), isNull(booking.cancelledAt)))
    .orderBy(asc(booking.scheduledAt), asc(booking.id)).limit(100);
}

export async function getStudentPrivateTeacherAppointment(actor: string, orderId: string) {
  const [result] = await getDb().select({
    id: booking.id, teacherName: educator.displayName, scheduledAt: booking.scheduledAt, durationMinutes: booking.durationMinutes,
  }).from(booking).innerJoin(order, eq(booking.orderId, order.id))
    .innerJoin(affiliation, and(eq(booking.affiliationId, affiliation.id), eq(affiliation.instituteId, order.instituteId),
      eq(affiliation.educatorProfileId, booking.educatorProfileId)))
    .innerJoin(educator, eq(educator.id, affiliation.educatorProfileId))
    .innerJoin(memberships, and(eq(memberships.userId, educator.userId), eq(memberships.status, "active"), eq(memberships.role, "student")))
    .where(and(eq(order.id, orderId), eq(order.studentUserId, actor), eq(affiliation.status, "approved"),
      eq(order.categorySnapshot, "private_tutoring"), eq(order.status, "paid"), consent, notExpired,
      isNull(booking.cancelledAt))).limit(1);
  return result ?? null;
}
