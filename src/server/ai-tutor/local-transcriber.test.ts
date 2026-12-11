import { describe, expect, it } from "vitest";
import { createLocalInstituteVideoTranscriber } from "./local-transcriber";

const config = {
  pythonPath: "/opt/dena/asr/bin/python",
  runnerPath: "/opt/dena/asr/local_asr.py",
  mediaRoot: "/mnt/private-media",
  modelDir: "/mnt/asr-model",
  manifestSha256: "a".repeat(64),
  device: "cpu" as const,
  computeType: "int8",
  maxMediaBytes: 1024, maxDurationSeconds: 10, timeoutMs: 1000,
};

describe("internal local ASR adapter configuration", () => {
  it("rejects implicit paths, unpinned manifests and invalid limits", () => {
    for (const overrides of [
      { modelDir: "large-v3" }, { mediaRoot: "/" },
      { manifestSha256: "" }, { timeoutMs: 0 },
      { maxDurationSeconds: Infinity },
    ]) expect(() => createLocalInstituteVideoTranscriber({ ...config, ...overrides }))
      .toThrow("ASR_CONFIGURATION_INVALID");
  });

  it("rejects a forged private object key before invoking any executable", async () => {
    const transcriber = createLocalInstituteVideoTranscriber(config);
    await expect(transcriber.transcribe({
      courseId: "11111111-1111-1111-1111-111111111111",
      assetId: "22222222-2222-2222-2222-222222222222",
      objectKey: "../../private.mp4",
    })).rejects.toThrow("ASR_SOURCE_INVALID");
  });
});
