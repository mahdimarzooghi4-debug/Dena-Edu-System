import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readExactReviewedVisualEvidence, type ReviewedVisualScope } from "@/server/ai-tutor/reviewed-visual-evidence";
import { POST } from "./route";

const checks = vi.hoisted(() => ({ actor: vi.fn(), enrollment: vi.fn(), exams: vi.fn(), evidence: vi.fn() }));
vi.mock("@/server/access/actor", () => ({ getServerAccessContext: checks.actor }));
vi.mock("@/server/access/role-application-contracts", () => ({ validSameOrigin: (origin: string | null) => origin === "https://dena.test" }));
vi.mock("@/server/student/entitlement", () => ({ hasStudentEntitlement: checks.enrollment }));
vi.mock("@/db", () => ({
  getDb: () => ({ select: () => ({ from: () => ({ where: () => ({ limit: checks.exams }) }) }) }),
}));
vi.mock("@/server/ai-tutor/reviewed-visual-evidence", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/server/ai-tutor/reviewed-visual-evidence")>(),
  readCurrentReviewedVisualEvidence: checks.evidence,
}));

const subjectUserId = "synthetic-student";
const courseId = "123e4567-e89b-42d3-a456-426614174000";
const assetId = "20bcc250-aa58-4149-b24a-551ac11639e8";
const otherId = "60bcc250-aa58-4149-b24a-551ac11639e8";
const text = "در نمودار درصدها چند است؟";
const url = "https://dena.test/api/student/ai-tutor/visual";
const actor = { userId: subjectUserId, memberships: [{ role: "student" }] };
const request = (timestampSeconds = 12, extra: Record<string, unknown> = {}, origin = "https://dena.test") =>
  new NextRequest(url, {
    method: "POST", headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify({ courseId, assetId, timestampSeconds, message: text, ...extra }),
  });
const review = (seconds: number) => ({
  subjectUserId, courseId, message: text, rights: "approved_visual_derivative",
  permissionEventId: otherId, reviewId: otherId, reviewState: "approved",
  videoSha256: "f".repeat(64), frameSha256: (seconds === 12 ? "0" : "1").repeat(64),
  visualAnswer: {
    source: { kind: "reviewed_video_frame", assetId, title: "حالت آزمایشی نمودار", timestampSeconds: seconds },
    diagram: { kind: "percent_bars", bars: [{ label: "الف", percent: seconds === 12 ? 18 : 74 }, { label: "ب", percent: 45 }] },
  },
});
const noDiagram = async (result: Response, status = 404) => {
  expect(result.status).toBe(status);
  expect(result.headers.get("cache-control")).toBe("private, no-store, max-age=0");
  const body = await result.json();
  expect(body).not.toHaveProperty("visualAnswer");
  expect(body).not.toHaveProperty("answer");
  expect(body).not.toHaveProperty("sourceExcerpt");
  return body;
};

beforeEach(() => {
  checks.actor.mockReset().mockResolvedValue(actor);
  checks.enrollment.mockReset().mockResolvedValue(true);
  checks.exams.mockReset().mockResolvedValue([]);
  checks.evidence.mockReset().mockImplementation(({ timestampSeconds }: ReviewedVisualScope) =>
    Promise.resolve(timestampSeconds === 12 || timestampSeconds === 40 ? review(timestampSeconds) : null));
  vi.stubEnv("DENA_TUTOR_REVIEWED_VISUAL_ENABLED", "1");
});
afterEach(() => vi.unstubAllEnvs());

describe("student reviewed visual answer entry point", () => {
  it("uses the exact fixture frame and shows different percentages for the same question", async () => {
    for (const [seconds, percent] of [[12, 18], [40, 74]]) {
      const response = await POST(request(seconds));
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("private, no-store, max-age=0");
      const data = await response.json();
      expect(data).toEqual({ answerMode: "reviewed_video_visual", visualAnswer: review(seconds).visualAnswer });
      expect(data.visualAnswer.diagram.bars[0].percent).toBe(percent);
      expect(data.visualAnswer.source.timestampSeconds).toBe(seconds);
    }
    expect(checks.evidence.mock.calls.map(([scope]) => scope.timestampSeconds)).toEqual([12, 12, 40, 40]);
  });

  it("denies default-off, foreign origin, unknown identity, non-student, no entitlement and extra request data", async () => {
    vi.stubEnv("DENA_TUTOR_REVIEWED_VISUAL_ENABLED", "");
    await noDiagram(await POST(request()));
    vi.stubEnv("DENA_TUTOR_REVIEWED_VISUAL_ENABLED", "1");
    await noDiagram(await POST(request(12, {}, "https://foreign.test")), 403);
    checks.actor.mockResolvedValueOnce(null);
    await noDiagram(await POST(request()), 401);
    checks.actor.mockResolvedValueOnce({ ...actor, memberships: [{ role: "admin" }] });
    await noDiagram(await POST(request()));
    checks.enrollment.mockResolvedValueOnce(false);
    await noDiagram(await POST(request()));
    await noDiagram(await POST(request(12, { visualAnswer: review(12).visualAnswer })), 400);
    expect(checks.evidence).not.toHaveBeenCalled();
  });

  it("denies unknown, revoked, failed, unreviewed and mismatched sources without showing text", async () => {
    await noDiagram(await POST(request(17)));
    checks.evidence.mockResolvedValueOnce(review(12)).mockResolvedValueOnce(null);
    await noDiagram(await POST(request()));
    checks.evidence.mockRejectedValueOnce(new Error("reader unavailable"));
    await noDiagram(await POST(request()));
    checks.evidence.mockResolvedValueOnce({ ...review(12), reviewState: "pending" });
    await noDiagram(await POST(request()));
    for (const wrong of [
      { ...review(12), subjectUserId: "foreign-student" },
      { ...review(12), courseId: otherId },
      { ...review(12), message: "پرسش دیگر" },
      { ...review(12), visualAnswer: { ...review(12).visualAnswer, source: { ...review(12).visualAnswer.source, assetId: otherId } } },
      review(40),
      { ...review(12), rights: "transcript_only" },
    ]) {
      checks.evidence.mockResolvedValueOnce(wrong);
      await noDiagram(await POST(request()));
    }
    checks.evidence.mockResolvedValueOnce(review(12)).mockResolvedValueOnce({ ...review(12), frameSha256: "9".repeat(64) });
    await noDiagram(await POST(request()));
  });

  it("denies an exam or withdrawn entitlement before confirming the pending review", async () => {
    checks.exams.mockResolvedValueOnce([{ id: "exam" }]);
    expect(await noDiagram(await POST(request()), 403)).toMatchObject({ code: "ACTIVE_EXAM" });
    checks.exams.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: "new-exam" }]);
    await noDiagram(await POST(request()));
    checks.enrollment.mockResolvedValueOnce(true).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await noDiagram(await POST(request()));
    checks.actor.mockResolvedValueOnce(actor).mockResolvedValueOnce(actor).mockResolvedValueOnce({ ...actor, userId: "new-student" });
    await noDiagram(await POST(request()));
  });

  it("default deny adapter never claims fixture is real reviewed content", async () => {
    const { readCurrentReviewedVisualEvidence } = await vi.importActual<typeof import("@/server/ai-tutor/reviewed-visual-evidence")>("@/server/ai-tutor/reviewed-visual-evidence");
    expect(await readExactReviewedVisualEvidence({
      courseId, assetId, message: text, timestampSeconds: 12, subjectUserId,
    }, readCurrentReviewedVisualEvidence)).toBeNull();
  });
});
