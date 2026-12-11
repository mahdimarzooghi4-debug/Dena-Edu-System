import { and, eq, or, sql } from "drizzle-orm";
import { getDb } from "../../db";
import {
  courses, denaAiContentPermissionEvents, memberships, privateMediaAssets,
} from "../../db/schema";
import { prepareVideoTranscript } from "./transcript-content";

type Scope = { actorUserId: string; courseId: string; assetId: string; expectedPermissionEventId?: string };

/** A trusted, in-process ASR adapter receives only a scope-checked private
 * storage key. No network provider, executable, or client-supplied URL is
 * selected here. The concrete local ASR engine is a separate integration.
 */
export interface InstituteVideoTranscriber {
  transcribe(source: Readonly<{ courseId: string; assetId: string; objectKey: string }>): Promise<string>;
}

const supervisedEducatorScope = sql`EXISTS (
  SELECT 1 FROM dena_educator_institute_affiliations AS affiliation
  JOIN dena_supervision_grants AS supervision
    ON supervision.course_id = dena_courses.id
   AND supervision.owner_type = 'independent_educator'
   AND supervision.independent_educator_profile_id = dena_courses.independent_educator_profile_id
   AND supervision.institute_id = dena_courses.responsible_institute_id
  WHERE affiliation.educator_profile_id = dena_courses.independent_educator_profile_id
    AND affiliation.institute_id = dena_courses.responsible_institute_id
    AND affiliation.status = 'approved'
    AND supervision.status = 'approved'
    AND supervision.approved_at IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM dena_memberships AS approver
      WHERE approver.user_id = supervision.approved_by_institute_user_id
        AND approver.role = 'institute'
        AND approver.institute_id = dena_courses.responsible_institute_id
        AND approver.status = 'active'
    )
)`;

export async function readAuthorizedInstituteVideoSource(scope: Scope, db: Pick<ReturnType<typeof getDb>, "select"> = getDb()) {
  const [source] = await db.select({
    courseId: privateMediaAssets.courseId,
    assetId: privateMediaAssets.id,
    objectKey: privateMediaAssets.objectKey,
    permissionEventId: denaAiContentPermissionEvents.id,
  }).from(privateMediaAssets)
    .innerJoin(courses, eq(courses.id, privateMediaAssets.courseId))
    .innerJoin(memberships, and(
      eq(memberships.userId, scope.actorUserId),
      eq(memberships.role, "institute"),
      eq(memberships.status, "active"),
      eq(memberships.instituteId, courses.responsibleInstituteId),
    ))
    .innerJoin(denaAiContentPermissionEvents, and(
      eq(denaAiContentPermissionEvents.assetId, privateMediaAssets.id),
      eq(denaAiContentPermissionEvents.courseId, privateMediaAssets.courseId),
      eq(denaAiContentPermissionEvents.instituteId, courses.responsibleInstituteId),
    ))
    .where(and(
      eq(privateMediaAssets.id, scope.assetId),
      eq(privateMediaAssets.courseId, scope.courseId),
      eq(privateMediaAssets.status, "ready"),
      or(eq(courses.ownerType, "institute"),
        and(eq(courses.ownerType, "independent_educator"), supervisedEducatorScope)),
      eq(denaAiContentPermissionEvents.decision, "granted"),
      scope.expectedPermissionEventId ? eq(denaAiContentPermissionEvents.id, scope.expectedPermissionEventId) : undefined,
      sql`NOT EXISTS (
        SELECT 1 FROM dena_ai_content_permission_events AS newer
        WHERE newer.asset_id = ${privateMediaAssets.id}
          AND newer.course_id = ${privateMediaAssets.courseId}
          AND (newer.created_at, newer.id) >
              (${denaAiContentPermissionEvents.createdAt}, ${denaAiContentPermissionEvents.id})
      )`,
    )).limit(1);
  return source ?? null;
}

/** Internal processing boundary. Never publishes or persists a transcript.
 * Re-read scope and exact permission after the long-running adapter returns.
 * Even a revoke followed by a new grant invalidates the old draft. The
 * adapter can still be working during a revocation; cancellation, durable
 * run storage, and a reviewed atomic publish are not implemented here.
 */
export async function prepareInstituteVideoTranscriptDraft(
  scope: Scope, transcriber: InstituteVideoTranscriber,
) {
  const source = await readAuthorizedInstituteVideoSource(scope);
  if (!source) return { status: "unavailable" as const };
  let text: string;
  try {
    text = await transcriber.transcribe({
      courseId: source.courseId, assetId: source.assetId, objectKey: source.objectKey,
    });
  } catch {
    return { status: "processor_failed" as const };
  }
  const current = await readAuthorizedInstituteVideoSource(scope);
  if (!current || current.permissionEventId !== source.permissionEventId ||
      current.objectKey !== source.objectKey) return { status: "unavailable" as const };
  const prepared = typeof text === "string" ? prepareVideoTranscript(text) : null;
  if (!prepared) return { status: "invalid_output" as const };
  return {
    status: "draft" as const,
    courseId: source.courseId,
    assetId: source.assetId,
    permissionEventId: source.permissionEventId,
    transcript: prepared.normalized,
    sourceSha256: prepared.sourceSha256,
    chunkCount: prepared.chunks.length,
  };
}
