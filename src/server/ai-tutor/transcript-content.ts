import { createHash } from "node:crypto";

/** Canonical processing used by both reviewed manual transcripts and internal
 * processing drafts. The hash identifies the normalized TEXT, not media bytes.
 */
export function normalizeVideoTranscript(value: string) {
  return value.replace(/\r\n?/gu, "\n")
    .replace(/[ \t]+/gu, " ").replace(/\n{3,}/gu, "\n\n").trim();
}

function splitTranscript(value: string): string[] {
  const normalized = normalizeVideoTranscript(value);
  const chunks: string[] = [];
  let current = "";
  for (const word of normalized.split(/\s+/u)) {
    const next = current ? current + " " + word : word;
    if (word.length > 900) {
      if (current) chunks.push(current);
      const codepoints = Array.from(word);
      for (let index = 0; index < codepoints.length; index += 900) {
        const piece = codepoints.slice(index, index + 900).join("");
        if (piece.length) chunks.push(piece);
      }
      current = "";
    } else if (next.length > 900 && current) {
      chunks.push(current);
      current = word;
    } else current = next;
  }
  if (current) chunks.push(current);
  return chunks;
}


export function prepareVideoTranscript(value: string) {
  const normalized = normalizeVideoTranscript(value);
  // Same input and storage limits as the existing reviewed transcript flow.
  if (value.length > 20000 || normalized.length < 80 || normalized.length > 20000) return null;
  const chunks = splitTranscript(normalized);
  if (!chunks.length || chunks.length > 100 || chunks.some(chunk => Array.from(chunk).length > 1000)) return null;
  return { normalized, chunks, sourceSha256: createHash("sha256").update(normalized, "utf8").digest("hex") };
}
