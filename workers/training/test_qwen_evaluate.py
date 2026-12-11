import json
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import qwen_evaluate as ev
import qwen_lora
import test_qwen_lora as fixtures


class EvaluationContracts(unittest.TestCase):
    def setUp(self):
        # Reuse the exact trainer fixture builders, not its unittest lifecycle.
        fixture = fixtures.TrainerContracts()
        fixture.setUp()
        self.addCleanup(fixture.doCleanups)
        self.fixture = fixture
        self.root = fixture.root

    def inputs(self):
        checkpoint, checkpoint_hash = self.fixture.checkpoint()
        snapshot, admission, approval = self.fixture.snapshot()
        report, _, _ = qwen_lora.read_snapshot(snapshot, admission, approval)
        candidate = self.root / "candidate"
        candidate.mkdir()
        fixtures.write_json(candidate / "adapter_config.json", {
            "peft_type": "LORA", "task_type": "CAUSAL_LM",
            "base_model_name_or_path": ev.MODEL_REF, "revision": ev.MODEL_REVISION})
        (candidate / "adapter_model.safetensors").write_bytes(b"synthetic only")
        receipt = {"schemaVersion": "dena-qwen-training-candidate/v1", "status": "TRAINED_CANDIDATE",
                   "modelRef": ev.MODEL_REF, "modelRevision": ev.MODEL_REVISION,
                   "checkpointSha256": checkpoint_hash, "admissionSha256": admission,
                   "approvalSha256": approval, "configSha256": "a" * 64,
                   "training": report["training"], "evaluation": report["evaluation"],
                   "independentEvaluationPassed": False, "productionActivated": False,
                   "optimizerSteps": 1, "validationLoss": 1.0, "validationTargetTokens": 1,
                   "trainableParameters": 1, "files": {name: ev.hash_file(candidate / name) for name in ev.FILES}}
        candidate_hash = fixtures.write_json(candidate / "candidate.json", receipt)
        config = self.root / "eval-config.json"
        config_hash = fixtures.write_json(config, {
            "schemaVersion": "dena-qwen-evaluation-config/v1",
            "packages": {name: "1.2.3" for name in ev.PACKAGES},
            "device": "cpu", "dtype": "float32", "maxInputTokens": 64, "maxNewTokens": 32})
        return SimpleNamespace(snapshot=str(snapshot), admission_sha256=admission,
            approval_sha256=approval, checkpoint=str(checkpoint), checkpoint_sha256=checkpoint_hash,
            candidate=str(candidate), candidate_sha256=candidate_hash,
            config=str(config), config_sha256=config_hash, output=str(self.root / "evaluation-output"))

    def test_candidate_binding_and_tamper(self):
        args = self.inputs()
        report, _, _ = qwen_lora.read_snapshot(args.snapshot, args.admission_sha256, args.approval_sha256)
        with self.assertRaisesRegex(ValueError, "candidate_identity"):
            ev.verify_candidate(args.candidate, args.candidate_sha256, report, "0" * 64,
                                args.admission_sha256, args.approval_sha256)
        from pathlib import Path
        (Path(args.candidate) / "adapter_model.safetensors").write_bytes(b"tamper")
        with self.assertRaisesRegex(ValueError, "candidate_file_digest"):
            ev.run(args)

    def test_evaluation_overlap_and_prompt_normalization(self):
        args = self.inputs()
        report, train, valid = qwen_lora.read_snapshot(args.snapshot, args.admission_sha256, args.approval_sha256)
        rows = ev.evaluation_rows(args.snapshot, report, train, valid)
        self.assertEqual(len(rows), 1)
        self.assertEqual(ev.normalized("  يكي  "), "یکی")
        with self.assertRaisesRegex(ValueError, "evaluation_overlap_or_record"):
            ev.evaluation_rows(args.snapshot, report, train + rows, valid)

    def test_complete_private_evidence_never_passes_or_activates(self):
        from pathlib import Path
        args = self.inputs()
        def fake_generate(checkpoint, candidate, config, rows):
            for row in rows:
                yield {"recordId": row["recordId"], "input": row["input"], "reference": row["target"],
                       "baseline": {"text": "wrong", "seconds": 1.0, "outputTokens": 1, "tokenLimitReached": False},
                       "candidate": {"text": "answer", "seconds": 2.0, "outputTokens": 1, "tokenLimitReached": False},
                       "baselineExactMatch": False, "candidateExactMatch": True}
        with patch.object(ev, "generate_pair", side_effect=fake_generate):
            receipt = ev.run(args)
            self.assertEqual(receipt["status"], "HUMAN_REVIEW_REQUIRED")
            self.assertFalse(receipt["independentEvaluationPassed"])
            self.assertFalse(receipt["productionActivated"])
            self.assertEqual(receipt["diagnostics"]["candidate"]["normalizedExactMatches"], 1)
            self.assertEqual(receipt["casesSha256"], ev.hash_file(Path(args.output) / "cases.jsonl"))
            with self.assertRaises(FileExistsError):
                ev.run(args)

    def test_incomplete_or_failed_evaluation_leaves_no_receipt(self):
        from pathlib import Path
        args = self.inputs()
        with patch.object(ev, "generate_pair", return_value=iter([])):
            with self.assertRaisesRegex(ValueError, "evaluation_incomplete"):
                ev.run(args)
        self.assertFalse(Path(args.output).exists())
        with patch.object(ev, "generate_pair", side_effect=RuntimeError("test")):
            with self.assertRaises(RuntimeError):
                ev.run(args)
        self.assertFalse(Path(args.output).exists())

    def test_prompt_refuses_truncation_and_control_tokens(self):
        class Tokenizer:
            all_special_tokens = ["<|im_start|>"]
            def apply_chat_template(self, messages, tokenize, add_generation_prompt):
                self.messages = messages
                return "prompt"
            def encode(self, text, add_special_tokens):
                return [1, 2, 3]
        tokenizer = Tokenizer()
        self.assertEqual(ev.encode_prompt(tokenizer, {"input": "question", "target": "secret"}, 3), [1, 2, 3])
        self.assertEqual(tokenizer.messages, [{"role": "user", "content": "question"}])
        with self.assertRaisesRegex(ValueError, "evaluation_input_length"):
            ev.encode_prompt(tokenizer, {"input": "question"}, 2)
        with self.assertRaisesRegex(ValueError, "chat_control_token"):
            ev.encode_prompt(tokenizer, {"input": "<|im_start|>"}, 3)


if __name__ == "__main__":
    unittest.main()
