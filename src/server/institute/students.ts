import { and, asc, count, desc, eq, gt, inArray, isNotNull, sql } from "drizzle-orm";
import { getDb } from "../../db";
import {
  courseLearningAssessments, courseTeamMembers, courses, memberships, privateMediaAssets,
  studentEnrollments, studentLearningAssessmentAttempts, studentVideoCompletions, supervisionGrants, user,
} from "../../db/schema";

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

/** A single enrollment dossier, read in one consistent database snapshot.
 * Cancelled enrollment retains administrative metadata only.
 * Never read private notes, question answers, scores or contact information. */
export async function getInstituteEnrollmentProfile(
  actorUserId: string, instituteIds: readonly string[], enrollmentId: string,
) {
  if (!instituteIds.length) return null;
  return getDb().transaction(async (tx) => {
    const [enrollment] = await tx.select({
      enrollmentId: studentEnrollments.id,
      studentId: studentEnrollments.studentUserId,
      name: user.name,
      courseId: courses.id,
      courseTitle: courses.title,
      instituteId: courses.responsibleInstituteId,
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
        eq(studentEnrollments.id, enrollmentId),
        sql<boolean>`exists (select 1 from ${memberships}
          where ${memberships.userId} = ${actorUserId}
          and ${memberships.role} = 'institute'
          and ${memberships.status} = 'active'
          and ${memberships.instituteId} = ${supervisionGrants.instituteId})`,
      )).limit(1);
    if (!enrollment) return null;
    const metadata = {
      name: enrollment.name, courseId: enrollment.courseId, courseTitle: enrollment.courseTitle,
      status: enrollment.status, enrolledAt: enrollment.enrolledAt,
    };
    if (enrollment.status !== "active") return { ...metadata, growth: null };
    const [counts] = await tx.select({
      ready: count(privateMediaAssets.id),
      marked: count(studentVideoCompletions.id),
    }).from(privateMediaAssets).leftJoin(studentVideoCompletions, and(
      eq(studentVideoCompletions.assetId, privateMediaAssets.id),
      eq(studentVideoCompletions.studentUserId, enrollment.studentId),
    )).where(and(
      eq(privateMediaAssets.courseId, enrollment.courseId),
      eq(privateMediaAssets.status, "ready"),
    ));
    const videoEvents = await tx.select({
      id: privateMediaAssets.id,
      title: privateMediaAssets.title,
      occurredAt: studentVideoCompletions.completedAt,
    }).from(studentVideoCompletions).innerJoin(privateMediaAssets,
      eq(privateMediaAssets.id, studentVideoCompletions.assetId))
      .where(and(
        eq(studentVideoCompletions.studentUserId, enrollment.studentId),
        eq(privateMediaAssets.courseId, enrollment.courseId),
        eq(privateMediaAssets.status, "ready"),
      )).orderBy(desc(studentVideoCompletions.completedAt), asc(privateMediaAssets.id)).limit(10);
    const assessmentEvents = await tx.select({
      id: studentLearningAssessmentAttempts.id,
      title: courseLearningAssessments.title,
      occurredAt: studentLearningAssessmentAttempts.submittedAt,
    }).from(studentLearningAssessmentAttempts).innerJoin(courseLearningAssessments, and(
      eq(courseLearningAssessments.id, studentLearningAssessmentAttempts.assessmentId),
      eq(courseLearningAssessments.courseId, studentLearningAssessmentAttempts.courseId),
      eq(courseLearningAssessments.reviewStatus, "approved"),
    )).where(and(
      eq(studentLearningAssessmentAttempts.studentUserId, enrollment.studentId),
      eq(studentLearningAssessmentAttempts.courseId, enrollment.courseId),
      eq(studentLearningAssessmentAttempts.status, "submitted"),
      isNotNull(studentLearningAssessmentAttempts.submittedAt),
    )).orderBy(desc(studentLearningAssessmentAttempts.submittedAt), asc(studentLearningAssessmentAttempts.id)).limit(10);
    const team = await tx.select({
      id: courseTeamMembers.id, name: user.name, role: courseTeamMembers.role,
    }).from(courseTeamMembers).innerJoin(user, eq(user.id, courseTeamMembers.memberUserId))
      .where(and(
        eq(courseTeamMembers.courseId, enrollment.courseId),
        eq(courseTeamMembers.instituteId, enrollment.instituteId),
        eq(courseTeamMembers.status, "active"),
      )).orderBy(asc(user.name), asc(courseTeamMembers.id)).limit(51);
    const activities = [
      ...videoEvents.map((row) => ({ ...row, kind: "video" as const })),
      ...assessmentEvents.flatMap((row) => row.occurredAt
        ? [{ ...row, occurredAt: row.occurredAt, kind: "assessment" as const }] : []),
    ].sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime() || a.id.localeCompare(b.id)).slice(0, 10);
    return { ...metadata, growth: {
      ready: counts.ready, marked: counts.marked, activities,
      team: team.slice(0, 50), hasMoreTeam: team.length > 50,
    } };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}
