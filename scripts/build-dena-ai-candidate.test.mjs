import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { assembleCandidateBatches, buildInitialCandidate } from "./build-dena-ai-candidate.mjs";

function record(recordId, split, sourceRef, input = recordId) {
  return { recordId, input, target: "پاسخ آموزشی", sourceRef, sourceVersion: "v1", split };
}
const batch = (path, records) => ({ path, content: records.map(r => JSON.stringify(r)).join("\n") + "\n" });

test("candidate build is deterministic, reports source overlap and never authorizes training", () => {
  const a = batch("a", [record("rec-001", "train", "chap.sch.ir/books/1/pdf-page-2")]);
  const b = batch("b", [record("rec-002", "validation", "chap.sch.ir/books/1/pdf-page-3")]);
  const result = assembleCandidateBatches([b, a]);
  assert.deepEqual(result, assembleCandidateBatches([a, b]));
  assert.equal(result.report.trainingAuthorized, false);
  assert.equal(result.report.independentEvaluation, false);
  assert.deepEqual(result.report.sourceGroupsAcrossSplits, ["chap.sch.ir/books/1"]);
  assert.deepEqual(result.report.splits, { train: 1, validation: 1 });
  assert.equal(result.report.sha256, createHash("sha256").update(result.jsonl).digest("hex"));
});

test("reject duplicate IDs, duplicate content, extra fields and non-training record types", () => {
  const row = record("rec-001", "train", "dena:seed:v1");
  for (const invalid of [
    { ...row, input: "different" },
    { ...row, recordId: "rec-002" },
    { ...row, recordId: "rec-002", input: "different", studentUserId: "private" },
    { ...row, recordId: "rec-002", input: "different", split: "evaluation" },
    { ...row, recordId: "rec-002", input: "contact user@example.test" },
  ]) assert.throws(() => assembleCandidateBatches([batch("a", [row, invalid])]));
});

test("build actual repository candidates into fresh private output without approved manifest", async () => {
  const parent = await mkdtemp(join(tmpdir(), "dena-candidate-test-"));
  try {
    const out = join(parent, "version");
    const report = await buildInitialCandidate(out);
    assert.equal(report.recordCount, 36);
    assert.deepEqual(report.splits, { train: 27, validation: 9 });
    assert.equal(report.trainingAuthorized, false);
    assert.equal(JSON.parse(await readFile(join(out, "candidate-report.json"), "utf8")).sha256, report.sha256);
    await assert.rejects(() => readFile(join(out, "manifest.json")));
    await assert.rejects(() => buildInitialCandidate(out));
  } finally { await rm(parent, { recursive: true, force: true }); }
});
