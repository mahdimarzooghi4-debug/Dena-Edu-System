# Dena AI baseline model selection — 2026-12-11

## Decision

The owner delegated selection between the previously discussed models on 2026-12-11. Select the Qwen3 4B family, specifically **Qwen/Qwen3-4B-Instruct-2507**, as the initial development and benchmark baseline. This supersedes any undecided model references in the candidate-assembly document. This is a new explicit selection under delegated authority, not a reconstruction of an unverified earlier selection and not production activation.

- Upstream repository: https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507
- Exact selected revision: `cdbee75f17c01a7cc42f958dc650907174af0554` (https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507/commit/cdbee75f17c01a7cc42f958dc650907174af0554)
- Weight format: safetensors, as listed upstream; local artifact hashes must be verified before use. No download performed in this package.
- License: Apache-2.0; retain license/notice obligations.
- Text instruction-tuned 4B model, non-thinking generation. Its nominal context capacity is not Dena's approved operating context limit.
- Comparator: google/gemma-3-4b-it (https://huggingface.co/google/gemma-3-4b-it), not an additional active model.

## Rationale and limitations

Publisher evidence for the 2507 variant reports improvements over original Qwen3-4B non-thinking in general knowledge, math/science, multilingual and instruction tasks. This is not a direct independent Persian educational head-to-head result. The public Mizan leaderboard (https://huggingface.co/spaces/MCINext/mizan-llm-leaderboard/blob/main/leaderboard/boards_data/all.jsonl) reports the older Qwen3-4B non-thinking average 0.4791 and Gemma 3 4B IT average 0.4996; these scores do not evaluate the selected 2507 checkpoint on Dena. Choose Qwen for the text-focused baseline, reasoning capability and permissive license; retain Gemma as comparator. No claim of universally superior Persian quality or measured performance on Dena.

## Integration boundary

- Model weights, training and inference must operate in Dena-controlled infrastructure; no external inference API or automatic remote fallback.
- Initial shared training uses only Dena-owned/authorized and educationally reviewed versioned data. Existing candidate build remains DRAFT; no training approval.
- Institute videos: permission-checked processing, transcription, scoped retrieval and context for students with current entitlement; revocation must remove access. Existing institute permission does not authorize shared model training. Do not mix student private data into training.
- Qwen3-4B-Instruct-2507 is text-only; video/audio processing and any image/diagram interpretation are separate adapter capabilities. No claim of native video understanding.
- Proposed training method is supervised fine-tuning with parameter-efficient adapters (LoRA), subject to target environment validation. Do not invent ranks, optimizer, batch size, precision, context limit, GPU, ASR model or performance thresholds.
- Administrator-managed model versions and explicit human approval before activation; no automatic production promotion. Support compatible version registration and model evaluation without code changes; new architecture requires a compatible runtime/adapter.
- Before activation: independent reviewed Persian school-subject evaluation, source-grounding and hallucination tests, age-appropriate pedagogy, entitlement/revocation/privacy and active-exam safeguards, comparison on identical versioned data, actual hardware latency/throughput and capacity measurements. Human acceptance is separate from code CI.

This document selects a baseline only. No weights fetched, trainer/executor implemented, training run started, model registry created or production model activated by this change.
