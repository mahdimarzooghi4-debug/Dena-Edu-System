import { describe, expect, it } from "vitest";
import { visualAnswerSchema } from "./ai-tutor-visual-contract";

const source = {
  kind: "reviewed_video_frame",
  assetId: "20bcc250-aa58-4149-b24a-551ac11639e8",
  title: "درس ساختگی",
  timestampSeconds: 8,
};
const triangle = {
  kind: "triangle_altitude", left: { x: 14, y: 74 },
  right: { x: 85, y: 74 }, apex: { x: 51, y: 22 },
};
const bars = { kind: "percent_bars", bars: [{ label: "الف", percent: 0 }, { label: "ب", percent: 100 }] };
const ok = (diagram: unknown, src: unknown = source) => visualAnswerSchema.safeParse({ source: src, diagram }).success;

describe("student visual answer", () => {
  it("accepts bounded triangle and chart models with valid video provenance", () => {
    expect(ok(triangle)).toBe(true);
    expect(ok(bars)).toBe(true);
  });

  it("rejects raw data transports, unknown shapes and inconsistent geometry", () => {
    expect(ok({ ...triangle, svg: "<svg/>" })).toBe(false);
    expect(ok({ ...triangle, right: { x: 85, y: 55 } })).toBe(false);
    expect(ok({ ...triangle, apex: { x: 87, y: 25 } })).toBe(false);
    expect(ok({ ...bars, bars: [{ label: "الف", percent: 101 }, bars.bars[1]] })).toBe(false);
    expect(ok({ ...bars, bars: [{ label: "<img>", percent: 30 }, bars.bars[1]] })).toBe(false);
    expect(ok({ ...bars, bars: [bars.bars[0], bars.bars[0]] })).toBe(false);
    expect(ok(triangle, { ...source, assetId: "https://example.test/invalid-id" })).toBe(false);
    expect(ok(triangle, { ...source, timestampSeconds: -1 })).toBe(false);
    expect(ok(triangle, { ...source, imageUrl: "https://example.test/image" })).toBe(false);
  });
});
