#!/usr/bin/env python3
"""Offline, single-device Dena Qwen LoRA trainer. Never activates a model."""
import argparse
import hashlib
import importlib.metadata
import json
import math
import os
from pathlib import Path
import random
import re
import shutil
import sys

MODEL_REF = "Qwen/Qwen3-4B-Instruct-2507"
MODEL_REVISION = "cdbee75f17c01a7cc42f958dc650907174af0554"
MODEL_FILES = {
    "LICENSE", "config.json", "generation_config.json", "merges.txt",
    "model-00001-of-00003.safetensors", "model-00002-of-00003.safetensors",
    "model-00003-of-00003.safetensors", "model.safetensors.index.json",
    "tokenizer.json", "tokenizer_config.json", "vocab.json",
}
PACKAGES = {"torch", "transformers", "peft", "safetensors", "accelerate", "tokenizers"}
HEX = re.compile(r"[0-9a-f]{64}\Z")
REF = re.compile(r"[A-Za-z0-9][A-Za-z0-9._:/-]{2,199}\Z")
RECORD_KEYS = {"recordId", "input", "target", "sourceRef", "sourceVersion", "split"}
CONFIG_KEYS = {
    "schemaVersion", "packages", "device", "dtype", "seed", "epochs",
    "batchSize", "gradientAccumulationSteps", "maxSequenceLength", "learningRate",
    "weightDecay", "adamBeta1", "adamBeta2", "adamEpsilon", "maxGradNorm",
    "loraRank", "loraAlpha", "loraDropout", "targetModules",
}


def require(condition, code):
    if not condition:
        raise ValueError(code)


def exact(value, keys):
    return isinstance(value, dict) and set(value) == keys


def is_digest(value):
    return isinstance(value, str) and HEX.fullmatch(value) is not None


def is_ref(value):
    return isinstance(value, str) and REF.fullmatch(value) is not None


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def canonical_dir(value):
    path = Path(value)
    require(path.is_absolute() and path != Path(path.anchor) and
            path.resolve(strict=True) == path and path.is_dir(), "directory_invalid")
    return path


def file_path(path):
    require(path.resolve(strict=True) == path and path.is_file(), "file_invalid")
    return path


def read_bytes(path, limit):
    path = file_path(path)
    require(0 < path.stat().st_size <= limit, "file_size")
    raw = path.read_bytes()
    require(0 < len(raw) <= limit, "file_size")
    return raw


def hash_file(path):
    digest = hashlib.sha256()
    with file_path(path).open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def pinned_json(path, expected):
    require(is_digest(expected), "digest_required")
    raw = read_bytes(path, 1024 * 1024)
    require(sha(raw) == expected, "digest_mismatch")
    return json.loads(raw)


def verify_checkpoint(directory, expected):
    root = canonical_dir(directory)
    manifest = pinned_json(root / "dena-qwen-manifest.json", expected)
    require(exact(manifest, {"schemaVersion", "modelRef", "revision", "files"}) and
            manifest["schemaVersion"] == "dena-qwen-checkpoint/v1" and
            manifest["modelRef"] == MODEL_REF and manifest["revision"] == MODEL_REVISION and
            exact(manifest["files"], MODEL_FILES), "checkpoint_identity")
    require({p.name for p in root.iterdir()} == MODEL_FILES | {"dena-qwen-manifest.json"},
            "checkpoint_file_set")
    for name, digest in manifest["files"].items():
        require(is_digest(digest) and hash_file(root / name) == digest, "checkpoint_file_digest")
    index = json.loads(read_bytes(root / "model.safetensors.index.json", 1024 * 1024))
    shards = {name for name in MODEL_FILES if name.endswith(".safetensors")}
    require(isinstance(index.get("weight_map"), dict) and
            set(index["weight_map"].values()) == shards, "checkpoint_index")
    return root


def read_snapshot(directory, report_digest, approval_digest):
    root = canonical_dir(directory)
    report = pinned_json(root / "admission.json", report_digest)
    approval = pinned_json(root / "approval.json", approval_digest)
    require(exact(report, {"schemaVersion", "status", "modelRef", "modelRevision",
                           "approvalSha256", "training", "evaluation", "splits",
                           "trainingStarted", "productionActivated"}) and
            report["schemaVersion"] == "dena-ai-training-input-snapshot/v1" and
            report["status"] == "INPUT_CHECKS_PASSED" and report["modelRef"] == MODEL_REF and
            report["modelRevision"] == MODEL_REVISION and report["approvalSha256"] == approval_digest and
            report["trainingStarted"] is False and report["productionActivated"] is False,
            "admission_identity")
    require(exact(approval, {"schemaVersion", "approvalRef", "approvedBy", "approvedAt",
                             "modelRef", "modelRevision", "training", "evaluation"}) and
            approval["schemaVersion"] == "dena-ai-training-admission/v1" and
            approval["modelRef"] == MODEL_REF and approval["modelRevision"] == MODEL_REVISION and
            is_ref(approval["approvalRef"]) and is_ref(approval["approvedBy"]), "approval_identity")
    counts = report["splits"]
    require(exact(counts, {"train", "validation", "evaluation"}) and
            all(type(n) is int and n > 0 for n in counts.values()), "split_counts")
    train_rows = []
    validation_rows = []
    for kind, mode in (("training", "dena_initial_training"), ("evaluation", "evaluation")):
        binding = approval[kind]
        admitted = report[kind]
        require(exact(binding, {"datasetId", "manifestSha256", "dataSha256"}) and
                exact(admitted, set(binding) | {"recordCount"}) and
                all(admitted[k] == v for k, v in binding.items()) and
                is_ref(binding["datasetId"]) and is_digest(binding["dataSha256"]),
                "dataset_binding")
        subdir = canonical_dir(root / kind)
        manifest = pinned_json(subdir / "manifest.json", binding["manifestSha256"])
        require(exact(manifest, {"schemaVersion", "datasetId", "mode", "ownerKind", "ownerRef",
                                 "rightsReviewRef", "rightsApprovedBy", "rightsApprovedAt",
                                 "dataFile", "sha256", "recordCount"}) and
                manifest["schemaVersion"] == "dena-ai-dataset/v1" and
                manifest["datasetId"] == binding["datasetId"] and manifest["mode"] == mode and
                manifest["ownerKind"] == "dena" and manifest["sha256"] == binding["dataSha256"] and
                type(manifest["recordCount"]) is int and manifest["recordCount"] == admitted["recordCount"],
                "dataset_manifest")
        filename = manifest["dataFile"]
        require(isinstance(filename, str) and filename and not filename.startswith("/") and
                "\\" not in filename and all(p not in ("", ".", "..") for p in filename.split("/")),
                "dataset_path")
        data_path = subdir / filename
        require(data_path.is_relative_to(subdir), "dataset_path")
        if kind == "evaluation":
            # Never tokenize or pass evaluation content to the trainer.
            file_path(data_path)
            require(0 < data_path.stat().st_size <= 256 * 1024 * 1024 and
                    hash_file(data_path) == binding["dataSha256"] and
                    admitted["recordCount"] == counts["evaluation"], "evaluation_digest")
            continue
        raw = read_bytes(data_path, 256 * 1024 * 1024)
        require(sha(raw) == binding["dataSha256"], "training_digest")
        seen = set()
        for line in raw.decode("utf-8").splitlines():
            row = json.loads(line)
            require(exact(row, RECORD_KEYS) and row["split"] in ("train", "validation") and
                    is_ref(row["recordId"]) and row["recordId"] not in seen and
                    all(isinstance(row[k], str) and row[k].strip() for k in ("input", "target")) and
                    len(row["input"]) <= 20000 and len(row["target"]) <= 20000,
                    "training_record")
            seen.add(row["recordId"])
            (train_rows if row["split"] == "train" else validation_rows).append(row)
        require(len(seen) == admitted["recordCount"], "training_count")
    require(all(report["training"][k] != report["evaluation"][k]
                for k in ("datasetId", "manifestSha256", "dataSha256")), "dataset_overlap")
    require(len(train_rows) == counts["train"] and len(validation_rows) == counts["validation"],
            "split_counts")
    return report, train_rows, validation_rows


def validate_config(config):
    require(exact(config, CONFIG_KEYS) and config["schemaVersion"] == "dena-qwen-lora-config/v1",
            "config_shape")
    require(exact(config["packages"], PACKAGES) and
            all(isinstance(v, str) and re.fullmatch(r"[0-9]+\.[0-9]+(?:\.[0-9]+)*(?:[a-zA-Z0-9.+-]*)", v)
                for v in config["packages"].values()), "package_versions")
    require(config["device"] in ("cpu", "cuda:0") and config["dtype"] in ("float32", "bfloat16"),
            "device_dtype")
    require(type(config["seed"]) is int and 0 <= config["seed"] < 2**32, "seed")
    for key in ("epochs", "batchSize", "gradientAccumulationSteps", "maxSequenceLength", "loraRank", "loraAlpha"):
        require(type(config[key]) is int and config[key] > 0, "positive_integer")
    def finite(key, low, high=None, strict=False):
        n = config[key]
        require(type(n) in (float, int) and math.isfinite(n) and
                (n > low if strict else n >= low) and (high is None or n < high), "numeric_config")
    for key in ("learningRate", "adamEpsilon", "maxGradNorm"):
        finite(key, 0, strict=True)
    finite("weightDecay", 0)
    for key in ("adamBeta1", "adamBeta2", "loraDropout"):
        finite(key, 0, 1)
    modules = config["targetModules"]
    require(isinstance(modules, list) and modules and
            all(isinstance(m, str) and re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", m) for m in modules) and
            len(set(modules)) == len(modules), "target_modules")
    return config


def encode_example(tokenizer, row, max_length):
    # Reject injected chat control tokens; do not silently truncate examples.
    require(not any(token and token in row[key] for token in tokenizer.all_special_tokens
                    for key in ("input", "target")), "chat_control_token")
    user = [{"role": "user", "content": row["input"]}]
    full = user + [{"role": "assistant", "content": row["target"]}]
    prefix = tokenizer.encode(tokenizer.apply_chat_template(user, tokenize=False,
                              add_generation_prompt=True), add_special_tokens=False)
    tokens = tokenizer.encode(tokenizer.apply_chat_template(full, tokenize=False,
                              add_generation_prompt=False), add_special_tokens=False)
    require(len(prefix) > 0 and len(prefix) < len(tokens) <= max_length and
            tokens[:len(prefix)] == prefix, "chat_prefix_or_length")
    return {"input_ids": tokens, "labels": [-100] * len(prefix) + tokens[len(prefix):]}


def collate(torch, examples, pad_id, device):
    width = max(len(row["input_ids"]) for row in examples)
    ids, labels, attention = [], [], []
    for row in examples:
        length = len(row["input_ids"])
        padding = width - length
        ids.append(row["input_ids"] + [pad_id] * padding)
        labels.append(row["labels"] + [-100] * padding)
        attention.append([1] * length + [0] * padding)
    return {key: torch.tensor(value, dtype=torch.long, device=device)
            for key, value in (("input_ids", ids), ("labels", labels), ("attention_mask", attention))}


def train_lora(checkpoint, config, train_rows, validation_rows, output):
    # No model downloads, remote code, hub uploads or third-party tracking.
    os.environ.update({"HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1",
                       "HF_HUB_DISABLE_TELEMETRY": "1", "WANDB_DISABLED": "true"})
    for package, version in config["packages"].items():
        require(importlib.metadata.version(package) == version, "dependency_version")
    import torch
    from transformers import AutoTokenizer, AutoModelForCausalLM
    from peft import LoraConfig, TaskType, get_peft_model

    torch.manual_seed(config["seed"])
    order = random.Random(config["seed"])
    device = torch.device(config["device"])
    if device.type == "cuda":
        require(torch.cuda.is_available(), "cuda_unavailable")
        if config["dtype"] == "bfloat16":
            require(torch.cuda.is_bf16_supported(), "dtype_unavailable")
    dtype = getattr(torch, config["dtype"])
    tokenizer = AutoTokenizer.from_pretrained(str(checkpoint), local_files_only=True,
                                               trust_remote_code=False)
    require(type(tokenizer.pad_token_id) is int, "pad_token_missing")
    train = [encode_example(tokenizer, row, config["maxSequenceLength"]) for row in train_rows]
    validation = [encode_example(tokenizer, row, config["maxSequenceLength"]) for row in validation_rows]
    base = AutoModelForCausalLM.from_pretrained(str(checkpoint), local_files_only=True,
                                               trust_remote_code=False, use_safetensors=True,
                                               torch_dtype=dtype)
    require(base.config.model_type == "qwen3" and
            config["maxSequenceLength"] <= base.config.max_position_embeddings, "model_architecture")
    for name in config["targetModules"]:
        require(any(module_name.split(".")[-1] == name and isinstance(module, torch.nn.Linear)
                    for module_name, module in base.named_modules()), "target_module_unavailable")
    base.config.use_cache = False
    model = get_peft_model(base, LoraConfig(task_type=TaskType.CAUSAL_LM,
        r=config["loraRank"], lora_alpha=config["loraAlpha"], lora_dropout=config["loraDropout"],
        target_modules=config["targetModules"], bias="none")).to(device)
    trainable = [(name, p) for name, p in model.named_parameters() if p.requires_grad]
    require(trainable and all("lora_" in name for name, _ in trainable), "unexpected_trainable_weights")
    parameters = [p for _, p in trainable]
    optimizer = torch.optim.AdamW(parameters, lr=config["learningRate"],
        betas=(config["adamBeta1"], config["adamBeta2"]), eps=config["adamEpsilon"],
        weight_decay=config["weightDecay"])
    batch_size = config["batchSize"]
    accumulation = config["gradientAccumulationSteps"]
    steps = 0
    model.train()
    for _ in range(config["epochs"]):
        indices = list(range(len(train)))
        order.shuffle(indices)
        batches = [indices[i:i + batch_size] for i in range(0, len(indices), batch_size)]
        for offset in range(0, len(batches), accumulation):
            group = batches[offset:offset + accumulation]
            optimizer.zero_grad(set_to_none=True)
            for batch in group:
                loss = model(**collate(torch, [train[i] for i in batch],
                                       tokenizer.pad_token_id, device)).loss
                require(bool(torch.isfinite(loss).item()), "nonfinite_training_loss")
                # Average actual microbatch means, including the final partial group.
                (loss / len(group)).backward()
            torch.nn.utils.clip_grad_norm_(parameters, config["maxGradNorm"], error_if_nonfinite=True)
            optimizer.step()
            steps += 1
    require(steps > 0 and all(bool(torch.isfinite(p).all().item()) for p in parameters),
            "nonfinite_adapter")
    model.eval()
    total_loss, total_tokens = 0.0, 0
    with torch.no_grad():
        for offset in range(0, len(validation), batch_size):
            batch = collate(torch, validation[offset:offset + batch_size],
                            tokenizer.pad_token_id, device)
            tokens = int((batch["labels"][:, 1:] != -100).sum().item())
            loss = float(model(**batch).loss.item())
            require(tokens > 0 and math.isfinite(loss), "nonfinite_validation")
            total_loss += loss * tokens
            total_tokens += tokens
    require(total_tokens > 0 and math.isfinite(total_loss), "validation_loss")
    # Store base identity, not a local filesystem path. A later evaluator must
    # independently load the pinned local base before applying this adapter.
    model.peft_config["default"].base_model_name_or_path = MODEL_REF
    model.peft_config["default"].revision = MODEL_REVISION
    model.save_pretrained(str(output), safe_serialization=True, save_embedding_layers=False)
    generated_readme = output / "README.md"
    if generated_readme.exists():
        generated_readme.unlink()
    files = {"adapter_config.json", "adapter_model.safetensors"}
    require({p.name for p in output.iterdir()} == files, "adapter_file_set")
    return {"optimizerSteps": steps, "validationLoss": total_loss / total_tokens,
            "validationTargetTokens": total_tokens,
            "trainableParameters": sum(p.numel() for p in parameters),
            "files": {name: hash_file(output / name) for name in sorted(files)}}


def run(args):
    config = validate_config(pinned_json(Path(args.config), args.config_sha256))
    report, train_rows, validation_rows = read_snapshot(
        args.snapshot, args.admission_sha256, args.approval_sha256)
    checkpoint = verify_checkpoint(args.checkpoint, args.checkpoint_sha256)
    output = Path(args.output)
    parent = canonical_dir(output.parent)
    require(output.is_absolute() and parent / output.name == output and
            not output.is_relative_to(Path(__file__).resolve().parents[2]) and
            not output.is_relative_to(checkpoint) and
            not output.is_relative_to(canonical_dir(args.snapshot)), "output_path")
    # No overwrite; no success marker until adapter serialization and hashing.
    output.mkdir(mode=0o700)
    try:
        artifact = train_lora(checkpoint, config, train_rows, validation_rows, output)
        receipt = {"schemaVersion": "dena-qwen-training-candidate/v1",
                   "status": "TRAINED_CANDIDATE", "modelRef": MODEL_REF, "modelRevision": MODEL_REVISION,
                   "checkpointSha256": args.checkpoint_sha256, "admissionSha256": args.admission_sha256,
                   "approvalSha256": args.approval_sha256, "configSha256": args.config_sha256,
                   "training": report["training"], "evaluation": report["evaluation"],
                   "independentEvaluationPassed": False, "productionActivated": False,
                   **artifact}
        with (output / "candidate.json").open("x", encoding="utf-8") as stream:
            json.dump(receipt, stream, ensure_ascii=True, sort_keys=True, allow_nan=False)
            stream.write("\n")
        return receipt
    except BaseException:
        shutil.rmtree(output)
        raise


def main():
    parser = argparse.ArgumentParser()
    for field in ("snapshot", "admission-sha256", "approval-sha256", "checkpoint",
                  "checkpoint-sha256", "config", "config-sha256", "output"):
        parser.add_argument("--" + field, required=True)
    args = parser.parse_args()
    os.umask(0o077)
    try:
        receipt = run(args)
        print(json.dumps({"status": receipt["status"], "productionActivated": False}))
        return 0
    except Exception:
        # Never expose private sample text, local paths or library traceback.
        print("Dena Qwen training blocked or failed; no model activated.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
