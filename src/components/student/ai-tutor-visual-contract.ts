import { z } from "zod";

export const VISUAL_ANSWER_MODE = "reviewed_video_visual";
const point = z.object({
  x: z.number().int().min(12).max(88),
  y: z.number().int().min(14).max(80),
}).strict();

const triangle = z.object({
  kind: z.literal("triangle_altitude"),
  left: point,
  right: point,
  apex: point,
}).strict().refine(({ left, right, apex }) =>
  left.y === right.y && left.y - apex.y >= 12 &&
  apex.x - left.x >= 8 && right.x - apex.x >= 8,
);

const bar = z.object({
  label: z.string().trim().min(1).max(12).regex(/^[\p{L}\p{M}\p{N} -]+$/u),
  percent: z.number().min(0).max(100),
}).strict();
const bars = z.object({
  kind: z.literal("percent_bars"),
  bars: z.array(bar).min(2).max(4),
}).strict().refine(({ bars }) => new Set(bars.map(({ label }) => label)).size === bars.length);

// The producer must check entitlement, evidence approval (and revision) and
// active exams after inference, before emitting this provenance assertion.
// This schema validates structure, not the truth of that server-side assertion.
export const visualAnswerSchema = z.object({
  source: z.object({
    kind: z.literal("reviewed_video_frame"),
    assetId: z.uuid(),
    title: z.string().trim().min(1).max(160),
    timestampSeconds: z.number().int().min(0).max(86_400),
  }).strict(),
  diagram: z.union([triangle, bars]),
}).strict();

export type TutorVisualAnswer = z.infer<typeof visualAnswerSchema>;
