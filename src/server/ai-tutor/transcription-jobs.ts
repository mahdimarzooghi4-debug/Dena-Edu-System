import { randomUUID } from "node:crypto";
import { and, asc, eq, or, sql } from "drizzle-orm";
import { getDb } from "../../db";
import { denaAiContentPermissionEvents, denaAiTranscriptionJobs } from "../../db/schema";
import { prepareInstituteVideoTranscriptDraft, readAuthorizedInstituteVideoSource, type InstituteVideoTranscriber } from "./transcription-draft";

type WorkerLimits = Readonly<{ leaseMs: number; maxAttempts: number }>;
const queue = denaAiTranscriptionJobs;
const eligible = () => or(eq(queue.status, "queued"),
  and(eq(queue.status, "running"), sql`${queue.leaseExpiresAt} <= clock_timestamp()`));
function validateLimits(limits: WorkerLimits) {
  if (!Number.isSafeInteger(limits.leaseMs) || limits.leaseMs <= 0 ||
      limits.leaseMs > 2147483647 || !Number.isSafeInteger(limits.maxAttempts) ||
      limits.maxAttempts < 1 || limits.maxAttempts > 10000) {
    throw new Error("ASR_JOB_LIMITS_INVALID");
  }
}

/** Internal worker only. Claim one job using PostgreSQL row locks; never hold
 * the transaction while the ASR engine runs. Expired claims are fenced by a
 * fresh token. Explicit jobId is for a trusted targeted worker invocation.
 */
export async function processNextTranscriptionJob(
  limits: WorkerLimits, transcriber: InstituteVideoTranscriber, jobId?: string,
) {
  validateLimits(limits);
  const db = getDb();
  const claimToken = randomUUID();
  const job = await db.transaction(async tx => {
    const [row] = await tx.select({
      id: queue.id, attemptCount: queue.attemptCount,
      permissionEventId: queue.permissionEventId,
      actorUserId: denaAiContentPermissionEvents.actorUserId,
      courseId: denaAiContentPermissionEvents.courseId,
      assetId: denaAiContentPermissionEvents.assetId,
    }).from(queue).innerJoin(denaAiContentPermissionEvents,
      eq(denaAiContentPermissionEvents.id, queue.permissionEventId))
      .where(and(eligible(), jobId ? eq(queue.id, jobId) : undefined))
      .orderBy(asc(queue.createdAt), asc(queue.id)).limit(1)
      .for("update", { of: queue, skipLocked: true });
    if (!row) return null;
    if (row.attemptCount >= limits.maxAttempts) {
      await tx.update(queue).set({
        status: "failed", failureCode: "attempt_limit", claimToken: null,
        leaseExpiresAt: null, updatedAt: sql`clock_timestamp()`,
      }).where(eq(queue.id, row.id));
      return { ...row, exhausted: true as const };
    }
    await tx.update(queue).set({
      status: "running", attemptCount: row.attemptCount + 1, claimToken,
      leaseExpiresAt: sql`clock_timestamp() + (${limits.leaseMs} * interval '1 millisecond')`,
      updatedAt: sql`clock_timestamp()`,
    }).where(eq(queue.id, row.id));
    return { ...row, exhausted: false as const };
  });
  if (!job) return { status: "empty" as const };
  if (job.exhausted) return { status: "failed" as const, jobId: job.id };
  const scope = {
    actorUserId: job.actorUserId, courseId: job.courseId,
    assetId: job.assetId, expectedPermissionEventId: job.permissionEventId,
  };
  const draft = await prepareInstituteVideoTranscriptDraft(scope, transcriber);
  return db.transaction<{ status: "cancelled" | "draft_ready" | "failed" | "stale"; jobId: string }>(async tx => {
    // Same lock order as grant/revoke: asset first, then job update.
    await tx.execute(sql`SELECT id FROM dena_private_media_assets
      WHERE id = ${job.assetId} AND course_id = ${job.courseId} FOR UPDATE`);
    const current = await readAuthorizedInstituteVideoSource(scope, tx);
    const status: "cancelled" | "draft_ready" | "failed" = !current || draft.status === "unavailable" ? "cancelled" :
      draft.status === "draft" ? "draft_ready" : "failed";
    const ready = status === "draft_ready" && draft.status === "draft";
    const [saved] = await tx.update(queue).set({
      status, claimToken: null, leaseExpiresAt: null,
      draftText: ready ? draft.transcript : null,
      draftSha256: ready ? draft.sourceSha256 : null,
      chunkCount: ready ? draft.chunkCount : null,
      failureCode: status === "failed" && (draft.status === "processor_failed" || draft.status === "invalid_output")
        ? draft.status : null,
      updatedAt: sql`clock_timestamp()`,
    }).where(and(eq(queue.id, job.id), eq(queue.status, "running"),
      eq(queue.claimToken, claimToken), sql`${queue.leaseExpiresAt} > clock_timestamp()`))
      .returning({ id: queue.id });
    // Old workers cannot overwrite a new claim or resurrect a revoked draft.
    return saved ? { status, jobId: saved.id } : { status: "stale" as const, jobId: job.id };
  });
}

/** Explicit internal retry after a transient failure. Never reset attempt
 * count or reuse a revoked grant. Exhausted jobs require a new grant/decision.
 */
export async function retryFailedTranscriptionJob(jobId: string, limits: WorkerLimits) {
  validateLimits(limits);
  // Expire a running claim instead of introducing a second queued state;
  // the next worker uses the same bounded reclaim path and a new token.
  const [row] = await getDb().update(queue).set({
    status: "running", claimToken: randomUUID(),
    leaseExpiresAt: sql`clock_timestamp() - interval '1 millisecond'`,
    failureCode: null, updatedAt: sql`clock_timestamp()`,
  }).where(and(eq(queue.id, jobId), eq(queue.status, "failed"),
    eq(queue.failureCode, "processor_failed"), sql`${queue.attemptCount} < ${limits.maxAttempts}`,
    sql`EXISTS (SELECT 1 FROM dena_ai_content_permission_events AS grant_event
      WHERE grant_event.id = ${queue.permissionEventId} AND grant_event.decision = 'granted'
      AND NOT EXISTS (SELECT 1 FROM dena_ai_content_permission_events AS newer
        WHERE newer.asset_id = grant_event.asset_id AND newer.course_id = grant_event.course_id
          AND (newer.created_at, newer.id) > (grant_event.created_at, grant_event.id)))`))
    .returning({ id: queue.id });
  return Boolean(row);
}
