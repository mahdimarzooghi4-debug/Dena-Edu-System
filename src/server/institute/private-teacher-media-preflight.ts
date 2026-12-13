import { and, eq, exists, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  educatorInstituteAffiliations as affiliation, independentEducatorProfiles as educator,
  instituteServiceOrders as order, memberships, privateTeacherBookings as booking, serviceTimeLedger,
  verifiedEntities,
} from "@/db/schema";

/**
 * Internal appointment policy only, deliberately not wired to an HTTP endpoint.
 * A successful snapshot is NOT authority to issue media credentials: target
 * infrastructure must enforce pre-admission rechecks and revoke unused,
 * refreshed and reconnect tokens at a cutoff. See dena-livekit-admission-contract.
 */
export async function inspectPrivateTeacherMediaEligibility(actorId: string, appointmentId: string, now = new Date()) {
  if (!z.uuid().safeParse(actorId).success || !z.uuid().safeParse(appointmentId).success ||
      !Number.isFinite(now.getTime())) return null;
  const db = getDb();
  const activeStudent = (userId: typeof order.studentUserId | typeof educator.userId) => db
    .select({ id: memberships.id }).from(memberships)
    .where(and(eq(memberships.userId, userId), eq(memberships.role, "student"), eq(memberships.status, "active")));
  const ends = sql`${booking.scheduledAt} + (${booking.durationMinutes} * interval '1 minute')`;
  const [record] = await db.select({
    id: booking.id, startsAt: booking.scheduledAt, duration: booking.durationMinutes,
    studentUserId: order.studentUserId,
  }).from(booking)
    .innerJoin(order, eq(booking.orderId, order.id))
    .innerJoin(affiliation, and(eq(booking.affiliationId, affiliation.id),
      eq(affiliation.educatorProfileId, booking.educatorProfileId), eq(affiliation.instituteId, order.instituteId)))
    .innerJoin(educator, eq(educator.id, affiliation.educatorProfileId))
    .innerJoin(verifiedEntities, and(eq(verifiedEntities.id, order.instituteId), eq(verifiedEntities.role, "institute")))
    .where(and(
      eq(booking.id, appointmentId), isNull(booking.cancelledAt), isNotNull(booking.durationMinutes),
      lte(booking.scheduledAt, now), sql`${ends} > ${now.toISOString()}::timestamptz`,
      eq(affiliation.status, "approved"), sql`${educator.userId} <> ${order.studentUserId}`,
      or(eq(order.studentUserId, actorId), eq(educator.userId, actorId)),
      exists(activeStudent(order.studentUserId)), exists(activeStudent(educator.userId)),
      eq(order.categorySnapshot, "private_tutoring"), eq(order.status, "paid"),
      isNotNull(order.paidAt), isNotNull(order.validityDays), isNotNull(order.includedMinutes),
      or(eq(order.guardianConsentRequired, false), isNotNull(order.guardianConsentConfirmedAt)),
      sql`${order.paidAt} <= ${booking.scheduledAt} AND ${order.paidAt} + (${order.validityDays} * interval '24 hours') >= ${ends}`,
      sql`(SELECT coalesce(sum(CASE WHEN l.event_type = 'grant' THEN l.seconds ELSE -l.seconds END), 0)
          FROM ${serviceTimeLedger} l WHERE l.service_order_id = ${order.id}) >= ${booking.durationMinutes} * 60`,
    )).limit(1);
  if (!record || record.duration === null) return null;
  return {
    appointmentId: record.id,
    side: actorId === record.studentUserId ? "student" as const : "assigned_educator" as const,
    startsAt: record.startsAt,
    endsAt: new Date(record.startsAt.getTime() + record.duration * 60_000),
  };
}
