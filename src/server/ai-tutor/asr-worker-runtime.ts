import type { LocalAsrConfig } from "./local-transcriber";

type Env = Readonly<Record<string, string | undefined>>;
export type AsrWorkerConfig = Readonly<{
  local: LocalAsrConfig;
  limits: { leaseMs: number; maxAttempts: number };
  intervalMs: number;
}>;
const maxTimer = 2147483647;

function required(env: Env, key: string) {
  const value = env[key];
  if (!value || value.trim() !== value) throw new Error("ASR_WORKER_CONFIG_INVALID:" + key);
  return value;
}
function positive(env: Env, key: string, maximum = Number.MAX_SAFE_INTEGER) {
  const value = required(env, key);
  const number = Number(value);
  if (!/^[1-9][0-9]*$/.test(value) || !Number.isSafeInteger(number) || number > maximum) {
    throw new Error("ASR_WORKER_CONFIG_INVALID:" + key);
  }
  return number;
}

/** Disabled unless explicitly enabled. No implicit model, lease, retry,
 * polling, capacity or hardware settings.
 */
export function readAsrWorkerConfig(env: Env): AsrWorkerConfig | null {
  if (env.DENA_ASR_WORKER_ENABLED === undefined || env.DENA_ASR_WORKER_ENABLED === "0") return null;
  if (env.DENA_ASR_WORKER_ENABLED !== "1") throw new Error("ASR_WORKER_CONFIG_INVALID:DENA_ASR_WORKER_ENABLED");
  required(env, "DATABASE_URL");
  const device = required(env, "DENA_ASR_DEVICE");
  if (device !== "cpu" && device !== "cuda") throw new Error("ASR_WORKER_CONFIG_INVALID:DENA_ASR_DEVICE");
  const timeoutMs = positive(env, "DENA_ASR_TIMEOUT_MS", maxTimer);
  const leaseMs = positive(env, "DENA_ASR_LEASE_MS", maxTimer);
  const margin = positive(env, "DENA_ASR_COMPLETION_MARGIN_MS", maxTimer);
  if (leaseMs < timeoutMs + margin) throw new Error("ASR_WORKER_LEASE_TOO_SHORT");
  return {
    local: {
      pythonPath: required(env, "DENA_ASR_PYTHON_PATH"),
      runnerPath: required(env, "DENA_ASR_RUNNER_PATH"),
      modelDir: required(env, "DENA_ASR_MODEL_DIR"),
      mediaRoot: required(env, "DENA_ASR_MEDIA_ROOT"),
      manifestSha256: required(env, "DENA_ASR_MANIFEST_SHA256"),
      device, computeType: required(env, "DENA_ASR_COMPUTE_TYPE"),
      maxMediaBytes: positive(env, "DENA_ASR_MAX_MEDIA_BYTES"),
      maxDurationSeconds: positive(env, "DENA_ASR_MAX_DURATION_SECONDS"),
      timeoutMs,
    },
    limits: { leaseMs, maxAttempts: positive(env, "DENA_ASR_MAX_ATTEMPTS", 10000) },
    intervalMs: positive(env, "DENA_ASR_POLL_INTERVAL_MS", maxTimer),
  };
}

export type WorkerResult = Readonly<{ status: "empty" | "failed" | "draft_ready" | "cancelled" | "stale" }>;
/** A single sequential loop; parallelism is explicit by running independent
 * replicas. Do not retry failed jobs automatically. Wait even after success
 * to avoid uncontrolled queue draining. Errors stop the process.
 */
export async function runAsrWorkerLoop(options: {
  signal: AbortSignal;
  once: boolean;
  preflight: () => Promise<void>;
  processNext: () => Promise<WorkerResult>;
  wait: () => Promise<void>;
  report: (status: WorkerResult["status"]) => void;
}) {
  if (options.signal.aborted) return;
  await options.preflight();
  while (!options.signal.aborted) {
    const result = await options.processNext();
    options.report(result.status);
    if (options.once || options.signal.aborted) return;
    await options.wait();
  }
}
