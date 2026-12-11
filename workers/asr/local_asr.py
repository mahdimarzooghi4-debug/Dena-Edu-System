#!/usr/bin/env python3
"""Local-only Dena ASR benchmark adapter. Produces a draft, never publishes."""
import argparse
import hashlib
import importlib.metadata
import json
import logging
import os
from pathlib import Path
import re
import sys
import uuid

MODEL_REF = "Systran/faster-whisper-large-v3"
MODEL_REVISION = "edaa852ec7e145841d8ffdb056a99866b5f0a478"
ENGINE_VERSION = "1.2.1"
REQUIRED_FILES = {
    "config.json", "model.bin", "preprocessor_config.json",
    "tokenizer.json", "vocabulary.json",
}
SHA256 = re.compile(r"[0-9a-f]{64}\Z")


def canonical_directory(value):
    path = Path(value)
    if not path.is_absolute() or path == Path(path.anchor):
        raise ValueError("directory_invalid")
    if path.resolve(strict=True) != path or not path.is_dir():
        raise ValueError("directory_invalid")
    return path


def regular_file(path):
    if path.resolve(strict=True) != path or not path.is_file():
        raise ValueError("file_invalid")
    return path


def file_digest(path):
    digest = hashlib.sha256()
    with regular_file(path).open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def verify_model(directory, expected_digest):
    root = canonical_directory(directory)
    manifest_path = regular_file(root / "dena-asr-manifest.json")
    if not SHA256.fullmatch(expected_digest) or manifest_path.stat().st_size > 65536:
        raise ValueError("manifest_invalid")
    raw = manifest_path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != expected_digest:
        raise ValueError("manifest_digest_mismatch")
    manifest = json.loads(raw)
    if (not isinstance(manifest, dict)
            or set(manifest) != {"schemaVersion", "modelRef", "revision", "files"}
            or manifest["schemaVersion"] != "dena-asr-model/v1"
            or manifest["modelRef"] != MODEL_REF
            or manifest["revision"] != MODEL_REVISION
            or not isinstance(manifest["files"], dict)
            or set(manifest["files"]) != REQUIRED_FILES):
        raise ValueError("manifest_identity_invalid")
    # Require an isolated model directory, not a mutable HF cache or an
    # unchecked extra tokenizer/model/config that the library could load.
    if {p.name for p in root.iterdir()} != REQUIRED_FILES | {"dena-asr-manifest.json"}:
        raise ValueError("model_files_invalid")
    for name, digest in manifest["files"].items():
        if not isinstance(digest, str) or not SHA256.fullmatch(digest):
            raise ValueError("file_digest_invalid")
        if file_digest(root / name) != digest:
            raise ValueError("file_digest_mismatch")
    return root


def resolve_media(directory, course_id, asset_id, max_bytes):
    root = canonical_directory(directory)
    for value in (course_id, asset_id):
        if str(uuid.UUID(value)) != value:
            raise ValueError("source_id_invalid")
    path = regular_file(root / course_id / (asset_id + ".mp4"))
    if not path.is_relative_to(root) or not 0 < path.stat().st_size <= max_bytes:
        raise ValueError("media_size_invalid")
    return path


def decode_bounded_audio(path, max_seconds):
    # Decode the already-authorized local MP4 explicitly, not a URL or
    # playlist. Feed the ASR engine a bounded 16 kHz mono float32 waveform.
    import av
    import numpy as np
    sample_limit = max_seconds * 16000
    total = 0
    pieces = []
    resampler = av.AudioResampler(format="fltp", layout="mono", rate=16000)

    def append_frames(frames):
        nonlocal total
        for frame in frames:
            samples = frame.to_ndarray().reshape(-1).astype(np.float32, copy=False)
            total += samples.size
            if total > sample_limit:
                raise ValueError("audio_duration_limit")
            pieces.append(samples)

    with path.open("rb") as stream:
        with av.open(stream, mode="r", format="mp4") as container:
            if not container.streams.audio:
                raise ValueError("audio_missing")
            for frame in container.decode(audio=0):
                append_frames(resampler.resample(frame))
            append_frames(resampler.resample(None))
    if not total:
        raise ValueError("audio_missing")
    return np.concatenate(pieces)


def configure_offline():
    # These are defense-in-depth controls; production workers additionally
    # require network isolation and read-only mounts.
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"
    os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
    logging.disable(logging.CRITICAL)


def load_engine(args):
    configure_offline()
    model = verify_model(args.model_dir, args.manifest_sha256)
    canonical_directory(args.media_root)
    if importlib.metadata.version("faster-whisper") != ENGINE_VERSION:
        raise ValueError("engine_version_invalid")
    from faster_whisper import WhisperModel
    return WhisperModel(str(model), device=args.device,
                        compute_type=args.compute_type, local_files_only=True)


def preflight(args):
    # Load the actual verified model before any queue claim. Also check
    # decoding dependencies without reading any institute video.
    import av
    import numpy
    engine = load_engine(args)
    del engine


def transcribe(args):
    configure_offline()
    media = resolve_media(args.media_root, args.course_id, args.asset_id, args.max_media_bytes)
    engine = load_engine(args)
    audio = decode_bounded_audio(media, args.max_duration_seconds)
    segments, _ = engine.transcribe(audio, language="fa", task="transcribe", vad_filter=True)
    parts = []
    units = 0
    for segment in segments:
        text = segment.text.strip()
        if not text:
            continue
        units += len(text.encode("utf-16-le")) // 2 + bool(parts)
        if units > 20000:
            # Do not silently truncate or publish a partial lesson.
            raise ValueError("transcript_limit")
        parts.append(text)
    result = " ".join(parts)
    if not result:
        raise ValueError("transcript_empty")
    return result


def positive_int(value):
    parsed = int(value)
    if parsed <= 0:
        raise argparse.ArgumentTypeError("positive integer required")
    return parsed


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model-dir", required=True)
    parser.add_argument("--manifest-sha256", required=True)
    parser.add_argument("--media-root", required=True)
    parser.add_argument("--preflight", action="store_true")
    parser.add_argument("--course-id")
    parser.add_argument("--asset-id")
    parser.add_argument("--device", choices=["cpu", "cuda"], required=True)
    parser.add_argument("--compute-type", required=True)
    parser.add_argument("--max-media-bytes", type=positive_int, required=True)
    parser.add_argument("--max-duration-seconds", type=positive_int, required=True)
    args = parser.parse_args()
    if args.preflight and (args.course_id is not None or args.asset_id is not None):
        parser.error("preflight cannot select media")
    if not args.preflight and (not args.course_id or not args.asset_id):
        parser.error("transcription requires course and asset")
    try:
        # stdout is a private process pipe, never a public log or artifact.
        if args.preflight:
            preflight(args)
            print(json.dumps({"ready": True}))
        else:
            print(json.dumps({"transcript": transcribe(args)}, ensure_ascii=True))
    except Exception:
        print("Dena ASR processing failed", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
