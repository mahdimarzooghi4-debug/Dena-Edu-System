import { z } from "zod";
import { visualAnswerSchema } from "@/components/student/ai-tutor-visual-contract";

export const reviewedVisualRequest = z.object({
  courseId: z.uuid(),
  assetId: z.uuid(),
  timestampSeconds: z.number().int().min(0).max(86_400),
  message: z.string().trim().min(1).max(3000).transform((value) => value.normalize("NFC")),
}).strict();

const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
export const reviewedVisualEvidence = z.object({
  subjectUserId: z.string().min(1).max(128),
  courseId: z.uuid(),
  message: z.string().min(1).max(3000),
  rights: z.literal("approved_visual_derivative"),
  permissionEventId: z.uuid(),
  reviewId: z.uuid(),
  reviewState: z.literal("approved"),
  videoSha256: sha256,
  frameSha256: sha256,
  visualAnswer: visualAnswerSchema,
}).strict();

export type ReviewedVisualScope = z.infer<typeof reviewedVisualRequest> & { subjectUserId: string };
export type ReadReviewedVisualEvidence = (scope: ReviewedVisualScope) => Promise<unknown>;

// Deliberately unavailable: existing permissions cover transcript retrieval, not
// approved visual derivatives. No runtime config can manufacture a rights grant
// or make worker output a human-reviewed answer. An authority must supply both.
export const readCurrentReviewedVisualEvidence: ReadReviewedVisualEvidence = () => Promise.resolve(null);

export async function readExactReviewedVisualEvidence(
  scope: ReviewedVisualScope,
  read: ReadReviewedVisualEvidence,
) {
  const match = (raw: unknown) => {
    const parsed = reviewedVisualEvidence.safeParse(raw);
    if (!parsed.success) return null;
    const candidate = parsed.data;
    const source = candidate.visualAnswer.source;
    return candidate.subjectUserId === scope.subjectUserId &&
      candidate.courseId === scope.courseId && candidate.message === scope.message &&
      source.assetId === scope.assetId && source.timestampSeconds === scope.timestampSeconds
      ? candidate : null;
  };
  // A read implementation must query current video rights, source/frame bytes,
  // publication, review record and its revision. Check again immediately before
  // display; even an otherwise valid second answer cannot replace the first.
  try {
    const selected = match(await read(scope));
    if (!selected) return null;
    // Serialize the validated DTO before the second call so a mutable provider
    // object cannot silently change the selected review during validation.
    const expected = JSON.stringify(selected);
    const current = match(await read(scope));
    return current && JSON.stringify(current) === expected ? current.visualAnswer : null;
  } catch {
    return null;
  }
}
