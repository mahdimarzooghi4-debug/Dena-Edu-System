"""Standard-library contract tests; no weights or network access."""
import hashlib
import json
from pathlib import Path
import tempfile
import unittest
import uuid
from unittest.mock import patch
from types import SimpleNamespace
import local_asr


class LocalAsrTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name).resolve()
        self.model = root / "model"
        self.model.mkdir()
        self.media = root / "media"
        self.media.mkdir()
        files = {}
        for name in local_asr.REQUIRED_FILES:
            path = self.model / name
            path.write_bytes(("fixture-" + name).encode())
            files[name] = local_asr.file_digest(path)
        manifest = {
            "schemaVersion": "dena-asr-model/v1",
            "modelRef": local_asr.MODEL_REF,
            "revision": local_asr.MODEL_REVISION,
            "files": files,
        }
        raw = json.dumps(manifest).encode()
        (self.model / "dena-asr-manifest.json").write_bytes(raw)
        self.digest = hashlib.sha256(raw).hexdigest()
        self.course = str(uuid.uuid4())
        self.asset = str(uuid.uuid4())
        (self.media / self.course).mkdir()
        self.video = self.media / self.course / (self.asset + ".mp4")
        self.video.write_bytes(b"fixture video bytes")

    def test_exact_model_manifest_and_file_hashes(self):
        self.assertEqual(local_asr.verify_model(str(self.model), self.digest), self.model)
        with self.assertRaises(ValueError):
            local_asr.verify_model(str(self.model), "0" * 64)
        (self.model / "model.bin").write_bytes(b"changed")
        with self.assertRaises(ValueError):
            local_asr.verify_model(str(self.model), self.digest)

    def test_extra_model_files_and_symlinks_are_rejected(self):
        extra = self.model / "extra.json"
        extra.write_text("{}")
        with self.assertRaises(ValueError):
            local_asr.verify_model(str(self.model), self.digest)
        extra.unlink()
        original = self.model / "model.bin"
        content = original.read_bytes()
        original.unlink()
        outside = self.model.parent / "outside.bin"
        outside.write_bytes(content)
        original.symlink_to(outside)
        with self.assertRaises(ValueError):
            local_asr.verify_model(str(self.model), self.digest)

    def test_only_exact_scoped_local_media_is_accepted(self):
        self.assertEqual(local_asr.resolve_media(
            str(self.media), self.course, self.asset, 1024), self.video)
        with self.assertRaises(ValueError):
            local_asr.resolve_media(str(self.media), self.course, self.asset, 1)
        with self.assertRaises(ValueError):
            local_asr.resolve_media(str(self.media), "../outside", self.asset, 1024)
        self.video.unlink()
        outside = self.media.parent / "outside.mp4"
        outside.write_bytes(b"private")
        self.video.symlink_to(outside)
        with self.assertRaises(ValueError):
            local_asr.resolve_media(str(self.media), self.course, self.asset, 1024)

    def test_preflight_loads_engine_without_media(self):
        args = SimpleNamespace(model_dir=str(self.model), manifest_sha256=self.digest,
                               media_root=str(self.media), device="cpu", compute_type="int8")
        with patch.object(local_asr, "load_engine") as load, \
             patch.object(local_asr, "resolve_media") as media, \
             patch.object(local_asr, "decode_bounded_audio") as decode, \
             patch.dict("sys.modules", {"av": SimpleNamespace(), "numpy": SimpleNamespace()}):
            local_asr.preflight(args)
        load.assert_called_once_with(args)
        media.assert_not_called()
        decode.assert_not_called()

    def test_engine_receives_local_checkpoint_and_persian_audio(self):
        args = SimpleNamespace(model_dir=str(self.model), manifest_sha256=self.digest,
                               media_root=str(self.media), course_id=self.course,
                               asset_id=self.asset, max_media_bytes=1024,
                               max_duration_seconds=10, device="cpu", compute_type="int8")
        waveform = object()
        calls = []

        class FakeEngine:
            def __init__(self, path, **kwargs):
                calls.append((path, kwargs))

            def transcribe(self, audio, **kwargs):
                calls.append((audio, kwargs))
                return iter([SimpleNamespace(text="متن فارسی")]), None

        with patch.object(local_asr.importlib.metadata, "version", return_value="1.2.1"), \
             patch.object(local_asr, "decode_bounded_audio", return_value=waveform), \
             patch.dict("sys.modules", {"faster_whisper": SimpleNamespace(WhisperModel=FakeEngine)}):
            self.assertEqual(local_asr.transcribe(args), "متن فارسی")
        self.assertEqual(calls, [
            (str(self.model), {"device": "cpu", "compute_type": "int8", "local_files_only": True}),
            (waveform, {"language": "fa", "task": "transcribe", "vad_filter": True}),
        ])


if __name__ == "__main__":
    unittest.main()
