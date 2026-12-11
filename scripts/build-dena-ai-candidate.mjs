#!/usr/bin/env node
/** Assemble the two repository-owned candidate batches, not a training approval. */
import { createHash } from "node:crypto";
import { mkdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { validateInitialCandidateRecords } from "./validate-dena-ai-dataset.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SOURCES = [
  "data/ai/candidate/initial-v1/records.jsonl",
  "data/ai/candidate/textbooks-v1/records.jsonl",
];
const sha = (data) => createHash("sha256").update(data).digest("hex");
const MAX_BATCH_BYTES = 16 * 1024 * 1024;

function sourceGroup(ref) {
  const book = /^chap\.sch\.ir\/books\/([^/]+)\//.exec(ref);
  return book ? "chap.sch.ir/books/" + book[1] : ref;
}

export function assembleCandidateBatches(batches) {
  const records = [];
  const sources = [];
  for (const batch of batches) {
    const content = batch.content;
    if (typeof content !== "string" || Buffer.byteLength(content) > MAX_BATCH_BYTES) {
      throw new Error("candidate:batch_size_invalid");
    }
    const lines = content.replace(/\r?\n$/, "").split(/\r?\n/);
    let parsed;
    try { parsed = lines.map((line) => JSON.parse(line)); }
    catch { throw new Error("candidate:invalid_jsonl"); }
    sources.push({ path: batch.path, sha256: sha(content), recordCount: parsed.length });
    records.push(...parsed);
  }
  const validation = validateInitialCandidateRecords(records);
  if (!validation.ok) throw new Error(validation.errors.join(","));
  records.sort((a, b) => a.recordId < b.recordId ? -1 : a.recordId > b.recordId ? 1 : 0);
  sources.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  const jsonl = records.map((record) => JSON.stringify(record)).join("\n") + "\n";
  const groups = new Map();
  for (const row of records) {
    const key = sourceGroup(row.sourceRef);
    if (!groups.has(key)) groups.set(key, new Set());
    groups.get(key).add(row.split);
  }
  const report = {
    schemaVersion: "dena-ai-candidate-build/v1",
    status: "DRAFT",
    purpose: "dena_initial_training",
    dataFile: "records.jsonl",
    sha256: sha(jsonl),
    recordCount: records.length,
    splits: { train: records.filter(r => r.split === "train").length,
      validation: records.filter(r => r.split === "validation").length },
    sourceGroupsAcrossSplits: [...groups.entries()].filter(([, splits]) => splits.size > 1)
      .map(([group]) => group).sort(),
    sources,
    independentEvaluation: false,
    trainingAuthorized: false,
  };
  return { jsonl, report };
}

export async function buildInitialCandidate(output) {
  const root = await realpath(ROOT);
  const parent = await realpath(dirname(resolve(output)));
  const destination = resolve(parent, resolve(output).split(sep).at(-1));
  const rel = relative(root, destination);
  if (!rel || (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep))) {
    throw new Error("candidate:output_must_be_outside_repository");
  }
  const batches = [];
  for (const path of SOURCES) {
    const full = resolve(root, path);
    if ((await stat(full)).size > MAX_BATCH_BYTES) throw new Error("candidate:batch_size_invalid");
    batches.push({ path, content: await readFile(full, "utf8") });
  }
  const { jsonl, report } = assembleCandidateBatches(batches);
  // A fresh private directory; never replace an existing dataset version.
  await mkdir(destination, { mode: 0o700 });
  await writeFile(resolve(destination, "records.jsonl"), jsonl, { mode: 0o600, flag: "wx" });
  await writeFile(resolve(destination, "candidate-report.json"), JSON.stringify(report, null, 2) + "\n", { mode: 0o600, flag: "wx" });
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 4 || process.argv[2] !== "--output" || !process.argv[3]) {
    console.error("Usage: node scripts/build-dena-ai-candidate.mjs --output <new-private-directory>");
    process.exitCode = 2;
  } else {
    try {
      const report = await buildInitialCandidate(process.argv[3]);
      console.log(JSON.stringify({ status: report.status, recordCount: report.recordCount,
        sha256: report.sha256, trainingAuthorized: false }));
    } catch {
      console.error("Dena candidate build blocked; no training approval issued.");
      process.exitCode = 1;
    }
  }
}
