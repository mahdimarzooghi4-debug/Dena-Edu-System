import { NextResponse, type NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { getServerAccessContext } from "@/server/access/actor";
import { validSameOrigin } from "@/server/access/role-application-contracts";
import { VISUAL_ANSWER_MODE } from "@/components/student/ai-tutor-visual-contract";
import {
  readCurrentReviewedVisualEvidence, readExactReviewedVisualEvidence, reviewedVisualRequest,
} from "@/server/ai-tutor/reviewed-visual-evidence";
import { getDb } from "@/db";
import { assessmentExamAttempts } from "@/db/schema";
import { hasStudentEntitlement } from "@/server/student/entitlement";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store, max-age=0" };

const unavailable = () => NextResponse.json({
  code: "REVIEWED_VISUAL_UNAVAILABLE",
  error: "برای این پرسش هنوز پاسخ تصویریِ تأییدشده آماده نیست.",
}, { status: 404, headers });
const examResponse = () => NextResponse.json({
  code: "ACTIVE_EXAM", error: "در آزمون فعال نمی‌توان از معلم هوشمند استفاده کرد.",
}, { status: 403, headers });

async function hasActiveExam(userId: string) {
  const [attempt] = await getDb().select({ id: assessmentExamAttempts.id })
    .from(assessmentExamAttempts)
    .where(and(eq(assessmentExamAttempts.studentUserId, userId), eq(assessmentExamAttempts.status, "in_progress")))
    .limit(1);
  return Boolean(attempt);
}

/** Dedicated visual path; never falls through to transcript, text model or seed answers. */
export async function POST(request: NextRequest) {
  if (!validSameOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers });
  }
  if (process.env.DENA_TUTOR_REVIEWED_VISUAL_ENABLED !== "1") return unavailable();

  const actor = await getServerAccessContext();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  if (!actor.memberships.some(({ role }) => role === "student")) return unavailable();
  const parsed = reviewedVisualRequest.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400, headers });
  const scope = { ...parsed.data, subjectUserId: actor.userId };
  if (!await hasStudentEntitlement(actor.userId, scope.courseId)) return unavailable();
  if (await hasActiveExam(actor.userId)) return examResponse();

  const visualAnswer = await readExactReviewedVisualEvidence(scope, async (currentScope) => {
    // When a real reader replaces the default-deny adapter, its exact evidence
    // read runs only after a fresh identity, entitlement and exam check.
    const current = await getServerAccessContext();
    if (current?.userId !== actor.userId || !current.memberships.some(({ role }) => role === "student") ||
      !await hasStudentEntitlement(actor.userId, scope.courseId) || await hasActiveExam(actor.userId)) return null;
    return readCurrentReviewedVisualEvidence(currentScope);
  });
  if (!visualAnswer) return unavailable();

  return NextResponse.json({ answerMode: VISUAL_ANSWER_MODE, visualAnswer }, { headers });
}
