import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { getDb } from "../../db";
import { courses, memberships, studentEnrollments, supervisionGrants, user } from "../../db/schema";

type Filters = { query?: string; courseId?: string; status?: "active" | "cancelled"; cursor?: string };

/** Minimal enrollment directory, scoped to approved current supervision and the
 * requesting actor's active institute membership. No contact data, notes,
 * attempts, answers, scores or inferred learning activity. */
export async function getInstituteStudents(
  actorUserId: string, instituteIds: readonly string[], filters: Filters = {},
) {
  if (!instituteIds.length) return { rows: [], nextCursor: null };
  const db = getDb();
  const result = await db.select({
    enrollmentId: studentEnrollments.id,
    name: user.name,
    courseId: courses.id,
    courseTitle: courses.title,
    status: studentEnrollments.status,
    enrolledAt: studentEnrollments.enrolledAt,
  }).from(studentEnrollments)
    .innerJoin(user, eq(user.id, studentEnrollments.studentUserId))
    .innerJoin(courses, eq(courses.id, studentEnrollments.courseId))
    .innerJoin(supervisionGrants, and(
      eq(supervisionGrants.courseId, courses.id),
      eq(supervisionGrants.ownerType, courses.ownerType),
      eq(supervisionGrants.instituteId, courses.responsibleInstituteId),
      eq(supervisionGrants.status, "approved"),
      inArray(supervisionGrants.instituteId, [...instituteIds]),
    )).where(and(
      sql<boolean>`exists (select 1 from ${memberships}
        where ${memberships.userId} = ${actorUserId}
        and ${memberships.role} = 'institute'
        and ${memberships.status} = 'active'
        and ${memberships.instituteId} = ${supervisionGrants.instituteId})`,
      filters.courseId ? eq(courses.id, filters.courseId) : undefined,
      filters.status ? eq(studentEnrollments.status, filters.status) : undefined,
      filters.query ? sql<boolean>`strpos(lower(${user.name}), lower(${filters.query})) > 0` : undefined,
      filters.cursor ? gt(studentEnrollments.id, filters.cursor) : undefined,
    )).orderBy(asc(studentEnrollments.id)).limit(21);
  const rows = result.slice(0, 20);
  return { rows, nextCursor: result.length > 20 ? rows.at(-1)!.enrollmentId : null };
}
