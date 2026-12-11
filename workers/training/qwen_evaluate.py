#!/usr/bin/env python3
"""Offline paired Qwen evaluation. Produces review evidence, never a pass or activation."""
import argparse
import importlib.metadata
import json
import math
import os
from pathlib import Path
import shutil
import sys
import time
import unicodedata

from qwen_lora import (MODEL_REF, MODEL_REVISION, PACKAGES, RECORD_KEYS, canonical_dir,
    require, exact, is_digest, is_ref, sha, pinned_json, hash_file, read_bytes,
    verify_checkpoint, read_snapshot)

FILES = {"adapter_config.json", "adapter_model.safetensors"}
RECEIPT_KEYS = {"schemaVersion", "status", "modelRef", "modelRevision",
    "checkpointSha256", "admissionSha256", "approvalSha256", "configSha256",
    "training", "evaluation", "independentEvaluationPassed", "productionActivated",
    "optimizerSteps", "validationLoss", "validationTargetTokens", "trainableParameters", "files"}


def normalized(text):
    return " ".join(unicodedata.normalize("NFKC", text).translate(
        str.maketrans({"ي": "ی", "ى": "ی", "ك": "ک"})).lower().split())


def verify_candidate(directory, expected, report, checkpoint_digest, admission_digest, approval_digest):
    root = canonical_dir(directory)
    receipt = pinned_json(root / "candidate.json", expected)
    require(exact(receipt, RECEIPT_KEYS) and
            receipt["schemaVersion"] == "dena-qwen-training-candidate/v1" and
            receipt["status"] == "TRAINED_CANDIDATE" and receipt["modelRef"] == MODEL_REF and
            receipt["modelRevision"] == MODEL_REVISION and
            receipt["checkpointSha256"] == checkpoint_digest and
            receipt["admissionSha256"] == admission_digest and receipt["approvalSha256"] == approval_digest and
            receipt["training"] == report["training"] and receipt["evaluation"] == report["evaluation"] and
            is_digest(receipt["configSha256"]) and receipt["independentEvaluationPassed"] is False and
            receipt["productionActivated"] is False, "candidate_identity")
    require(exact(receipt["files"], FILES) and
            {p.name for p in root.iterdir()} == FILES | {"candidate.json"}, "candidate_file_set")
    for name, digest in receipt["files"].items():
        require(is_digest(digest) and hash_file(root / name) == digest, "candidate_file_digest")
    config = json.loads(read_bytes(root / "adapter_config.json", 1024 * 1024))
    require(isinstance(config, dict) and config.get("peft_type") == "LORA" and
            config.get("task_type") == "CAUSAL_LM" and config.get("base_model_name_or_path") == MODEL_REF and
            config.get("revision") == MODEL_REVISION, "adapter_identity")
    require(not config.get("auto_mapping") and not config.get("modules_to_save"),
            "adapter_unsupported_mapping")
    return root


def evaluation_rows(snapshot, report, training, validation):
    folder = canonical_dir(Path(snapshot) / "evaluation")
    binding = report["evaluation"]
    manifest = pinned_json(folder / "manifest.json", binding["manifestSha256"])
    filename = manifest["dataFile"]
    require(isinstance(filename, str) and filename and not filename.startswith("/") and
            "\\" not in filename and all(p not in ("", ".", "..") for p in filename.split("/")),
            "evaluation_path")
    raw = read_bytes(folder / filename, 256 * 1024 * 1024)
    require(sha(raw) == binding["dataSha256"], "evaluation_digest")
    previous = training + validation
    ids = {row["recordId"] for row in previous}
    prompts = {normalized(row["input"]) for row in previous}
    sources = {row["sourceRef"] for row in previous}
    seen = set()
    rows = []
    for line in raw.decode("utf-8").splitlines():
        row = json.loads(line)
        require(exact(row, RECORD_KEYS) and row["split"] == "evaluation" and
                is_ref(row["recordId"]) and row["recordId"] not in ids and row["recordId"] not in seen and
                all(isinstance(row[k], str) and row[k].strip() and len(row[k]) <= 20000
                    for k in ("input", "target")) and
                isinstance(row["sourceRef"], str) and row["sourceRef"] not in sources and
                normalized(row["input"]) not in prompts, "evaluation_overlap_or_record")
        seen.add(row["recordId"])
        rows.append(row)
    require(len(rows) == binding["recordCount"] == report["splits"]["evaluation"] and rows,
            "evaluation_count")
    return rows


def validate_config(config):
    require(exact(config, {"schemaVersion", "packages", "device", "dtype", "maxInputTokens",
                           "maxNewTokens"}) and config["schemaVersion"] == "dena-qwen-evaluation-config/v1",
            "evaluation_config")
    require(exact(config["packages"], PACKAGES) and
            all(isinstance(v, str) and v and len(v) <= 100 for v in config["packages"].values()),
            "dependency_versions")
    require(config["device"] in ("cpu", "cuda:0") and config["dtype"] in ("float32", "bfloat16"),
            "evaluation_device_dtype")
    for key in ("maxInputTokens", "maxNewTokens"):
        require(type(config[key]) is int and config[key] > 0, "evaluation_token_limit")
    return config


def encode_prompt(tokenizer, row, limit):
    require(not any(token and token in row["input"] for token in tokenizer.all_special_tokens),
            "chat_control_token")
    ids = tokenizer.encode(tokenizer.apply_chat_template(
        [{"role": "user", "content": row["input"]}], tokenize=False,
        add_generation_prompt=True), add_special_tokens=False)
    require(0 < len(ids) <= limit, "evaluation_input_length")
    return ids


def generate_pair(checkpoint, candidate, config, rows):
    os.environ.update({"HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1",
                       "HF_HUB_DISABLE_TELEMETRY": "1", "WANDB_DISABLED": "true"})
    for package, version in config["packages"].items():
        require(importlib.metadata.version(package) == version, "dependency_version")
    import torch
    from transformers import AutoTokenizer, AutoModelForCausalLM, GenerationConfig
    from peft import PeftModel
    device = torch.device(config["device"])
    if device.type == "cuda":
        require(torch.cuda.is_available(), "cuda_unavailable")
        if config["dtype"] == "bfloat16":
            require(torch.cuda.is_bf16_supported(), "dtype_unavailable")
    tokenizer = AutoTokenizer.from_pretrained(str(checkpoint), local_files_only=True,
                                               trust_remote_code=False)
    base = AutoModelForCausalLM.from_pretrained(str(checkpoint), local_files_only=True,
        trust_remote_code=False, use_safetensors=True, torch_dtype=getattr(torch, config["dtype"])).to(device)
    require(base.config.model_type == "qwen3" and
            config["maxInputTokens"] + config["maxNewTokens"] <= base.config.max_position_embeddings,
            "evaluation_context_limit")
    require(type(tokenizer.pad_token_id) is int and tokenizer.eos_token_id is not None, "tokenizer_identity")
    prompts = [encode_prompt(tokenizer, row, config["maxInputTokens"]) for row in rows]
    model = PeftModel.from_pretrained(base, str(candidate), is_trainable=False, local_files_only=True)
    model.eval()
    require(not any(p.requires_grad for p in model.parameters()), "evaluation_trainable")
    generation = GenerationConfig(do_sample=False, num_beams=1,
        max_new_tokens=config["maxNewTokens"], pad_token_id=tokenizer.pad_token_id,
        eos_token_id=tokenizer.eos_token_id, use_cache=True)

    def answer(ids):
        inputs = torch.tensor([ids], dtype=torch.long, device=device)
        if device.type == "cuda":
            torch.cuda.synchronize(device)
        start = time.perf_counter()
        with torch.inference_mode():
            result = model.generate(input_ids=inputs, attention_mask=torch.ones_like(inputs),
                                    generation_config=generation)
        if device.type == "cuda":
            torch.cuda.synchronize(device)
        duration = time.perf_counter() - start
        suffix = result[0, len(ids):].tolist()
        text = tokenizer.decode(suffix, skip_special_tokens=True)
        require(isinstance(text, str) and len(text) <= 200000 and
                0 < len(suffix) <= config["maxNewTokens"], "evaluation_output")
        return {"text": text, "outputTokens": len(suffix), "seconds": duration,
                "tokenLimitReached": len(suffix) == config["maxNewTokens"] and
                    suffix[-1] != tokenizer.eos_token_id}

    for row, ids in zip(rows, prompts):
        # Both outputs use the same local base, prompt and greedy decoding.
        # Evaluation never uses the reference answer as generation input.
        with model.disable_adapter():
            baseline = answer(ids)
        candidate_result = answer(ids)
        yield {"recordId": row["recordId"], "reference": row["target"], "input": row["input"],
               "baseline": baseline, "candidate": candidate_result,
               "baselineExactMatch": normalized(baseline["text"]) == normalized(row["target"]),
               "candidateExactMatch": normalized(candidate_result["text"]) == normalized(row["target"])}


def run(args):
    config = validate_config(pinned_json(Path(args.config), args.config_sha256))
    report, training, validation = read_snapshot(args.snapshot, args.admission_sha256, args.approval_sha256)
    checkpoint = verify_checkpoint(args.checkpoint, args.checkpoint_sha256)
    candidate = verify_candidate(args.candidate, args.candidate_sha256, report,
        args.checkpoint_sha256, args.admission_sha256, args.approval_sha256)
    rows = evaluation_rows(args.snapshot, report, training, validation)
    output = Path(args.output)
    parent = canonical_dir(output.parent)
    require(output.is_absolute() and parent / output.name == output and
            not any(output.is_relative_to(root) for root in
                    (Path(__file__).resolve().parents[2], checkpoint, candidate, canonical_dir(args.snapshot))),
            "evaluation_output_path")
    output.mkdir(mode=0o700)
    try:
        cases = output / "cases.jsonl"
        count = 0
        matches = {"baseline": 0, "candidate": 0}
        seconds = {"baseline": 0.0, "candidate": 0.0}
        limits = {"baseline": 0, "candidate": 0}
        with cases.open("x", encoding="utf-8") as stream:
            for case in generate_pair(checkpoint, candidate, config, rows):
                require(count < len(rows) and case["recordId"] == rows[count]["recordId"], "case_identity")
                count += 1
                for name in matches:
                    matches[name] += int(case[name + "ExactMatch"])
                    duration = case[name]["seconds"]
                    require(type(duration) in (float, int) and math.isfinite(duration) and duration >= 0,
                            "evaluation_duration")
                    seconds[name] += duration
                    limits[name] += int(case[name]["tokenLimitReached"])
                stream.write(json.dumps(case, ensure_ascii=False, allow_nan=False) + "\n")
        require(count == len(rows) and count > 0, "evaluation_incomplete")
        result = {"schemaVersion": "dena-qwen-evaluation-evidence/v1",
                  "status": "HUMAN_REVIEW_REQUIRED", "modelRef": MODEL_REF, "modelRevision": MODEL_REVISION,
                  "checkpointSha256": args.checkpoint_sha256, "candidateSha256": args.candidate_sha256,
                  "admissionSha256": args.admission_sha256, "approvalSha256": args.approval_sha256,
                  "configSha256": args.config_sha256, "evaluation": report["evaluation"],
                  "recordCount": count, "casesSha256": hash_file(cases),
                  "diagnostics": {name: {"normalizedExactMatches": matches[name],
                    "meanGenerationSeconds": seconds[name] / count, "tokenLimitReached": limits[name]}
                    for name in matches}, "independentEvaluationPassed": False, "productionActivated": False}
        with (output / "evaluation.json").open("x", encoding="utf-8") as stream:
            json.dump(result, stream, sort_keys=True, allow_nan=False)
            stream.write("\n")
        return result
    except BaseException:
        shutil.rmtree(output)
        raise


def main():
    parser = argparse.ArgumentParser()
    for field in ("snapshot", "admission-sha256", "approval-sha256", "checkpoint",
                  "checkpoint-sha256", "candidate", "candidate-sha256", "config",
                  "config-sha256", "output"):
        parser.add_argument("--" + field, required=True)
    args = parser.parse_args()
    os.umask(0o077)
    try:
        result = run(args)
        print(json.dumps({"status": result["status"], "recordCount": result["recordCount"],
                          "productionActivated": False}))
        return 0
    except Exception:
        print("Dena Qwen evaluation blocked or failed; no model activated.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
