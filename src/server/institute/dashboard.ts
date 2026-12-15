import { and, asc, count, desc, eq, gt, inArray, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { getDb } from "../../db";
import {
  courseLearningAssessments, coursePracticeQuestions, courses,
  independentEducatorProfiles, memberships, privateMediaAssets,
  providerInstituteCollaborations, studentEnrollments, supervisionGrants,
  verifiedEntities,
} from "../../db/schema";

const instituteDashboardProvider = alias(verifiedEntities, "institute_dashboard_provider");
const instituteDashboardInstitute = alias(verifiedEntities, "institute_dashboard_institute");

const courseCursorSchema = z.object({
  requestedAt: z.string().datetime(),
  courseId: z.uuid(),
}).strict();

export function encodeInstituteCourseCursor(input: {
  requestedAt: Date;
  courseId: string;
}) {
  return Buffer.from(JSON.stringify({
    requestedAt: input.requestedAt.toISOString(),
    courseId: input.courseId,
  })).toString("base64url");
}

export function decodeInstituteCourseCursor(token: string) {
  if (!token || token.length > 1024) return null;
  try {
    const parsed = courseCursorSchema.safeParse(
      JSON.parse(Buffer.from(token, "base64url").toString("utf8")),
    );
    if (!parsed.success) return null;
    return { requestedAt: new Date(parsed.data.requestedAt),
      courseId: parsed.data.courseId };
  } catch {
    return null;
  }
}

/** A limited overview, not an approval grant or access to student identities. */
export async function getInstituteDashboardCourses(
  actorUserId: string, instituteIds: readonly string[], cursorToken?: string,
  filters: { query?: string; status?: "draft" | "published" | "archived" } = {},
) {
  if (!instituteIds.length) {
    return { courses: [], hasMore: false, nextCursor: null, invalidCursor: false };
  }
  const cursor = cursorToken ? decodeInstituteCourseCursor(cursorToken) : null;
  if (cursorToken && !cursor) {
    return { courses: [], hasMore: false, nextCursor: null, invalidCursor: true };
  }
  return getDb().transaction(async (db) => {
    const rows = await db.select({
      courseId: courses.id,
      title: courses.title,
      ownerType: courses.ownerType,
      providerName: instituteDashboardProvider.name,
      independentEducatorName: independentEducatorProfiles.displayName,
      instituteName: instituteDashboardInstitute.name,
      providerCollaborationApproved: sql<boolean>`exists (
        select 1 from ${providerInstituteCollaborations}
        where ${providerInstituteCollaborations.providerId} = ${courses.providerId}
          and ${providerInstituteCollaborations.instituteId} = ${courses.responsibleInstituteId}
          and ${providerInstituteCollaborations.status} = 'approved'
      )`,
      supervisionStatus: supervisionGrants.status,
      publicationStatus: courses.publicationStatus,
      requestedAt: supervisionGrants.requestedAt,
    }).from(supervisionGrants).innerJoin(courses, and(
      eq(courses.id, supervisionGrants.courseId),
      eq(courses.ownerType, supervisionGrants.ownerType),
      eq(courses.responsibleInstituteId, supervisionGrants.instituteId),
    )).leftJoin(instituteDashboardProvider, and(
      eq(instituteDashboardProvider.id, courses.providerId),
      eq(instituteDashboardProvider.role, "provider"),
    )).leftJoin(independentEducatorProfiles, eq(
      independentEducatorProfiles.id, courses.independentEducatorProfileId,
    )).innerJoin(instituteDashboardInstitute, and(
      eq(instituteDashboardInstitute.id, courses.responsibleInstituteId),
      eq(instituteDashboardInstitute.role, "institute"),
    )).where(and(
      inArray(supervisionGrants.instituteId, [...instituteIds]),
      sql<boolean>`exists (select 1 from ${memberships}
        where ${memberships.userId} = ${actorUserId}
          and ${memberships.role} = 'institute'
          and ${memberships.status} = 'active'
          and ${memberships.instituteId} = ${supervisionGrants.instituteId})`,
      ...(filters.query ? [sql<boolean>`strpos(lower(${courses.title}), lower(${filters.query})) > 0`] : []),
      ...(filters.status ? [eq(courses.publicationStatus, filters.status)] : []),
      ...(cursor ? [or(
        lt(supervisionGrants.requestedAt, cursor.requestedAt),
        and(
          eq(supervisionGrants.requestedAt, cursor.requestedAt),
          gt(courses.id, cursor.courseId),
        ),
      )!] : []),
    ))
      .orderBy(desc(supervisionGrants.requestedAt), asc(courses.id))
      .limit(21);
    const visible = rows.slice(0, 20);
    if (!visible.length) {
      return { courses: [], hasMore: false, nextCursor: null, invalidCursor: false };
    }
    const courseIds = visible.map((course) => course.courseId);
    const approvedCourseIds = visible.filter((course) => course.supervisionStatus === "approved")
      .map((course) => course.courseId);
    // Query only course IDs already validated against the live institute scope.
    // Keep counts separate from question rows to prevent multiplication.
    // Student attempts, notes, question text/answer and storage keys are absent.
    const [assetRows, questionRows, assessmentRows, enrollmentRows] = await Promise.all([
      db.select({
        courseId: privateMediaAssets.courseId,
        readyVideos: count(privateMediaAssets.id),
      }).from(privateMediaAssets).where(and(
        inArray(privateMediaAssets.courseId, courseIds),
        eq(privateMediaAssets.status, "ready"),
      )).groupBy(privateMediaAssets.courseId),
      db.select({
        courseId: coursePracticeQuestions.courseId,
        reviewStatus: coursePracticeQuestions.reviewStatus,
      }).from(coursePracticeQuestions).where(
        inArray(coursePracticeQuestions.courseId, courseIds),
      ),
      db.select({
        courseId: courseLearningAssessments.courseId,
        reviewStatus: courseLearningAssessments.reviewStatus,
        total: count(),
      }).from(courseLearningAssessments).where(
        inArray(courseLearningAssessments.courseId, courseIds),
      ).groupBy(courseLearningAssessments.courseId,
        courseLearningAssessments.reviewStatus),
      approvedCourseIds.length ? db.select({
        courseId: studentEnrollments.courseId,
        activeEnrollmentCount: count(studentEnrollments.id),
      }).from(studentEnrollments).where(and(
        inArray(studentEnrollments.courseId, approvedCourseIds),
        eq(studentEnrollments.status, "active"),
      )).groupBy(studentEnrollments.courseId) : Promise.resolve([]),
    ]);
    const readyByCourse = new Map(assetRows.map((row) =>
      [row.courseId, row.readyVideos] as const));
    const enrollmentCountByCourse = new Map(enrollmentRows.map((row) =>
      [row.courseId, row.activeEnrollmentCount] as const));
    const reviewByCourse = new Map(questionRows.map((row) =>
      [row.courseId, row.reviewStatus] as const));
    const assessmentsByCourse = new Map<string, {
      pending: number;
      approved: number;
      rejected: number;
    }>();
    for (const row of assessmentRows) {
      const counts = assessmentsByCourse.get(row.courseId) ?? {
        pending: 0, approved: 0, rejected: 0,
      };
      counts[row.reviewStatus] = row.total;
      assessmentsByCourse.set(row.courseId, counts);
    }
    return {
      courses: visible.map((course) => ({
        ...course,
        readyVideos: readyByCourse.get(course.courseId) ?? 0,
        activeEnrollmentCount: course.supervisionStatus === "approved"
          ? enrollmentCountByCourse.get(course.courseId) ?? 0 : null,
        practiceReviewStatus: reviewByCourse.get(course.courseId) ??
          ("not_created" as const),
        learningAssessmentReviews: assessmentsByCourse.get(course.courseId) ?? {
          pending: 0, approved: 0, rejected: 0,
        },
      })),
      hasMore: rows.length > 20,
      nextCursor: rows.length > 20
        ? encodeInstituteCourseCursor(visible[visible.length - 1]!)
        : null,
      invalidCursor: false,
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

/** Whole-scope metadata, independent of dashboard preview pagination. The
 * two assessment counts use the same actionable scope as the review queue. */
export async function getInstituteDashboardTotals(actorUserId: string) {
  const [row] = await getDb().execute<{
    pending_supervision: number; pending_practice: number; pending_learning: number;
    published_courses: number; active_enrollments: number;
  }>(sql`
    WITH owned_scope AS (
      SELECT c.id, c.owner_type, c.publication_status, g.status
      FROM dena_supervision_grants g
      JOIN dena_courses c ON c.id = g.course_id AND c.responsible_institute_id = g.institute_id
        AND c.owner_type = g.owner_type
        AND c.provider_id IS NOT DISTINCT FROM g.provider_id
        AND c.independent_educator_profile_id IS NOT DISTINCT FROM g.independent_educator_profile_id
      JOIN dena_verified_entities i ON i.id = g.institute_id AND i.role = 'institute'
      WHERE EXISTS (SELECT 1 FROM ${memberships} m WHERE m.user_id = ${actorUserId}
        AND m.institute_id = i.id AND m.role = 'institute' AND m.status = 'active')
    ), reviewable AS (
      SELECT s.id FROM owned_scope s WHERE s.status = 'approved' AND s.publication_status = 'draft'
        AND s.owner_type IN ('verified_provider', 'independent_educator')
    )
    SELECT
      (SELECT count(*)::int FROM owned_scope WHERE status = 'requested') AS pending_supervision,
      (SELECT count(*)::int FROM dena_course_practice_questions q JOIN reviewable r ON r.id = q.course_id
        WHERE q.review_status = 'pending') AS pending_practice,
      (SELECT count(*)::int FROM dena_course_learning_assessments a JOIN reviewable r ON r.id = a.course_id
        WHERE a.review_status = 'pending') AS pending_learning,
      (SELECT count(*)::int FROM owned_scope WHERE status = 'approved' AND publication_status = 'published') AS published_courses,
      (SELECT count(*)::int FROM dena_student_enrollments e JOIN owned_scope s ON s.id = e.course_id
        WHERE s.status = 'approved' AND e.status = 'active') AS active_enrollments
  `);
  return {
    pendingSupervision: row?.pending_supervision ?? 0,
    pendingPractices: row?.pending_practice ?? 0,
    pendingLearningAssessments: row?.pending_learning ?? 0,
    publishedCourses: row?.published_courses ?? 0,
    activeEnrollments: row?.active_enrollments ?? 0,
  };
}
