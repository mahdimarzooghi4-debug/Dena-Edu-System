import { setTimeout as delay } from "node:timers/promises";
import { getDb } from "../db";
import { createLocalInstituteVideoTranscriber } from "../server/ai-tutor/local-transcriber";
import { processNextTranscriptionJob } from "../server/ai-tutor/transcription-jobs";
import { readAsrWorkerConfig, runAsrWorkerLoop } from "../server/ai-tutor/asr-worker-runtime";

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== "--once")) throw new Error("ASR_WORKER_ARGUMENTS");
  const config = readAsrWorkerConfig(process.env);
  if (!config) {
    console.log("Dena ASR worker disabled");
    return;
  }
  const transcriber = createLocalInstituteVideoTranscriber(config.local);
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  let databaseOpened = false;
  try {
    await runAsrWorkerLoop({
      signal: controller.signal, once: args[0] === "--once",
      preflight: () => transcriber.preflight(),
      processNext: async () => {
        databaseOpened = true;
        return processNextTranscriptionJob(config.limits, transcriber);
      },
      wait: async () => {
        try {
          await delay(config.intervalMs, undefined, { signal: controller.signal });
        } catch (error) {
          if (!controller.signal.aborted) throw error;
        }
      },
      // Only a fixed status, never job ID, transcript, credentials or paths.
      report: status => console.log("Dena ASR worker: " + status),
    });
  } finally {
    process.off("SIGTERM", stop);
    process.off("SIGINT", stop);
    if (databaseOpened) await getDb().$client.end();
  }
}

void main().catch(() => {
  // Do not log errors containing DB queries, source paths or private content.
  console.error("Dena ASR worker stopped: configuration, preflight or processing error");
  process.exitCode = 1;
});
