# Local Persian ASR benchmark adapter

Baseline: main 127e43cccf7d3839a10f43491fd218483b374882, PR #106 merged after four successful exact-head CI jobs. This package implements the concrete local adapter for the previously introduced InstituteVideoTranscriber interface. It does not activate a production worker, publish transcripts or train Qwen.

## Technical baseline

- ASR candidate: Systran/faster-whisper-large-v3, revision edaa852ec7e145841d8ffdb056a99866b5f0a478, CTranslate2 format; MIT model card. Upstream: https://huggingface.co/Systran/faster-whisper-large-v3/commit/edaa852ec7e145841d8ffdb056a99866b5f0a478
- Runtime: faster-whisper 1.2.1 (https://pypi.org/project/faster-whisper/1.2.1/), installed in a separate worker Python environment. The direct dependency is pinned; target transitive dependency lock and verified offline wheelhouse remain required. No runtime installer or model download in the web app.
- Whisper handles speech in Persian (fa), separate from the Qwen text teacher. Accuracy on real school lessons, background noise, formulas and pronunciation is unmeasured; selection is a development benchmark baseline, not final quality approval.
- The adapter only accepts the DB-derived course/asset object key; the actual deployment must provide a private, read-only canonical local media mount. No public media URL, external ASR API, or student prompt is passed. The Python process gets a limited environment; use a least-privilege worker with network egress blocked and explicit CPU/RAM/GPU/process quotas. The environment flags do not replace network isolation.

## Processing contract

Use createLocalInstituteVideoTranscriber with trusted configuration, then pass that adapter to prepareInstituteVideoTranscriptDraft. Supply absolute Python/script/model/media paths, an independently verified manifest digest, device, compute type, maximum input bytes, maximum decoded duration and process timeout. No default production hardware or hyperparameters. No automatic registration, route or scheduler.

Provision exactly config.json, model.bin, preprocessor_config.json, tokenizer.json and vocabulary.json from the pinned checkpoint as a read-only model directory. Supply dena-asr-manifest.json with schemaVersion dena-asr-model/v1, modelRef, revision, and files mapping each filename to its real SHA-256. Pin the manifest digest through trusted worker configuration. The code checks all five files and rejects unexpected entries, symlinks and mismatch before model load. This proves equality to the supplied manifest, not upstream authenticity; establish source provenance separately. Read-only immutable mounts and media-byte attestation from trusted ingest remain deployment requirements.

The runner decodes MP4 audio to bounded 16 kHz mono samples, then invokes the local WhisperModel using Persian transcription and VAD. Output over the existing 20,000 UTF-16-unit limit fails closed, not partial publication. Long lessons will need reviewed segmented ingestion and timestamp provenance; no truncation. No prompt, transcript or error detail is logged by the adapter. Output is returned on a private process pipe and only becomes an in-memory draft after the existing exact permission recheck.

## Verification and next gate

Foundation CI adds standard-library Python manifest/scope tests and an engine invocation contract test with a fake engine, plus Vitest adapter configuration/object-key tests. No real model weights or GPU are available to these tests; actual audio decoding, resource limits and WER require an isolated integration run on authorized media. No claim of ASR quality, persistent job lifecycle, automatic processing, cancellation on revoke, reviewed publication, live inference or production readiness. Next: durable job state/idempotency and atomic reviewed publish pinned to exact permission, then qualified worker integration and authorized Persian benchmark. Qwen baseline and training controls remain unchanged.
