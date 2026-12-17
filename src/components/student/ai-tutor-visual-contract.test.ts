import { describe, expect, it } from "vitest";
import { visualAnswerSchema } from "./ai-tutor-visual-contract";
import { getTriangleAltitude } from "./triangle-altitude";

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

  it("computes the actual perpendicular for vertical, slanted and obtuse bases", () => {
    const vertical = { ...triangle, left: { x: 30, y: 18 }, right: { x: 30, y: 75 }, apex: { x: 76, y: 44 } };
    expect(ok(vertical)).toBe(true);
    expect(getTriangleAltitude(vertical)?.foot).toEqual({ x: 30, y: 44 });
    const obtuse = { ...triangle, left: { x: 38, y: 70 }, right: { x: 85, y: 70 }, apex: { x: 19, y: 22 } };
    expect(ok(obtuse)).toBe(true);
    expect(getTriangleAltitude(obtuse)).toMatchObject({ foot: { x: 19, y: 70 }, extensionStart: obtuse.left });
    const slanted = { ...triangle, left: { x: 22, y: 22 }, right: { x: 78, y: 78 }, apex: { x: 25, y: 65 } };
    expect(ok(slanted)).toBe(true);
    expect(getTriangleAltitude(slanted)?.foot.x).toBeCloseTo(45);
    expect(getTriangleAltitude(slanted)?.foot.y).toBeCloseTo(45);
    const clipped = { ...triangle, left: { x: 20, y: 20 }, right: { x: 32, y: 70 }, apex: { x: 88, y: 80 } };
    expect(ok(clipped)).toBe(false);
  });

  it("rejects raw data transports, unknown shapes and inconsistent geometry", () => {
    expect(ok({ ...triangle, svg: "<svg/>" })).toBe(false);
    expect(ok({ ...triangle, right: { x: 15, y: 74 } })).toBe(false);
    expect(ok({ ...triangle, apex: { x: 51, y: 73 } })).toBe(false);
    expect(ok({ ...bars, bars: [{ label: "الف", percent: 101 }, bars.bars[1]] })).toBe(false);
    expect(ok({ ...bars, bars: [{ label: "<img>", percent: 30 }, bars.bars[1]] })).toBe(false);
    expect(ok({ ...bars, bars: [bars.bars[0], bars.bars[0]] })).toBe(false);
    expect(ok(triangle, { ...source, assetId: "https://example.test/invalid-id" })).toBe(false);
    expect(ok(triangle, { ...source, timestampSeconds: -1 })).toBe(false);
    expect(ok(triangle, { ...source, imageUrl: "https://example.test/image" })).toBe(false);
  });
});
