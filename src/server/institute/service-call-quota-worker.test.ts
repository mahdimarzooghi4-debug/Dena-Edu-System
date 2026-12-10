import { afterEach, describe, expect, it, vi } from "vitest";
import { isQuotaSweepCursor, secureServiceCallQuotaWorkerToken } from "./service-call-quota-worker";

describe("LiveKit quota worker authentication", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("accepts only the configured worker token over bearer authorization", () => {
    vi.stubEnv("DENA_LIVEKIT_ENABLED", "1");
    vi.stubEnv("DENA_LIVEKIT_QUOTA_WORKER_TOKEN", "q".repeat(48));
    vi.stubEnv("LIVEKIT_API_SECRET", "l".repeat(48));
    expect(secureServiceCallQuotaWorkerToken(`Bearer ${"q".repeat(48)}`)).toBe(true);
    expect(secureServiceCallQuotaWorkerToken("q".repeat(48))).toBe(false);
    expect(secureServiceCallQuotaWorkerToken(`Bearer ${"x".repeat(48)}`)).toBe(false);
    vi.stubEnv("DENA_LIVEKIT_ENABLED", "0");
    expect(secureServiceCallQuotaWorkerToken(`Bearer ${"q".repeat(48)}`)).toBe(false);
  });
});


describe("quota sweep cursor", () => {
  it("accepts only canonical UUID-shaped positions", () => {
    expect(isQuotaSweepCursor("123e4567-e89b-42d3-a456-426614174000")).toBe(true);
    for (const value of ["", "a", "a".repeat(36), "123e4567-e89b-42d3-a456-426614174000,other"]) {
      expect(isQuotaSweepCursor(value)).toBe(false);
    }
  });
});
