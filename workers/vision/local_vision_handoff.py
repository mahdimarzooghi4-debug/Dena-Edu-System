"""Private acceptance harness for a local OpenAI-compatible vision server."""
import base64
import http.client
import json
import re
import struct
import zlib

from local_video_frames import FRAME_HEIGHT, FRAME_WIDTH, IMAGE_BYTES, Sample

MAX_RESPONSE_BYTES = 16_384

def _chunk(kind: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

def _png_data_url(rgb: bytes) -> str:
    if type(rgb) is not bytes or len(rgb) != IMAGE_BYTES:
        raise ValueError("Invalid frame")
    stride = 3 * FRAME_WIDTH
    rows = b"".join(b"\0" + rgb[i:i + stride] for i in range(0, len(rgb), stride))
    header = struct.pack(">IIBBBBB", FRAME_WIDTH, FRAME_HEIGHT, 8, 2, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + _chunk(b"IHDR", header) + _chunk(b"IDAT", zlib.compress(rows)) + _chunk(b"IEND", b"")
    return "data:image/png;base64," + base64.b64encode(png).decode("ascii")

def classify_red_bar_change(env: dict[str, str], samples: tuple[Sample, ...]):
    """Return a provisional synthetic fixture assessment; no user input or text source."""
    if env.get("DENA_VISION_LAB_ENABLED", "0") != "1":
        return None
    model = env.get("DENA_VISION_LAB_MODEL", "")
    token = env.get("DENA_VISION_LAB_TOKEN", "")
    if not re.fullmatch(r"[a-zA-Z0-9._/-]{1,120}", model) or not re.fullmatch(r"[a-zA-Z0-9._~-]{32,128}", token):
        return None
    if len(samples) != 2 or not (0 <= samples[0].requested_offset_ms < samples[1].requested_offset_ms <= 180_000):
        raise ValueError("Expected two ordered samples")
    indexed = (samples[0].requested_offset_ms, samples[1].requested_offset_ms)
    content = [{"type": "text", "text":
        "Look only at both images. Compare the height of the red bar from first to second. "
        "If it is absent in one frame treat its height as zero, but if you cannot see a chart or cannot tell, report unknown. "
        'Return only a JSON object with direction: rising, falling, flat or unknown.'}]
    for frame in samples:
        content.append({"type": "text", "text": f"Sample seek offset (ms): {frame.requested_offset_ms}"})
        content.append({"type": "image_url", "image_url": {"url": _png_data_url(frame.rgb)}})
    payload = json.dumps({"model": model, "messages": [{"role": "user", "content": content}],
                          "max_tokens": 64, "temperature": 0, "stream": False})
    # Fixed IPv4 loopback; HTTPConnection never follows redirects or uses env proxies.
    connection = http.client.HTTPConnection("127.0.0.1", 8000, timeout=6)
    try:
        connection.request("POST", "/v1/chat/completions", body=payload,
                           headers={"Content-Type": "application/json", "Authorization": "Bearer " + token})
        response = connection.getresponse()
        if response.status != 200:
            return None
        raw = response.read(MAX_RESPONSE_BYTES + 1)
        if len(raw) > MAX_RESPONSE_BYTES:
            return None
        proposal = json.loads(json.loads(raw)["choices"][0]["message"]["content"])
        if type(proposal) is not dict or set(proposal) != {"direction"} or proposal["direction"] not in ("rising", "falling", "flat", "unknown"):
            return None
        return {"direction": proposal["direction"], "source_seek_offsets_ms": indexed}
    except (OSError, ValueError, TypeError, KeyError, IndexError, http.client.HTTPException):
        return None
    finally:
        connection.close()
