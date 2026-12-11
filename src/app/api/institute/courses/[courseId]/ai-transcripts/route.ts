import { readAuthorizedInstituteVideoSource } from "@/server/ai-tutor/transcription-draft";
import { prepareVideoTranscript } from "@/server/ai-tutor/transcript-content";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import {
  courses, denaAiContentPermissionEvents, denaAiTranscriptionJobs, denaAiVideoTranscriptChunks,
  memberships, privateMediaAssets, studentAiTutorVideoFeedback,
} from "@/db/schema";
import { getServerAccessContext } from "@/server/access/actor";
import { learningConceptIdSchema } from "@/server/ai-tutor/learning-concepts";
import { validSameOrigin } from "@/server/access/role-application-contracts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store, max-age=0" };
const uuid = z.uuid();
const transcriptSchema = z.object({
  assetId: uuid,
  transcript: z.string().trim().min(80).max(20000),
  conceptId: learningConceptIdSchema,
}).strict();
const reviewedDraftSchema = z.object({
  action: z.literal("publishReviewedDraft"),
  assetId: uuid,
  jobId: uuid,
  reviewedSha256: z.string().regex(/^[0-9a-f]{64}$/u),
  conceptId: learningConceptIdSchema,
}).strict();
const supervisedEducatorScope = sql.raw("EXISTS (\n  SELECT 1\n  FROM dena_educator_institute_affiliations AS affiliation\n  JOIN dena_supervision_grants AS supervision\n    ON supervision.course_id = dena_courses.id\n   AND supervision.owner_type = 'independent_educator'\n   AND supervision.independent_educator_profile_id = dena_courses.independent_educator_profile_id\n   AND supervision.institute_id = dena_courses.responsible_institute_id\n  WHERE affiliation.educator_profile_id = dena_courses.independent_educator_profile_id\n    AND affiliation.institute_id = dena_courses.responsible_institute_id\n    AND affiliation.status = 'approved'\n    AND supervision.status = 'approved'\n    AND supervision.approved_at IS NOT NULL\n    AND EXISTS (\n      SELECT 1 FROM dena_memberships AS approver\n      WHERE approver.user_id = supervision.approved_by_institute_user_id\n        AND approver.role = 'institute'\n        AND approver.institute_id = dena_courses.responsible_institute_id\n        AND approver.status = 'active'\n    )\n)");

type RouteContext = { params: Promise<{ courseId: string }> };

async function instituteCourse(userId: string, courseId: string) {
  const [row] = await getDb().select({ id: courses.id })
    .from(courses)
    .innerJoin(memberships, and(
      eq(memberships.userId, userId),
      eq(memberships.role, "institute"),
      eq(memberships.status, "active"),
      eq(memberships.instituteId, courses.responsibleInstituteId),
    ))
    .where(and(
      eq(courses.id, courseId),
      or(
        eq(courses.ownerType, "institute"),
        and(eq(courses.ownerType, "independent_educator"), supervisedEducatorScope),
      ),
    ))
    .limit(1);
  return row ?? null;
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  const actor = await getServerAccessContext();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, {
    status: 401, headers: noStore,
  });
  if (!actor.memberships.some((entry) => entry.role === "institute")) {
    return NextResponse.json({ error: "Not found" }, { status: 404, headers: noStore });
  }
  const { courseId } = await params;
  if (!uuid.safeParse(courseId).success ||
      !await instituteCourse(actor.userId, courseId)) {
    return NextResponse.json({ error: "Not found" }, { status: 404, headers: noStore });
  }
  const jobId = request.nextUrl.searchParams.get("jobId");
  if (jobId !== null) {
    const notFound = () => NextResponse.json({ error: "Not found" }, { status: 404, headers: noStore });
    if (!uuid.safeParse(jobId).success) return notFound();
    const [draft] = await getDb().select({
      jobId: denaAiTranscriptionJobs.id,
      assetId: denaAiContentPermissionEvents.assetId,
      permissionEventId: denaAiTranscriptionJobs.permissionEventId,
      transcript: denaAiTranscriptionJobs.draftText,
      reviewedSha256: denaAiTranscriptionJobs.draftSha256,
    }).from(denaAiTranscriptionJobs)
      .innerJoin(denaAiContentPermissionEvents,
        eq(denaAiContentPermissionEvents.id, denaAiTranscriptionJobs.permissionEventId))
      .where(and(
        eq(denaAiTranscriptionJobs.id, jobId),
        eq(denaAiTranscriptionJobs.status, "draft_ready"),
        eq(denaAiContentPermissionEvents.courseId, courseId),
      )).limit(1);
    if (!draft?.transcript || !draft.reviewedSha256 ||
      !await readAuthorizedInstituteVideoSource({
        actorUserId: actor.userId, courseId, assetId: draft.assetId,
        expectedPermissionEventId: draft.permissionEventId,
      })) return notFound();
    return NextResponse.json({
      jobId: draft.jobId, assetId: draft.assetId,
      transcript: draft.transcript, reviewedSha256: draft.reviewedSha256,
    }, { headers: noStore });
  }

  const feedbackCount = sql<number>`(
    SELECT count(*)::int
    FROM ${studentAiTutorVideoFeedback}
    WHERE ${studentAiTutorVideoFeedback.assetId} = ${privateMediaAssets.id}
      AND ${studentAiTutorVideoFeedback.courseId} = ${courseId}
  )`;
  const guidanceCount = sql<number>`(
    SELECT count(*)::int
    FROM ${studentAiTutorVideoFeedback}
    WHERE ${studentAiTutorVideoFeedback.assetId} = ${privateMediaAssets.id}
      AND ${studentAiTutorVideoFeedback.courseId} = ${courseId}
      AND ${studentAiTutorVideoFeedback.needsGuidance} = true
  )`;
  const permissionGranted = sql<boolean>`(
    SELECT ${denaAiContentPermissionEvents.decision} = 'granted'
    FROM ${denaAiContentPermissionEvents}
    WHERE ${denaAiContentPermissionEvents.assetId} = ${privateMediaAssets.id}
      AND ${denaAiContentPermissionEvents.courseId} = ${courseId}
    ORDER BY ${denaAiContentPermissionEvents.createdAt} DESC,
      ${denaAiContentPermissionEvents.id} DESC
    LIMIT 1
  )`;
  const assets = await getDb().select({
    assetId: privateMediaAssets.id,
    chunkCount: sql<number>`count(${denaAiVideoTranscriptChunks.id})::int`,
    conceptId: sql<string | null>`max(${denaAiVideoTranscriptChunks.learningConceptId})`,
    readyDraftJobId: sql<string | null>`(
      SELECT job.id
      FROM dena_ai_transcription_jobs AS job
      JOIN dena_ai_content_permission_events AS grant_event
        ON grant_event.id = job.permission_event_id
      JOIN dena_courses AS draft_course ON draft_course.id = grant_event.course_id
      WHERE job.status = 'draft_ready'
        AND grant_event.asset_id = ${privateMediaAssets.id}
        AND grant_event.course_id = ${privateMediaAssets.courseId}
        AND grant_event.institute_id = draft_course.responsible_institute_id
        AND grant_event.decision = 'granted'
        AND ${privateMediaAssets.status} = 'ready'
        AND NOT EXISTS (
          SELECT 1 FROM dena_ai_content_permission_events AS newer
          WHERE newer.asset_id = grant_event.asset_id
            AND newer.course_id = grant_event.course_id
            AND (newer.created_at, newer.id) > (grant_event.created_at, grant_event.id)
        )
        AND NOT EXISTS (
          SELECT 1 FROM dena_ai_video_transcript_chunks AS published
          WHERE published.asset_id = grant_event.asset_id
            AND published.course_id = grant_event.course_id
            AND published.source_sha256 = job.draft_sha256
        )
      LIMIT 1
    )`,
    feedbackResponses: sql<number | null>`CASE
      WHEN ${privateMediaAssets.status} = 'ready'
        AND ${permissionGranted} IS TRUE
        AND ${feedbackCount} >= 5
      THEN ${feedbackCount}
      ELSE NULL
    END`,
    needsGuidanceResponses: sql<number | null>`CASE
      WHEN ${privateMediaAssets.status} = 'ready'
        AND ${permissionGranted} IS TRUE
        AND ${feedbackCount} >= 5
      THEN ${guidanceCount}
      ELSE NULL
    END`,
  }).from(privateMediaAssets)
    .leftJoin(denaAiVideoTranscriptChunks, and(
      eq(denaAiVideoTranscriptChunks.assetId, privateMediaAssets.id),
      eq(denaAiVideoTranscriptChunks.courseId, privateMediaAssets.courseId),
    ))
    .where(eq(privateMediaAssets.courseId, courseId))
    .groupBy(privateMediaAssets.id)
    .limit(100);
  return NextResponse.json({ assets }, { headers: noStore });
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  if (!validSameOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: noStore });
  }
  const actor = await getServerAccessContext();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, {
    status: 401, headers: noStore,
  });
  if (!actor.memberships.some((entry) => entry.role === "institute")) {
    return NextResponse.json({ error: "Not found" }, { status: 404, headers: noStore });
  }
  const { courseId } = await params;
  if (!uuid.safeParse(courseId).success) {
    return NextResponse.json({ error: "Not found" }, { status: 404, headers: noStore });
  }
  const parsed = z.union([transcriptSchema, reviewedDraftSchema]).safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return NextResponse.json({ error: "Invalid transcript" }, {
    status: 400, headers: noStore,
  });

  const input = parsed.data;
  const manual = "transcript" in input ? prepareVideoTranscript(input.transcript) : null;
  if ("transcript" in input && !manual) {
    return NextResponse.json({ error: "Invalid transcript" }, { status: 400, headers: noStore });
  }
  const result = await getDb().transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM dena_private_media_assets
      WHERE id = ${parsed.data.assetId} AND course_id = ${courseId}
      FOR UPDATE`);
    const [asset] = await tx.select({
      id: privateMediaAssets.id, instituteId: courses.responsibleInstituteId,
    })
      .from(privateMediaAssets)
      .innerJoin(courses, eq(courses.id, privateMediaAssets.courseId))
      .innerJoin(memberships, and(
        eq(memberships.userId, actor.userId),
        eq(memberships.role, "institute"),
        eq(memberships.status, "active"),
        eq(memberships.instituteId, courses.responsibleInstituteId),
      ))
      .where(and(
        eq(privateMediaAssets.id, parsed.data.assetId),
        eq(privateMediaAssets.courseId, courseId),
        eq(privateMediaAssets.status, "ready"),
        or(
          eq(courses.ownerType, "institute"),
          and(eq(courses.ownerType, "independent_educator"), supervisedEducatorScope),
        ),
      ))
      .limit(1);
    if (!asset) return { kind: "unavailable" as const };

    const [permission] = await tx.select({
      decision: denaAiContentPermissionEvents.decision,
      id: denaAiContentPermissionEvents.id,
      instituteId: denaAiContentPermissionEvents.instituteId,
    }).from(denaAiContentPermissionEvents)
      .where(and(
        eq(denaAiContentPermissionEvents.assetId, asset.id),
        eq(denaAiContentPermissionEvents.courseId, courseId),
      ))
      .orderBy(desc(denaAiContentPermissionEvents.createdAt),
        desc(denaAiContentPermissionEvents.id))
      .limit(1);
    if (permission?.decision !== "granted" || permission.instituteId !== asset.instituteId) {
      return { kind: "unavailable" as const };
    }

    let prepared = manual;
    if ("action" in input) {
      const [draft] = await tx.select({
        text: denaAiTranscriptionJobs.draftText,
        digest: denaAiTranscriptionJobs.draftSha256,
        chunks: denaAiTranscriptionJobs.chunkCount,
      }).from(denaAiTranscriptionJobs)
        .where(and(
          eq(denaAiTranscriptionJobs.id, input.jobId),
          eq(denaAiTranscriptionJobs.permissionEventId, permission.id),
          eq(denaAiTranscriptionJobs.status, "draft_ready"),
        )).limit(1);
      if (!draft?.text) return { kind: "unavailable" as const };
      prepared = prepareVideoTranscript(draft.text);
      if (!prepared || prepared.sourceSha256 !== input.reviewedSha256 ||
        draft.digest !== input.reviewedSha256 || prepared.chunks.length !== draft.chunks) {
        return { kind: "stale" as const };
      }
    }
    if (!prepared) return { kind: "unavailable" as const };
    const { chunks, sourceSha256 } = prepared;

    await tx.delete(denaAiVideoTranscriptChunks).where(and(
      eq(denaAiVideoTranscriptChunks.assetId, asset.id),
      eq(denaAiVideoTranscriptChunks.courseId, courseId),
    ));
    await tx.insert(denaAiVideoTranscriptChunks).values(chunks.map((chunkText, chunkIndex) => ({
      assetId: asset.id,
      courseId,
      createdByUserId: actor.userId,
      chunkIndex,
      chunkText,
      sourceSha256,
      learningConceptId: parsed.data.conceptId,
    })));
    return { kind: "created" as const, chunkCount: chunks.length, sourceSha256 };
  });

  if (result.kind === "unavailable") return NextResponse.json({
    error: "Course, video, or AI permission unavailable",
  }, { status: 404, headers: noStore });
  if (result.kind === "stale") return NextResponse.json({
    error: "Reviewed draft has changed",
  }, { status: 409, headers: noStore });
  return NextResponse.json({
    saved: true, chunkCount: result.chunkCount, sourceSha256: result.sourceSha256,
  }, { status: 201, headers: noStore });
}
