"""Offline, private lab-only frame sampler; no storage or student route."""
from dataclasses import dataclass
from hashlib import sha256
from pathlib import Path
import math
import os
import re
import stat
import subprocess
import tempfile

FRAME_WIDTH = 384
FRAME_HEIGHT = 288
MAX_BYTES = 32 * 1024 * 1024
MAX_SAMPLES = 6
MAX_OFFSET_MS = 180_000
IMAGE_BYTES = FRAME_WIDTH * FRAME_HEIGHT * 3

@dataclass(frozen=True)
class Sample:
    requested_offset_ms: int
    rgb: bytes

def sample_video(root: Path, filename: str, approved_sha256: str, offsets_ms: tuple[int, ...]) -> tuple[Sample, ...]:
    """Decode requested offsets from a hash-pinned MP4 in trusted local storage.

    Offsets are seek requests (not a claim about exact source frame PTS).
    Run only in a local isolated test environment; registry and policy gating
    must happen upstream. Raw RGB is private and not retained by this module.
    """
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._-]{0,100}\.mp4", filename):
        raise ValueError("Invalid local MP4 name")
    if not re.fullmatch(r"[0-9a-f]{64}", approved_sha256):
        raise ValueError("Invalid approved sample checksum")
    if not 1 <= len(offsets_ms) <= MAX_SAMPLES or any(type(t) != int or not 0 <= t <= MAX_OFFSET_MS for t in offsets_ms):
        raise ValueError("Invalid sample offsets")
    if tuple(sorted(set(offsets_ms))) != offsets_ms:
        raise ValueError("Offsets must be sorted and unique")
    root_fd = os.open(root, os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        # Nonblocking so non-regular filesystem entries cannot hang open().
        fd = os.open(filename, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=root_fd)
        with os.fdopen(fd, "rb") as media:
            metadata = os.fstat(media.fileno())
            if not stat.S_ISREG(metadata.st_mode) or not 0 < metadata.st_size <= MAX_BYTES:
                raise ValueError("Media size or type not allowed")
            source = media.read(MAX_BYTES + 1)
    finally:
        os.close(root_fd)
    if not 0 < len(source) <= MAX_BYTES or sha256(source).hexdigest() != approved_sha256:
        raise ValueError("Media does not match approved bytes")
    with tempfile.TemporaryFile() as sealed_snapshot:
        sealed_snapshot.write(source)
        sealed_snapshot.flush()
        fd = sealed_snapshot.fileno()
        input_path = f"/proc/self/fd/{fd}"
        probe = subprocess.run(
            ["/usr/bin/ffprobe", "-v", "error", "-protocol_whitelist", "file",
             "-f", "mov", "-enable_drefs", "0", "-show_entries", "format=duration",
             "-of", "csv=p=0", input_path],
            pass_fds=(fd,), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True, timeout=8,
        )
        duration = float(probe.stdout.strip())
        if not math.isfinite(duration) or not 0 < duration <= MAX_OFFSET_MS / 1000 or offsets_ms[-1] >= duration * 1000:
            raise ValueError("Video duration or offset not allowed")
        frames = []
        for offset in offsets_ms:
            result = subprocess.run(
                ["/usr/bin/ffmpeg", "-nostdin", "-v", "error", "-protocol_whitelist", "file",
                 "-f", "mov", "-enable_drefs", "0", "-threads", "1",
                 "-max_pixels", "8294400", "-ss", f"{offset // 1000}.{offset % 1000:03d}",
                 "-i", input_path, "-map", "0:V:0", "-an", "-sn", "-dn",
                 "-filter_threads", "1", "-vf",
                 f"scale={FRAME_WIDTH}:{FRAME_HEIGHT}:force_original_aspect_ratio=decrease,pad={FRAME_WIDTH}:{FRAME_HEIGHT}:(ow-iw)/2:(oh-ih)/2,setsar=1",
                 "-frames:v", "1", "-c:v", "rawvideo", "-threads", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1"],
                pass_fds=(fd,), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True, timeout=8,
            )
            if len(result.stdout) != IMAGE_BYTES:
                raise ValueError("No complete video frame near requested offset")
            frames.append(Sample(offset, result.stdout))
        return tuple(frames)
