import { and, count, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "../../db";
import {
  coursePracticeQuestions, courses, independentEducatorProfiles, memberships,
  privateMediaAssets, studentEnrollments, supervisionGrants, verifiedEntities,
} from "../../db/schema";

/** Read-only, institute-scoped course metadata. Session-derived scopes are
 * only candidates; the actor must still hold the exact active membership in
 * the database snapshot used for the read.
 * Approval, review and access to learner media remain separate permissions.
 * Never select private notes, student attempts, storage keys or evidence.
 */
export async function getInstituteCourseDetail(
  actorUserId: string, instituteIds: readonly string[], courseId: string,
) {
  if (!instituteIds.length) return null;
  return getDb().transaction(async (db) => {
    const [course] = await db.select({
      courseId: courses.id,
      title: courses.title,
      ownerType: courses.ownerType,
      publicationStatus: courses.publicationStatus,
      supervisionStatus: supervisionGrants.status,
      requestedAt: supervisionGrants.requestedAt,
      providerName: verifiedEntities.name,
      independentEducatorName: independentEducatorProfiles.displayName,
    }).from(courses).innerJoin(supervisionGrants, and(
      eq(supervisionGrants.courseId, courses.id),
      eq(supervisionGrants.ownerType, courses.ownerType),
      eq(supervisionGrants.instituteId, courses.responsibleInstituteId),
    )).leftJoin(verifiedEntities, and(
      eq(verifiedEntities.id, courses.providerId),
      eq(verifiedEntities.role, "provider"),
    )).leftJoin(independentEducatorProfiles, eq(
      independentEducatorProfiles.id, courses.independentEducatorProfileId,
    )).where(and(
      eq(courses.id, courseId),
      inArray(supervisionGrants.instituteId, [...instituteIds]),
      sql<boolean>`exists (select 1 from ${memberships}
        where ${memberships.userId} = ${actorUserId}
          and ${memberships.role} = 'institute'
          and ${memberships.status} = 'active'
          and ${memberships.instituteId} = ${supervisionGrants.instituteId})`,
    )).limit(1);
    if (!course) return null;
    const [[assets], [question], enrollment] = await Promise.all([
      db.select({ readyVideos: count(privateMediaAssets.id) })
        .from(privateMediaAssets).where(and(
          eq(privateMediaAssets.courseId, courseId),
          eq(privateMediaAssets.status, "ready"),
        )),
      db.select({ reviewStatus: coursePracticeQuestions.reviewStatus })
        .from(coursePracticeQuestions).where(
          eq(coursePracticeQuestions.courseId, courseId),
        ).limit(1),
      course.supervisionStatus === "approved" ? db.select({ activeEnrollmentCount: count(studentEnrollments.id) })
        .from(studentEnrollments).where(and(eq(studentEnrollments.courseId, courseId),
          eq(studentEnrollments.status, "active"))) : Promise.resolve([]),
    ]);
    return {
      ...course,
      readyVideos: assets.readyVideos,
      activeEnrollmentCount: enrollment[0]?.activeEnrollmentCount ?? null,
      practiceReviewStatus: question?.reviewStatus ?? ("not_created" as const),
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}
