import { describe, expect, it, vi } from "vitest";
import { explainWithLocalQwen } from "./local-qwen";

const input = { question: "کسر چیست؟", excerpt: "کسر نشان‌دهندهٔ بخشی از یک کل است." };
const env = {
  DENA_LOCAL_QWEN_ENABLED: "1",
  DENA_LOCAL_QWEN_ENDPOINT: "http://qwen:8000/v1/chat/completions",
  DENA_LOCAL_QWEN_TOKEN: "synthetic-token-for-tests-only-0000",
};

function completion(content: unknown, finish_reason = "stop", model = "dena-qwen") {
  return Response.json({ model, choices: [{ finish_reason, message: { content } }] });
}

describe("private Qwen tutor", () => {
  it("makes one bounded POST with just question and excerpt; never follows redirects", async () => {
    const request = vi.fn<typeof fetch>(async () => completion("کسر یک بخش از کل است."));
    expect(await explainWithLocalQwen(input, env, request)).toBe("کسر یک بخش از کل است.");
    expect(request).toHaveBeenCalledTimes(1);
    const [url, options] = request.mock.calls[0];
    const payload = JSON.parse(String(options?.body));
    expect(url).toBe(env.DENA_LOCAL_QWEN_ENDPOINT);
    expect(options).toMatchObject({ method: "POST", cache: "no-store", redirect: "error" });
    expect(payload).toMatchObject({ model: "dena-qwen", stream: false, max_tokens: 512 });
    expect(JSON.parse(payload.messages[1].content)).toEqual({ question: input.question, source: input.excerpt });
    expect(payload).not.toHaveProperty("tools");
  });

  it.each([
    { ...env, DENA_LOCAL_QWEN_ENABLED: "0" },
    { ...env, DENA_LOCAL_QWEN_ENDPOINT: "https://example.test/v1/chat/completions" },
    { ...env, DENA_LOCAL_QWEN_ENDPOINT: "http://qwen:8000/v1/chat/completions?x=y" },
    { ...env, DENA_LOCAL_QWEN_TOKEN: "ab" },
  ])("does not call fetch when disabled or outside exact allowlist", async (config) => {
    const request = vi.fn<typeof fetch>();
    expect(await explainWithLocalQwen(input, config, request)).toBeUndefined();
    expect(request).not.toHaveBeenCalled();
  });

  it.each([
    () => completion("DENA_NO_ANSWER"),
    () => completion("بخش اول پاسخ", "length"),
    () => completion("پاسخ مدل دیگر", "stop", "other"),
    () => completion("پیوند https://example.test/"),
    () => completion("ب".repeat(20000)),
    () => Response.redirect("https://example.test"),
    () => new Response("{bad", { headers: { "content-type": "application/json" } }),
    () => new Response(null, { status: 503 }),
  ])("does not surface invalid or unusable upstream responses", async (makeResponse) => {
    expect(await explainWithLocalQwen(input, env, async () => makeResponse())).toBeNull();
  });

  it("propagates cancellation and falls back without retries", async () => {
    const controller = new AbortController();
    const request = vi.fn<typeof fetch>(async (_, options) => {
      expect(options?.signal).toBe(controller.signal);
      controller.abort();
      controller.signal.throwIfAborted();
      throw new Error("unreachable");
    });
    expect(await explainWithLocalQwen(input, env, request, controller.signal)).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("limits simultaneous inference in the web process", async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    const slow = vi.fn<typeof fetch>(async () => {
      await pending;
      return completion("بخشی از یک کل.");
    });
    const first = explainWithLocalQwen(input, env, slow);
    const second = explainWithLocalQwen(input, env, slow);
    try {
      expect(await explainWithLocalQwen(input, env, slow)).toBeUndefined();
      expect(slow).toHaveBeenCalledTimes(2);
    } finally {
      release();
      await Promise.all([first, second]);
    }
  });
});
