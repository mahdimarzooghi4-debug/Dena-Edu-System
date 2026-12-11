import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, realpath, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { admitTrainingInputs } from "./admit-dena-ai-training.mjs";

const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const row = (recordId, split, sourceRef, input) => ({
  recordId, split, sourceRef, input, target: "پاسخ آموزشی آزمایشی", sourceVersion: "v1",
});
async function fixture(t, options = {}) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "dena-admission-")));
  t.after(() => rm(root, { recursive: true, force: true }));
  async function dataset(name, mode, records) {
    const directory = join(root, name);
    await mkdir(directory);
    const data = records.map(record => JSON.stringify(record)).join("\n") + "\n";
    await writeFile(join(directory, "records.jsonl"), data);
    const manifest = {
      schemaVersion: "dena-ai-dataset/v1", datasetId: name, mode, ownerKind: "dena",
      ownerRef: "dena:test", rightsReviewRef: "fixture:rights", rightsApprovedBy: "fixture:reviewer",
      rightsApprovedAt: "2026-01-01T00:00:00Z", dataFile: "records.jsonl",
      sha256: sha(data), recordCount: records.length,
    };
    const bytes = JSON.stringify(manifest);
    const path = join(directory, "manifest.json");
    await writeFile(path, bytes);
    return { path, binding: { datasetId: name, manifestSha256: sha(bytes), dataSha256: sha(data) } };
  }
  const training = await dataset("training-v1", "dena_initial_training", options.training ?? [
    row("train-001", "train", "dena:math:1", "چگونه جمع کنیم؟"),
    row("valid-001", "validation", "dena:math:2", "چگونه تفریق کنیم؟"),
  ]);
  const evaluation = await dataset("evaluation-v1", "evaluation", options.evaluation ?? [
    row("eval-001", "evaluation", "dena:eval:1", "چگونه ضرب کنیم؟"),
  ]);
  const approval = {
    schemaVersion: "dena-ai-training-admission/v1", approvalRef: "fixture:approval",
    approvedBy: "fixture:reviewer", approvedAt: "2026-01-01T00:00:00Z",
    modelRef: "Qwen/Qwen3-4B-Instruct-2507",
    modelRevision: "cdbee75f17c01a7cc42f958dc650907174af0554",
    training: training.binding, evaluation: evaluation.binding,
    ...options.approval,
  };
  const approvalPath = join(root, "approval.json");
  const raw = JSON.stringify(approval);
  await writeFile(approvalPath, raw);
  return { trainingManifest: training.path, evaluationManifest: evaluation.path,
    approvalPath, approvalSha256: sha(raw), output: join(root, "snapshot") };
}

test("snapshot exact approved bytes, independent splits, never launch training or overwrite", async t => {
  const args = await fixture(t);
  const report = await admitTrainingInputs(args);
  assert.deepEqual(report.splits, { train: 1, validation: 1, evaluation: 1 });
  assert.equal(report.status, "INPUT_CHECKS_PASSED");
  assert.equal(report.trainingStarted, false);
  assert.equal(report.productionActivated, false);
  assert.equal(sha(await readFile(join(args.output, "training", "manifest.json"))), report.training.manifestSha256);
  assert.equal(sha(await readFile(join(args.output, "evaluation", "records.jsonl"))), report.evaluation.dataSha256);
  await assert.rejects(() => admitTrainingInputs(args));
  assert.deepEqual(JSON.parse(await readFile(join(args.output, "admission.json"), "utf8")), report);
});

test("reject missing/mismatched approval, changed dataset and symlink without successful report", async t => {
  const args = await fixture(t);
  await assert.rejects(() => admitTrainingInputs({ ...args, approvalSha256: "" }));
  await assert.rejects(() => admitTrainingInputs({ ...args, approvalSha256: "0".repeat(64) }));
  const dataPath = join(args.trainingManifest, "..", "records.jsonl");
  await writeFile(dataPath, "changed");
  await assert.rejects(() => admitTrainingInputs(args), /data_digest_mismatch/);
  await assert.rejects(() => readFile(join(args.output, "admission.json")));
  await rm(dataPath);
  await symlink(args.evaluationManifest, dataPath);
  await assert.rejects(() => admitTrainingInputs(args), /noncanonical_path/);
});

test("reject training/evaluation source, identity and normalized prompt overlap", async t => {
  for (const evaluation of [
    [row("eval-002", "evaluation", "dena:math:1", "پرسش دیگر")],
    [row("train-001", "evaluation", "dena:eval:2", "پرسش دیگر")],
    [row("eval-003", "evaluation", "dena:eval:3", "چگونه جمع كنيم؟")],
  ]) {
    const args = await fixture(t, { evaluation });
    await assert.rejects(() => admitTrainingInputs(args), /evaluation_overlap/);
    await assert.rejects(() => readFile(join(args.output, "admission.json")));
  }
});

test("reject empty validation, duplicated normalized prompts across splits, extra student fields and wrong model revision", async t => {
  for (const training of [
    [row("train-001", "train", "dena:math:1", "پرسش یک")],
    [row("train-001", "train", "dena:math:1", "پرسش يك"),
      row("valid-001", "validation", "dena:math:2", "پرسش یک")],
    [row("train-001", "train", "dena:math:1", "پرسش یک"),
      { ...row("valid-001", "validation", "dena:math:2", "پرسش دو"), studentUserId: "private" }],
  ]) {
    const args = await fixture(t, { training });
    await assert.rejects(() => admitTrainingInputs(args));
    await assert.rejects(() => readFile(join(args.output, "admission.json")));
  }
  const args = await fixture(t, { approval: { modelRevision: "other" } });
  await assert.rejects(() => admitTrainingInputs(args), /approval_identity/);
});
