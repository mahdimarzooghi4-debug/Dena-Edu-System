import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const checks = vi.hoisted(() => ({
  actor: vi.fn(), enrollment: vi.fn(), exams: vi.fn(), retrieve: vi.fn(), allowed: vi.fn(),
}));
vi.mock("@/server/access/actor", () => ({ getServerAccessContext: checks.actor }));
vi.mock("@/server/access/role-application-contracts", () => ({
  validSameOrigin: (origin: string | null) => origin === "https://dena.test",
}));
vi.mock("@/server/student/entitlement", () => ({ hasStudentEntitlement: checks.enrollment }));
vi.mock("@/server/ai-tutor/video-transcript", () => ({
  retrieveStudentVideoTranscript: checks.retrieve, isStudentVideoTutorSourceAvailable: checks.allowed,
}));
vi.mock("@/db", () => ({
  getDb: () => ({ select: () => ({ from: () => ({ where: () => ({ limit: checks.exams }) }) }) }),
}));
vi.mock("@/server/student/ai-tutor-profile", () => ({
  getStudentTutorPracticeStats: vi.fn().mockResolvedValue(null),
  recordStudentTutorTopic: vi.fn(),
}));
vi.mock("@/server/student/course-practice", () => ({ getStudentPractice: vi.fn().mockResolvedValue(null) }));

const source = { id: "fixture-video", title: "جمع کسرها", kind: "video", conceptId: null };
const question = "جمع کسرها چگونه است؟";
const excerpt = "برای جمع کسر، مخرج مشترک پیدا کنید.";
const url = "https://dena.test/api/student/ai-tutor";
const request = (origin = "https://dena.test") => new NextRequest(url, {
  method: "POST",
  headers: { origin, "Content-Type": "application/json" },
  body: JSON.stringify({ courseId: "123e4567-e89b-42d3-a456-426614174000", message: question }),
});
const generatedAnswer = "صورت‌ها را بعد از یافتن مخرج مشترک جمع کنید.";
const inference = vi.fn<typeof fetch>();
const ok = () => Response.json({
  model: "dena-qwen",
  choices: [{ finish_reason: "stop", message: { content: generatedAnswer } }],
});

beforeEach(() => {
  checks.actor.mockReset().mockResolvedValue({ userId: "test-student", memberships: [{ role: "student" }] });
  checks.enrollment.mockReset().mockResolvedValue(true);
  checks.exams.mockReset().mockResolvedValue([]);
  checks.retrieve.mockReset().mockResolvedValue({ answer: "پاسخ به صورت نقل قول", source, sourceExcerpt: excerpt });
  checks.allowed.mockReset().mockResolvedValue(true);
  inference.mockReset().mockImplementation(async () => ok());
  vi.stubGlobal("fetch", inference);
  vi.stubEnv("DENA_LOCAL_QWEN_ENABLED", "1");
  vi.stubEnv("DENA_LOCAL_QWEN_ENDPOINT", "http://qwen:8000/v1/chat/completions");
  vi.stubEnv("DENA_LOCAL_QWEN_TOKEN", "synthetic-token-for-tests-only-0000");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("student tutor Qwen route", () => {
  it("uses only the accepted excerpt with app-controlled evidence and no raw payload", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store, max-age=0");
    const result = await response.json();
    expect(result).toMatchObject({ answer: generatedAnswer, source, answerMode: "local_qwen" });
    expect(result).not.toHaveProperty("sourceExcerpt");
    const payload = JSON.parse(String(inference.mock.calls[0][1]?.body));
    expect(JSON.parse(payload.messages[1].content)).toEqual({ question, source: excerpt });
    expect(checks.allowed).toHaveBeenCalledOnce();
  });

  it("uses extractive fallback on failure or default-off", async () => {
    inference.mockImplementationOnce(async () => new Response(null, { status: 503 }));
    expect(await (await POST(request())).json()).toMatchObject({
      answer: "پاسخ به صورت نقل قول", source, answerMode: "approved_excerpt",
    });
    vi.stubEnv("DENA_LOCAL_QWEN_ENABLED", "0");
    expect(await (await POST(request())).json()).toMatchObject({ answerMode: "approved_excerpt" });
    expect(inference).toHaveBeenCalledTimes(1);
  });

  it("uses a vetted static lesson when there is no relevant video", async () => {
    checks.retrieve.mockResolvedValue(null);
    const response = await POST(request());
    expect(await response.json()).toMatchObject({
      answer: generatedAnswer, answerMode: "local_qwen", source: { id: "math.fractions.add.v1" },
    });
    const payload = JSON.parse(String(inference.mock.calls[0][1]?.body));
    expect(JSON.parse(payload.messages[1].content)).toEqual({ question, source: expect.stringContaining("مخرج مشترک") });
    expect(checks.allowed).not.toHaveBeenCalled();
    inference.mockImplementationOnce(async () => new Response(null, { status: 503 }));
    expect(await (await POST(request())).json()).toMatchObject({ answerMode: "starter_corpus" });
  });

  it("does not call an upstream for unentitled or unsigned users", async () => {
    checks.enrollment.mockResolvedValueOnce(false);
    expect((await POST(request())).status).toBe(404);
    checks.actor.mockResolvedValueOnce(null);
    expect((await POST(request())).status).toBe(401);
    checks.actor.mockResolvedValueOnce({ userId: "test-admin", memberships: [{ role: "admin" }] });
    expect((await POST(request())).status).toBe(404);
    expect((await POST(request("https://elsewhere.test"))).status).toBe(403);
    expect(inference).not.toHaveBeenCalled();
    expect(checks.retrieve).not.toHaveBeenCalled();
  });

  it("does not call an upstream during an existing exam or without a source", async () => {
    checks.exams.mockResolvedValueOnce([{ id: "test-exam" }]);
    expect(await (await POST(request())).json()).toMatchObject({ code: "ACTIVE_EXAM" });
    checks.retrieve.mockResolvedValueOnce(null);
    const unsupported = new NextRequest(url, {
      method: "POST",
      headers: { origin: "https://dena.test", "Content-Type": "application/json" },
      body: JSON.stringify({ courseId: "123e4567-e89b-42d3-a456-426614174000", message: "پرسش نامرتبط" }),
    });
    expect((await POST(unsupported)).status).toBe(422);
    expect(inference).not.toHaveBeenCalled();
  });

  it("discards output on a new exam or source revocation while model was answering", async () => {
    checks.exams.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: "new-exam" }]);
    expect(await (await POST(request())).json()).toMatchObject({ code: "ACTIVE_EXAM" });
    checks.allowed.mockResolvedValueOnce(false);
    const revoked = await POST(request());
    expect(revoked.status).toBe(404);
    expect(await revoked.json()).not.toHaveProperty("answer");
  });
});
