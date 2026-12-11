import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { isAbsolute, join, parse } from "node:path";
import { tmpdir } from "node:os";
import { promisify } from "node:util";
import type { InstituteVideoTranscriber } from "./transcription-draft";

const execute = promisify(execFile);
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
type LocalAsrConfig = Readonly<{
  pythonPath: string;
  runnerPath: string;
  mediaRoot: string;
  modelDir: string;
  manifestSha256: string;
  device: "cpu" | "cuda";
  computeType: string;
  maxMediaBytes: number;
  maxDurationSeconds: number;
  timeoutMs: number;
}>;

/** Trusted worker configuration only. Not a public route, auto scheduler,
 * or production activation. Use with prepareInstituteVideoTranscriptDraft,
 * which checks the current permission before and after the long call.
 */
export function createLocalInstituteVideoTranscriber(config: LocalAsrConfig): InstituteVideoTranscriber {
  const settings = { ...config };
  for (const path of [settings.pythonPath, settings.runnerPath, settings.mediaRoot, settings.modelDir]) {
    if (!isAbsolute(path) || path === parse(path).root || path.includes("\0")) {
      throw new Error("ASR_CONFIGURATION_INVALID");
    }
  }
  if (!/^[0-9a-f]{64}$/.test(settings.manifestSha256) ||
      !["cpu", "cuda"].includes(settings.device) ||
      !/^[a-z0-9_]{1,32}$/.test(settings.computeType) ||
      [settings.maxMediaBytes, settings.maxDurationSeconds, settings.timeoutMs]
        .some(value => !Number.isSafeInteger(value) || value <= 0) ||
      settings.timeoutMs > 2_147_483_647) {
    throw new Error("ASR_CONFIGURATION_INVALID");
  }

  return {
    async transcribe(source) {
      if (!uuid.test(source.courseId) || !uuid.test(source.assetId) ||
          source.objectKey !== source.courseId + "/" + source.assetId + ".mp4") {
        throw new Error("ASR_SOURCE_INVALID");
      }
      const work = await mkdtemp(join(tmpdir(), "dena-asr-"));
      try {
        const { stdout } = await execute(settings.pythonPath, [
          "-I", settings.runnerPath,
          "--model-dir", settings.modelDir,
          "--manifest-sha256", settings.manifestSha256,
          "--media-root", settings.mediaRoot,
          "--course-id", source.courseId,
          "--asset-id", source.assetId,
          "--device", settings.device,
          "--compute-type", settings.computeType,
          "--max-media-bytes", String(settings.maxMediaBytes),
          "--max-duration-seconds", String(settings.maxDurationSeconds),
        ], {
          cwd: work, timeout: settings.timeoutMs, killSignal: "SIGKILL",
          maxBuffer: 256 * 1024, encoding: "utf8", windowsHide: true,
          // Do not pass DB, storage, session, or other application secrets.
          env: { NODE_ENV: process.env.NODE_ENV ?? "production",
            HOME: work, TMPDIR: work, PATH: "/usr/bin:/bin",
            HF_HUB_OFFLINE: "1", TRANSFORMERS_OFFLINE: "1", HF_HUB_DISABLE_TELEMETRY: "1" },
        });
        const result: unknown = JSON.parse(stdout);
        if (!result || typeof result !== "object" || Object.keys(result).length !== 1 ||
            !("transcript" in result) || typeof result.transcript !== "string" ||
            !result.transcript.trim() || result.transcript.length > 20000) {
          throw new Error("ASR_OUTPUT_INVALID");
        }
        return result.transcript;
      } catch {
        // execFile errors can contain private stdout/stderr. Never propagate them.
        throw new Error("ASR_PROCESSOR_FAILED");
      } finally {
        await rm(work, { recursive: true, force: true });
      }
    },
  };
}
