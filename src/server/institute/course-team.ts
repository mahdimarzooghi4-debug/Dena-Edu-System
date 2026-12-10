import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db";
import {
  courseTeamMembers,
  courses,
  memberships,
  user,
} from "../../db/schema";

export const courseTeamAssignmentInput = z.object({
  memberUserId: z.uuid(),
  role: z.enum(["teacher", "academic_supporter", "counselor"]),
}).strict();

export const courseTeamSessionRequestPolicyInput = z.object({
  enabled: z.boolean(),
}).strict();

export type CourseTeamAssignmentInput =
  z.infer<typeof courseTeamAssignmentInput>;

type TeamTransaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

async function instituteScope(
  tx: TeamTransaction,
  instituteUserId: string,
  courseId: string,
  mutation: boolean,
) {
  // Serialize assignment writes and ownership changes on the course row.
  // NO KEY UPDATE remains compatible with FK key-share locks.
  const courseQuery = tx.select({
    courseId: courses.id,
    instituteId: courses.responsibleInstituteId,
  }).from(courses).where(eq(courses.id, courseId)).limit(1);
  const [scope] = mutation ? await courseQuery.for("no key update") : await courseQuery;
  if (!scope) return null;
  const membershipQuery = tx.select({ id: memberships.id }).from(memberships)
    .where(and(
      eq(memberships.userId, instituteUserId),
      eq(memberships.role, "institute"),
      eq(memberships.status, "active"),
      eq(memberships.instituteId, scope.instituteId),
    )).limit(1);
  const [active] = mutation ? await membershipQuery.for("share") : await membershipQuery;
  return active ? scope : null;
}

/** Institute-facing list. Contact/auth data is deliberately absent. */
export async function getInstituteCourseTeam(
  instituteUserId: string,
  courseId: string,
) {
  return getDb().transaction(async (tx) => {
    const scope = await instituteScope(tx, instituteUserId, courseId, false);
    if (!scope) return null;

    return tx.select({
      teamMemberId: courseTeamMembers.id,
      memberUserId: courseTeamMembers.memberUserId,
      name: user.name,
      role: courseTeamMembers.role,
      status: courseTeamMembers.status,
      assignedAt: courseTeamMembers.assignedAt,
      endedAt: courseTeamMembers.endedAt,
      studentSessionRequestsEnabled:
        courseTeamMembers.studentSessionRequestsEnabled,
    }).from(courseTeamMembers)
      .innerJoin(user, eq(user.id, courseTeamMembers.memberUserId))
      .where(and(eq(courseTeamMembers.courseId, courseId),
        eq(courseTeamMembers.instituteId, scope.instituteId)));
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

/**
 * The institute defines the role on the course. The assignee does not gain a
 * global Dena role, and the client cannot choose an institute scope.
 */
export async function assignInstituteCourseTeamMember(
  instituteUserId: string,
  courseId: string,
  input: CourseTeamAssignmentInput,
) {
  const db = getDb();

  return db.transaction(async (tx) => {
    const scope = await instituteScope(tx, instituteUserId, courseId, true);
    if (!scope) return null;

    const [target] = await tx.select({ id: user.id }).from(user)
      .where(eq(user.id, input.memberUserId))
      .limit(1);
    if (!target) return null;

    const [existing] = await tx.select({
      id: courseTeamMembers.id,
      instituteId: courseTeamMembers.instituteId,
      status: courseTeamMembers.status,
    }).from(courseTeamMembers)
      .where(and(
        eq(courseTeamMembers.courseId, courseId),
        eq(courseTeamMembers.memberUserId, input.memberUserId),
        eq(courseTeamMembers.role, input.role),
      ))
      .limit(1)
      .for("update");

    if (existing && existing.instituteId !== scope.instituteId) return null;

    if (existing?.status === "active") {
      return { teamMemberId: existing.id, replayed: true };
    }

    if (existing?.status === "inactive") {
      const [reactivated] = await tx.update(courseTeamMembers).set({
        status: "active",
        endedAt: null,
        studentSessionRequestsEnabled: false,
        assignedByInstituteUserId: instituteUserId,
        assignedAt: new Date(),
      }).where(eq(courseTeamMembers.id, existing.id))
        .returning({ id: courseTeamMembers.id });
      if (!reactivated) throw new Error("course_team_reactivation_failed");
      return { teamMemberId: reactivated.id, replayed: false };
    }

    const [created] = await tx.insert(courseTeamMembers).values({
      courseId,
      instituteId: scope.instituteId,
      memberUserId: input.memberUserId,
      role: input.role,
      assignedByInstituteUserId: instituteUserId,
    }).returning({ id: courseTeamMembers.id });

    if (!created) throw new Error("course_team_assignment_failed");
    return { teamMemberId: created.id, replayed: false };
  });
}

export async function deactivateInstituteCourseTeamMember(
  instituteUserId: string,
  courseId: string,
  teamMemberId: string,
) {
  return getDb().transaction(async (tx) => {
    const scope = await instituteScope(tx, instituteUserId, courseId, true);
    if (!scope) return null;

    const [updated] = await tx.update(courseTeamMembers).set({
      status: "inactive",
      endedAt: new Date(),
      studentSessionRequestsEnabled: false,
    }).where(and(
      eq(courseTeamMembers.id, teamMemberId),
      eq(courseTeamMembers.courseId, courseId),
      eq(courseTeamMembers.instituteId, scope.instituteId),
      eq(courseTeamMembers.status, "active"),
    )).returning({ id: courseTeamMembers.id });

    return updated ? { teamMemberId: updated.id } : null;
  });
}


export async function setInstituteCourseTeamSessionRequestPolicy(
  instituteUserId: string,
  courseId: string,
  teamMemberId: string,
  enabled: boolean,
) {
  return getDb().transaction(async (tx) => {
    const scope = await instituteScope(tx, instituteUserId, courseId, true);
    if (!scope) return null;

    const [updated] = await tx.update(courseTeamMembers).set({
      studentSessionRequestsEnabled: enabled,
    }).where(and(
      eq(courseTeamMembers.id, teamMemberId),
      eq(courseTeamMembers.courseId, courseId),
      eq(courseTeamMembers.instituteId, scope.instituteId),
      eq(courseTeamMembers.role, "academic_supporter"),
      eq(courseTeamMembers.status, "active"),
    )).returning({
      teamMemberId: courseTeamMembers.id,
      studentSessionRequestsEnabled:
        courseTeamMembers.studentSessionRequestsEnabled,
    });

    return updated ?? null;
  });
}
