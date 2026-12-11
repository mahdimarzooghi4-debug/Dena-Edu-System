import { describe, expect, it, vi } from "vitest";
import { readAsrWorkerConfig, runAsrWorkerLoop } from "./asr-worker-runtime";

const env = {
  DENA_ASR_WORKER_ENABLED: "1", DATABASE_URL: "postgresql://test.invalid/test",
  DENA_ASR_PYTHON_PATH: "/private/python", DENA_ASR_RUNNER_PATH: "/private/asr.py",
  DENA_ASR_MODEL_DIR: "/private/model", DENA_ASR_MEDIA_ROOT: "/private/media",
  DENA_ASR_MANIFEST_SHA256: "a".repeat(64), DENA_ASR_DEVICE: "cpu",
  DENA_ASR_COMPUTE_TYPE: "int8", DENA_ASR_MAX_MEDIA_BYTES: "1000",
  DENA_ASR_MAX_DURATION_SECONDS: "10", DENA_ASR_TIMEOUT_MS: "100",
  DENA_ASR_LEASE_MS: "200", DENA_ASR_COMPLETION_MARGIN_MS: "50",
  DENA_ASR_MAX_ATTEMPTS: "3", DENA_ASR_POLL_INTERVAL_MS: "10",
};

describe("ASR worker runtime", () => {
  it("is off by default and rejects incomplete or inconsistent enabled config", () => {
    expect(readAsrWorkerConfig({})).toBeNull();
    expect(readAsrWorkerConfig({ DENA_ASR_WORKER_ENABLED: "0" })).toBeNull();
    expect(() => readAsrWorkerConfig({ DENA_ASR_WORKER_ENABLED: "true" })).toThrow();
    for (const change of [
      { DATABASE_URL: "" }, { DENA_ASR_DEVICE: "auto" },
      { DENA_ASR_LEASE_MS: "149" }, { DENA_ASR_MAX_ATTEMPTS: "10001" },
      { DENA_ASR_POLL_INTERVAL_MS: "0" }, { DENA_ASR_TIMEOUT_MS: "1e2" },
    ]) expect(() => readAsrWorkerConfig({ ...env, ...change })).toThrow();
    expect(readAsrWorkerConfig(env)?.limits).toEqual({ leaseMs: 200, maxAttempts: 3 });
  });

  it("never claims before a successful preflight", async () => {
    const processNext = vi.fn(async () => ({ status: "empty" as const }));
    await expect(runAsrWorkerLoop({
      signal: new AbortController().signal, once: true,
      preflight: async () => { throw new Error("model unavailable"); },
      processNext, wait: async () => {}, report: () => {},
    })).rejects.toThrow("model unavailable");
    expect(processNext).not.toHaveBeenCalled();
  });

  it("once claims at most one job, and does not wait afterwards", async () => {
    const order: string[] = [];
    await runAsrWorkerLoop({
      signal: new AbortController().signal, once: true,
      preflight: async () => { order.push("preflight"); },
      processNext: async () => { order.push("claim"); return { status: "draft_ready" }; },
      wait: async () => { order.push("wait"); },
      report: status => order.push(status),
    });
    expect(order).toEqual(["preflight", "claim", "draft_ready"]);
  });

  it("waits between claims and stops after the in-flight job on shutdown", async () => {
    const stop = new AbortController();
    const order: string[] = [];
    let claims = 0;
    await runAsrWorkerLoop({
      signal: stop.signal, once: false, preflight: async () => {},
      processNext: async () => {
        claims++;
        order.push("claim");
        if (claims === 2) stop.abort();
        return { status: "empty" };
      },
      wait: async () => { order.push("wait"); },
      report: status => order.push(status),
    });
    expect(order).toEqual(["claim", "empty", "wait", "claim", "empty"]);
  });
});
