#!/usr/bin/env node
/** Offline admission of immutable training inputs, not model training or promotion. */
import { createHash } from "node:crypto";
import { mkdir, readFile, realpath, lstat, writeFile, rm } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { validateDataset } from "./validate-dena-ai-dataset.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const MODEL_REF = "Qwen/Qwen3-4B-Instruct-2507";
const MODEL_REVISION = "cdbee75f17c01a7cc42f958dc650907174af0554";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const digest = value => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
const ref = value => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}$/.test(value);
const exact = (object, keys) => object && typeof object === "object" && !Array.isArray(object)
  && Object.keys(object).length === keys.length && keys.every(key => Object.hasOwn(object, key));
function requireThat(condition, code) {
  if (!condition) throw new Error(code);
}
function within(parent, child) {
  const rel = relative(parent, child);
  return !!rel && !isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep);
}
async function readCanonical(path, maxBytes) {
  requireThat(isAbsolute(path) && resolve(path) === path, "admission:absolute_canonical_path_required");
  requireThat(await realpath(path) === path, "admission:noncanonical_path");
  const info = await lstat(path);
  requireThat(info.isFile() && info.size > 0 && info.size <= maxBytes, "admission:file_size_or_type");
  // Read once. Validate exactly the bytes copied into the private snapshot.
  // Source files must be mounted read-only by the operator.
  const bytes = await readFile(path);
  requireThat(bytes.length > 0 && bytes.length <= maxBytes, "admission:file_size_or_type");
  return bytes;
}
function json(bytes) {
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}
function validateApproval(approval) {
  requireThat(exact(approval, ["schemaVersion", "approvalRef", "approvedBy", "approvedAt",
    "modelRef", "modelRevision", "training", "evaluation"]), "admission:approval_shape");
  requireThat(approval.schemaVersion === "dena-ai-training-admission/v1" &&
    approval.modelRef === MODEL_REF && approval.modelRevision === MODEL_REVISION &&
    ref(approval.approvalRef) && ref(approval.approvedBy) &&
    typeof approval.approvedAt === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(approval.approvedAt) &&
    Number.isFinite(Date.parse(approval.approvedAt)) && Date.parse(approval.approvedAt) <= Date.now(),
  "admission:approval_identity");
  for (const binding of [approval.training, approval.evaluation]) {
    requireThat(exact(binding, ["datasetId", "manifestSha256", "dataSha256"]) &&
      ref(binding.datasetId) && digest(binding.manifestSha256) && digest(binding.dataSha256),
    "admission:approval_binding");
  }
  requireThat(approval.training.datasetId !== approval.evaluation.datasetId &&
    approval.training.manifestSha256 !== approval.evaluation.manifestSha256 &&
    approval.training.dataSha256 !== approval.evaluation.dataSha256, "admission:dataset_identity_overlap");
}

async function snapshotDataset(manifestPath, binding, mode, destination) {
  const manifestBytes = await readCanonical(manifestPath, 1024 * 1024);
  requireThat(sha(manifestBytes) === binding.manifestSha256, "admission:manifest_digest_mismatch");
  const manifest = json(manifestBytes);
  requireThat(manifest?.datasetId === binding.datasetId && manifest?.mode === mode &&
    manifest.ownerKind === "dena" && manifest.sha256 === binding.dataSha256,
  "admission:dataset_binding_mismatch");
  // Accept canonical relative file names only; keep original manifest bytes.
  const filename = manifest.dataFile;
  requireThat(typeof filename === "string" && filename.length <= 500 &&
    !isAbsolute(filename) && !filename.includes("\\") &&
    filename.split("/").every(part => part && part !== "." && part !== "..") &&
    filename.split("/")[0] !== "manifest.json", "admission:data_path");
  const parent = dirname(manifestPath);
  const source = resolve(parent, filename);
  requireThat(within(parent, source), "admission:data_path");
  const data = await readCanonical(source, 256 * 1024 * 1024);
  requireThat(sha(data) === binding.dataSha256, "admission:data_digest_mismatch");
  const destData = resolve(destination, filename);
  requireThat(within(destination, destData), "admission:data_path");
  await mkdir(destination, { mode: 0o700 });
  await mkdir(dirname(destData), { recursive: true, mode: 0o700 });
  await writeFile(destData, data, { mode: 0o600, flag: "wx" });
  const copiedManifest = resolve(destination, "manifest.json");
  await writeFile(copiedManifest, manifestBytes, { mode: 0o600, flag: "wx" });
  const validated = await validateDataset(copiedManifest);
  requireThat(validated.ok && validated.sha256 === binding.dataSha256 &&
    validated.recordCount === manifest.recordCount, "admission:dataset_validation_failed");
  const text = new TextDecoder("utf-8", { fatal: true }).decode(data);
  const rows = text.replace(/\r?\n$/, "").split(/\r?\n/).map(line => JSON.parse(line));
  return { rows, count: validated.recordCount };
}

const promptSignature = text => sha(text.normalize("NFKC").replace(/[يى]/g, "ی")
  .replace(/ك/g, "ک").replace(/\s+/gu, " ").trim().toLowerCase());
function checkSeparation(training, evaluation) {
  const train = training.filter(row => row.split === "train");
  const validation = training.filter(row => row.split === "validation");
  requireThat(train.length && validation.length && evaluation.length, "admission:empty_split");
  const prompts = new Set(train.map(row => promptSignature(row.input)));
  requireThat(validation.every(row => !prompts.has(promptSignature(row.input))),
    "admission:train_validation_prompt_overlap");
  for (const row of validation) prompts.add(promptSignature(row.input));
  const ids = new Set(training.map(row => row.recordId));
  const sources = new Set(training.map(row => row.sourceRef));
  requireThat(evaluation.every(row => !ids.has(row.recordId) &&
    !sources.has(row.sourceRef) && !prompts.has(promptSignature(row.input))),
  "admission:evaluation_overlap");
  return { train: train.length, validation: validation.length, evaluation: evaluation.length };
}

/** Approval digest is supplied separately by the trusted operator. This
 * checks binding, not human identity/rights or pedagogical quality. Never
 * derive the approval from the candidate builder or launch a training run.
 */
export async function admitTrainingInputs({ trainingManifest, evaluationManifest,
  approvalPath, approvalSha256, output }) {
  requireThat(digest(approvalSha256), "admission:approval_digest_required");
  const approvalBytes = await readCanonical(approvalPath, 1024 * 1024);
  requireThat(sha(approvalBytes) === approvalSha256, "admission:approval_digest_mismatch");
  const approval = json(approvalBytes);
  validateApproval(approval);
  const root = await realpath(ROOT);
  const destination = resolve(output);
  requireThat(isAbsolute(output) && output === destination && destination !== dirname(destination),
    "admission:output_path");
  requireThat(await realpath(dirname(destination)) === dirname(destination) &&
    destination !== root && !within(root, destination), "admission:private_output_required");
  // Exclusive creation; never overwrite another run or remove its directory.
  await mkdir(destination, { mode: 0o700 });
  try {
    const training = await snapshotDataset(trainingManifest, approval.training,
      "dena_initial_training", resolve(destination, "training"));
    const evaluation = await snapshotDataset(evaluationManifest, approval.evaluation,
      "evaluation", resolve(destination, "evaluation"));
    const splits = checkSeparation(training.rows, evaluation.rows);
    const report = {
      schemaVersion: "dena-ai-training-input-snapshot/v1",
      status: "INPUT_CHECKS_PASSED", modelRef: MODEL_REF, modelRevision: MODEL_REVISION,
      approvalSha256, training: { ...approval.training, recordCount: training.count },
      evaluation: { ...approval.evaluation, recordCount: evaluation.count },
      splits, trainingStarted: false, productionActivated: false,
    };
    await writeFile(resolve(destination, "approval.json"), approvalBytes, { mode: 0o600, flag: "wx" });
    // Report written last: absence is never a successful snapshot.
    await writeFile(resolve(destination, "admission.json"), JSON.stringify(report, null, 2) + "\n",
      { mode: 0o600, flag: "wx" });
    return report;
  } catch (error) {
    await rm(destination, { recursive: true, force: true });
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flags = ["--training-manifest", "--evaluation-manifest", "--approval", "--approval-sha256", "--output"];
  const values = {};
  let valid = args.length === flags.length * 2;
  for (let i = 0; i < args.length; i += 2) {
    if (!flags.includes(args[i]) || !args[i + 1] || Object.hasOwn(values, args[i])) valid = false;
    values[args[i]] = args[i + 1];
  }
  if (!valid) {
    console.error("Usage: node scripts/admit-dena-ai-training.mjs --training-manifest <absolute-path> --evaluation-manifest <absolute-path> --approval <absolute-path> --approval-sha256 <digest> --output <new-private-directory>");
    process.exitCode = 2;
  } else {
    try {
      const report = await admitTrainingInputs({
        trainingManifest: values["--training-manifest"], evaluationManifest: values["--evaluation-manifest"],
        approvalPath: values["--approval"], approvalSha256: values["--approval-sha256"], output: values["--output"],
      });
      console.log(JSON.stringify({ status: report.status, splits: report.splits, trainingStarted: false }));
    } catch {
      console.error("Dena AI training input admission blocked; no model training started.");
      process.exitCode = 1;
    }
  }
}
