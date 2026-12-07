import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { getDb } from "../../db";
import { courseTeamMembers, courses, memberships, studentEnrollments, supervisionGrants, user } from "../../db/schema";

export type DirectoryRole = "teacher" | "academic_supporter";
type Filters = { query?: string; status?: "active" | "inactive"; cursor?: string; assignmentId?: string };

/** Read-only course assignments. Filter before pagination, recheck current
 * actor membership and exact institute/course scope in the SQL statement.
 * Counts are course enrollments, never individual supporter caseloads. */
export async function getInstituteTeamDirectory(
  actorUserId: string, instituteIds: readonly string[], role: DirectoryRole, filters: Filters = {},
) {
  if (!instituteIds.length) return { rows: [], nextCursor: null };
  const result = await getDb().select({
    assignmentId: courseTeamMembers.id,
    name: user.name,
    courseId: courses.id,
    courseTitle: courses.title,
    status: courseTeamMembers.status,
    assignedAt: courseTeamMembers.assignedAt,
    endedAt: courseTeamMembers.endedAt,
    activeEnrollments: sql<number>`(select count(*) from ${studentEnrollments}
      where ${studentEnrollments.courseId} = ${courses.id}
        and ${studentEnrollments.status} = 'active')`.mapWith(Number),
  }).from(courseTeamMembers)
    .innerJoin(user, eq(user.id, courseTeamMembers.memberUserId))
    .innerJoin(courses, and(
      eq(courses.id, courseTeamMembers.courseId),
      eq(courses.responsibleInstituteId, courseTeamMembers.instituteId),
    )).innerJoin(supervisionGrants, and(
      eq(supervisionGrants.courseId, courses.id),
      eq(supervisionGrants.ownerType, courses.ownerType),
      eq(supervisionGrants.instituteId, courses.responsibleInstituteId),
      eq(supervisionGrants.status, "approved"),
      inArray(supervisionGrants.instituteId, [...instituteIds]),
    )).where(and(
      eq(courseTeamMembers.role, role),
      filters.assignmentId ? eq(courseTeamMembers.id, filters.assignmentId) : undefined,
      sql<boolean>`exists (select 1 from ${memberships}
        where ${memberships.userId} = ${actorUserId}
        and ${memberships.role} = 'institute'
        and ${memberships.status} = 'active'
        and ${memberships.instituteId} = ${supervisionGrants.instituteId})`,
      filters.status ? eq(courseTeamMembers.status, filters.status) : undefined,
      filters.query ? sql<boolean>`(strpos(lower(${user.name}), lower(${filters.query})) > 0
        or strpos(lower(${courses.title}), lower(${filters.query})) > 0)` : undefined,
      filters.cursor ? gt(courseTeamMembers.id, filters.cursor) : undefined,
    )).orderBy(asc(courseTeamMembers.id)).limit(21);
  const rows = result.slice(0, 20);
  return { rows, nextCursor: result.length > 20 ? rows.at(-1)!.assignmentId : null };
}

/** Exact teacher assignment; do not aggregate another person's courses or infer authorship of media. */
export async function getInstituteInstructorAssignment(actorUserId: string, instituteIds: readonly string[], assignmentId: string) {
  const { rows } = await getInstituteTeamDirectory(actorUserId, instituteIds, "teacher", { assignmentId });
  return rows[0] ?? null;
}
