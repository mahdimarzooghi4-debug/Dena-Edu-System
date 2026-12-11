import { describe, expect, it } from "vitest";
import { classifyCallEnd, serviceCallEndRequest } from "./call-room-end";

describe("service call end contract", () => {
  it("uses the student endpoint for a student", () => {
    expect(serviceCallEndRequest("call/id", "student")).toEqual({
      url: "/api/student/service-calls/call%2Fid/end", body: "{}",
    });
  });
  it("uses the institute endpoint and existing end action for an institute", () => {
    expect(serviceCallEndRequest("call/id", "institute")).toEqual({
      url: "/api/institute/service-calls/call%2Fid", body: '{"action":"end"}',
    });
  });
  it("accepts only a successful matching ended call, including an idempotent retry", () => {
    expect(classifyCallEnd(200, { call: { id: "call", status: "ended", duplicate: false } }, "call")).toBe("confirmed");
    expect(classifyCallEnd(200, { call: { id: "call", status: "ended", duplicate: true } }, "call")).toBe("confirmed");
    expect(classifyCallEnd(200, { call: { id: "other", status: "ended" } }, "call")).toBe("unconfirmed");
    expect(classifyCallEnd(200, { call: { id: "call", status: "started" } }, "call")).toBe("unconfirmed");
    expect(classifyCallEnd(200, null, "call")).toBe("unconfirmed");
    expect(classifyCallEnd(404, { call: { id: "call", status: "ended" } }, "call")).toBe("unconfirmed");
  });
  it("distinguishes known media close failure from an ambiguous 503 or denial", () => {
    expect(classifyCallEnd(503, { error: "media_shutdown_failed" }, "call")).toBe("media_shutdown_failed");
    expect(classifyCallEnd(503, { error: "Gateway unavailable" }, "call")).toBe("unconfirmed");
    expect(classifyCallEnd(503, null, "call")).toBe("unconfirmed");
    expect(classifyCallEnd(403, { error: "media_shutdown_failed" }, "call")).toBe("unconfirmed");
  });
});
