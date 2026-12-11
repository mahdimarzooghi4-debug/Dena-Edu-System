import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import qwen_lora


def write_json(path, value):
    raw = json.dumps(value, ensure_ascii=True).encode()
    path.write_bytes(raw)
    return hashlib.sha256(raw).hexdigest()


class TrainerContracts(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()

    def checkpoint(self):
        directory = self.root / "checkpoint"
        directory.mkdir()
        files = {}
        for name in qwen_lora.MODEL_FILES:
            path = directory / name
            if name == "model.safetensors.index.json":
                write_json(path, {"weight_map": {str(i): shard for i, shard in enumerate(
                    sorted(n for n in qwen_lora.MODEL_FILES if n.endswith(".safetensors")))}})
            else:
                path.write_bytes(b"synthetic fixture only")
            files[name] = qwen_lora.hash_file(path)
        digest = write_json(directory / "dena-qwen-manifest.json", {
            "schemaVersion": "dena-qwen-checkpoint/v1", "modelRef": qwen_lora.MODEL_REF,
            "revision": qwen_lora.MODEL_REVISION, "files": files})
        return directory, digest

    def snapshot(self):
        directory = self.root / "snapshot"
        directory.mkdir()
        bindings = {}
        admitted = {}
        for kind, mode, splits in (("training", "dena_initial_training", ["train", "validation"]),
                                    ("evaluation", "evaluation", ["evaluation"])):
            folder = directory / kind
            folder.mkdir()
            rows = [{"recordId": "fixture-" + split, "input": "test " + split, "target": "answer",
                     "sourceRef": "fixture:" + split, "sourceVersion": "v1", "split": split}
                    for split in splits]
            raw = ("\n".join(json.dumps(row) for row in rows) + "\n").encode()
            (folder / "records.jsonl").write_bytes(raw)
            binding = {"datasetId": kind + "-fixture", "dataSha256": qwen_lora.sha(raw)}
            binding["manifestSha256"] = write_json(folder / "manifest.json", {
                "schemaVersion": "dena-ai-dataset/v1", "datasetId": binding["datasetId"],
                "mode": mode, "ownerKind": "dena", "ownerRef": "fixture:owner",
                "rightsReviewRef": "fixture:rights", "rightsApprovedBy": "fixture:reviewer",
                "rightsApprovedAt": "2026-01-01T00:00:00Z", "dataFile": "records.jsonl",
                "sha256": binding["dataSha256"], "recordCount": len(rows)})
            bindings[kind] = binding
            admitted[kind] = dict(binding, recordCount=len(rows))
        approval = write_json(directory / "approval.json", {
            "schemaVersion": "dena-ai-training-admission/v1", "approvalRef": "fixture:approval",
            "approvedBy": "fixture:reviewer", "approvedAt": "2026-01-01T00:00:00Z",
            "modelRef": qwen_lora.MODEL_REF, "modelRevision": qwen_lora.MODEL_REVISION, **bindings})
        report = write_json(directory / "admission.json", {
            "schemaVersion": "dena-ai-training-input-snapshot/v1", "status": "INPUT_CHECKS_PASSED",
            "modelRef": qwen_lora.MODEL_REF, "modelRevision": qwen_lora.MODEL_REVISION,
            "approvalSha256": approval, **admitted, "splits": {"train": 1, "validation": 1, "evaluation": 1},
            "trainingStarted": False, "productionActivated": False})
        return directory, report, approval

    def config(self):
        return {"schemaVersion": "dena-qwen-lora-config/v1",
                "packages": {name: "1.2.3" for name in qwen_lora.PACKAGES},
                "device": "cpu", "dtype": "float32", "seed": 1, "epochs": 1,
                "batchSize": 1, "gradientAccumulationSteps": 1, "maxSequenceLength": 64,
                "learningRate": 0.001, "weightDecay": 0, "adamBeta1": 0.9,
                "adamBeta2": 0.99, "adamEpsilon": 1e-8, "maxGradNorm": 1,
                "loraRank": 2, "loraAlpha": 2, "loraDropout": 0, "targetModules": ["q_proj"]}

    def test_exact_checkpoint_and_tamper(self):
        directory, digest = self.checkpoint()
        self.assertEqual(qwen_lora.verify_checkpoint(directory, digest), directory)
        (directory / "config.json").write_bytes(b"tamper")
        with self.assertRaisesRegex(ValueError, "checkpoint_file_digest"):
            qwen_lora.verify_checkpoint(directory, digest)

    def test_checkpoint_extra_file_and_symlink(self):
        directory, digest = self.checkpoint()
        extra = directory / "remote.py"
        extra.write_text("not allowed")
        with self.assertRaisesRegex(ValueError, "checkpoint_file_set"):
            qwen_lora.verify_checkpoint(directory, digest)
        extra.unlink()
        (directory / "config.json").unlink()
        (directory / "config.json").symlink_to(directory / "vocab.json")
        with self.assertRaisesRegex(ValueError, "file_invalid"):
            qwen_lora.verify_checkpoint(directory, digest)

    def test_snapshot_rechecks_hashes_without_returning_evaluation(self):
        directory, report, approval = self.snapshot()
        metadata, training, validation = qwen_lora.read_snapshot(directory, report, approval)
        self.assertEqual([r["split"] for r in training], ["train"])
        self.assertEqual([r["split"] for r in validation], ["validation"])
        self.assertEqual(metadata["evaluation"]["recordCount"], 1)
        with self.assertRaisesRegex(ValueError, "digest_mismatch"):
            qwen_lora.read_snapshot(directory, report, "0" * 64)
        (directory / "evaluation" / "records.jsonl").write_text("tampered")
        with self.assertRaisesRegex(ValueError, "evaluation_digest"):
            qwen_lora.read_snapshot(directory, report, approval)

    def test_configuration_is_explicit_and_bounded(self):
        self.assertEqual(qwen_lora.validate_config(self.config()), self.config())
        for changes in ({"epochs": 0}, {"batchSize": True}, {"learningRate": float("nan")},
                        {"targetModules": []}, {"dtype": "auto"}, {"packages": {}},
                        {"loraDropout": 1}):
            with self.assertRaises(ValueError):
                qwen_lora.validate_config(dict(self.config(), **changes))

    def test_mask_prompt_without_truncating_or_accepting_control_tokens(self):
        class Tokenizer:
            all_special_tokens = ["<|im_start|>"]
            def apply_chat_template(self, messages, tokenize, add_generation_prompt):
                return "prompt" if add_generation_prompt else "full"
            def encode(self, text, add_special_tokens):
                return [10, 11] if text == "prompt" else [10, 11, 12, 13]
        tokenizer = Tokenizer()
        row = {"input": "question", "target": "answer"}
        self.assertEqual(qwen_lora.encode_example(tokenizer, row, 4),
                         {"input_ids": [10, 11, 12, 13], "labels": [-100, -100, 12, 13]})
        with self.assertRaisesRegex(ValueError, "chat_prefix_or_length"):
            qwen_lora.encode_example(tokenizer, row, 3)
        with self.assertRaisesRegex(ValueError, "chat_control_token"):
            qwen_lora.encode_example(tokenizer, dict(row, input="<|im_start|>"), 4)
        with patch.object(tokenizer, "encode", side_effect=[[10, 11], [10, 99, 12, 13]]):
            with self.assertRaisesRegex(ValueError, "chat_prefix_or_length"):
                qwen_lora.encode_example(tokenizer, row, 4)

    def test_training_failure_cannot_create_candidate_or_overwrite(self):
        checkpoint, checkpoint_hash = self.checkpoint()
        snapshot, admission, approval = self.snapshot()
        config = self.root / "config.json"
        config_hash = write_json(config, self.config())
        output = self.root / "output"
        args = SimpleNamespace(config=str(config), config_sha256=config_hash,
                               snapshot=str(snapshot), admission_sha256=admission,
                               approval_sha256=approval, checkpoint=str(checkpoint),
                               checkpoint_sha256=checkpoint_hash, output=str(output))
        with patch.object(qwen_lora, "train_lora", side_effect=RuntimeError("test failure")) as mocked:
            with self.assertRaises(RuntimeError):
                qwen_lora.run(args)
            mocked.assert_called_once()
            self.assertFalse(output.exists())
            output.mkdir()
            sentinel = output / "keep"
            sentinel.write_text("existing")
            with self.assertRaises(FileExistsError):
                qwen_lora.run(args)
            self.assertEqual(sentinel.read_text(), "existing")
            mocked.assert_called_once()


if __name__ == "__main__":
    unittest.main()
