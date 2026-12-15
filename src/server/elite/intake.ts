import { and, asc, eq, exists, inArray, ne, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { auditLogs, denaEliteIntake, memberships } from "@/db/schema";

import { auditLogRecord } from "@/server/admin/audit";

export const eliteIntakeEnabled = () => process.env.DENA_ELITE_INTAKE_ENABLED === "1";

export class EliteIntakeError extends Error {
  constructor(readonly status: 403 | 404 | 409) { super("Elite intake unavailable"); }
}

const ownProjection = {
  id: denaEliteIntake.id, status: denaEliteIntake.status, submittedAt: denaEliteIntake.submittedAt,
  reviewedAt: denaEliteIntake.reviewedAt, decidedAt: denaEliteIntake.decidedAt,
};

export async function getOwnEliteIntake(studentId: string) {
  const db = getDb();
  const authorized = db.select({ id: memberships.id }).from(memberships)
    .where(and(eq(memberships.userId, studentId), eq(memberships.role, "student"),
      eq(memberships.status, "active")));
  const [record] = await db.select(ownProjection).from(denaEliteIntake)
    .where(and(eq(denaEliteIntake.studentUserId, studentId), exists(authorized))).limit(1);
  return record ?? null;
}

export async function submitEliteIntake(studentId: string) {
  return getDb().transaction(async (tx) => {
    const [active] = await tx.select({ id: memberships.id }).from(memberships)
      .where(and(eq(memberships.userId, studentId), eq(memberships.role, "student"),
        eq(memberships.status, "active"))).limit(1).for("share");
    if (!active) throw new EliteIntakeError(403);
    const [created] = await tx.insert(denaEliteIntake).values({ studentUserId: studentId })
      .onConflictDoNothing({ target: denaEliteIntake.studentUserId }).returning(ownProjection);
    if (created) return { application: created, created: true };
    const [existing] = await tx.select(ownProjection).from(denaEliteIntake)
      .where(eq(denaEliteIntake.studentUserId, studentId)).limit(1);
    if (!existing) throw new EliteIntakeError(409);
    return { application: existing, created: false };
  });
}

export async function listPendingEliteIntake(reviewerId: string) {
  const db = getDb();
  const authorized = db.select({ id: memberships.id }).from(memberships)
    .where(and(eq(memberships.userId, reviewerId), eq(memberships.role, "admin"),
      eq(memberships.status, "active")));
  const activeApplicant = db.select({ id: memberships.id }).from(memberships)
    .where(and(eq(memberships.userId, denaEliteIntake.studentUserId), eq(memberships.role, "student"),
      eq(memberships.status, "active")));
  return db.select({ id: denaEliteIntake.id, submittedAt: denaEliteIntake.submittedAt, status: denaEliteIntake.status })
    .from(denaEliteIntake).where(and(inArray(denaEliteIntake.status, ["submitted", "reviewed"]),
      ne(denaEliteIntake.studentUserId, reviewerId), exists(authorized), exists(activeApplicant)))
    .orderBy(asc(denaEliteIntake.submittedAt), asc(denaEliteIntake.id)).limit(50);
}

export type EliteMembershipDecision = "approved" | "rejected";

async function transitionEliteIntake(
  reviewerId: string, applicationId: string, action: "reviewed" | EliteMembershipDecision,
) {
  return getDb().transaction(async (tx) => {
    const [active] = await tx.select({ id: memberships.id }).from(memberships)
      .where(and(eq(memberships.userId, reviewerId), eq(memberships.role, "admin"),
        eq(memberships.status, "active"))).limit(1).for("share");
    if (!active) throw new EliteIntakeError(403);
    const [application] = await tx.select().from(denaEliteIntake)
      .where(eq(denaEliteIntake.id, applicationId)).limit(1).for("update");
    if (!application) throw new EliteIntakeError(404);
    if (application.studentUserId === reviewerId) throw new EliteIntakeError(403);
    if (application.status !== "submitted" && (action === "reviewed" || application.status !== "reviewed")) {
      throw new EliteIntakeError(409);
    }
    const [student] = await tx.select({ id: memberships.id }).from(memberships)
      .where(and(eq(memberships.userId, application.studentUserId), eq(memberships.role, "student"),
        eq(memberships.status, "active"))).limit(1).for("share");
    if (!student) throw new EliteIntakeError(409);
    if (action === "reviewed") {
      await tx.update(denaEliteIntake).set({
        status: "reviewed", reviewedBy: reviewerId, reviewedAt: sql`greatest(now(), ${denaEliteIntake.submittedAt})`,
      }).where(eq(denaEliteIntake.id, applicationId));
      return;
    }
    await tx.update(denaEliteIntake).set({
      status: action, decidedBy: reviewerId,
      decidedAt: sql`greatest(now(), ${denaEliteIntake.submittedAt}, ${denaEliteIntake.reviewedAt})`,
    }).where(eq(denaEliteIntake.id, applicationId));
    await tx.insert(auditLogs).values(auditLogRecord({
      actorId: reviewerId, actorRole: "admin", entityType: "ELITE_CLUB_APPLICATION",
      entityId: applicationId, action: action === "approved" ? "elite.membership.approved" : "elite.membership.rejected",
    }));
  });
}

export function reviewEliteIntake(reviewerId: string, applicationId: string) {
  return transitionEliteIntake(reviewerId, applicationId, "reviewed");
}

export function decideEliteMembership(reviewerId: string, applicationId: string, decision: EliteMembershipDecision) {
  return transitionEliteIntake(reviewerId, applicationId, decision);
}
