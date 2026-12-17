"""Isolated image-plane sampling from a reviewed local PDF derivative."""
from dataclasses import dataclass
from hashlib import sha256
from pathlib import Path
import os
import re
import stat
import subprocess
import tempfile

MAX_PDF_BYTES = 16 * 1024 * 1024
MAX_PAGES = 160
MAX_SIDE = 768
MAX_RASTER_BYTES = MAX_SIDE * MAX_SIDE * 3 + 128

@dataclass(frozen=True)
class PageSample:
    source_sha256: str
    page_number: int
    width: int
    height: int
    rgb: bytes

def _poppler(tool: str, args: list[str], source: bytes, limit: int) -> bytes:
    # Bound output on disk while the trusted local renderer runs. Buffers and
    # status remain private. Don't inherit tool search paths or user settings.
    with tempfile.TemporaryFile() as output:
        subprocess.run(
            ["/usr/bin/prlimit", f"--as={512 * 1024 * 1024}",
             f"--fsize={limit}", "--cpu=6", "--", tool, *args],
            input=source, stdout=output, stderr=subprocess.DEVNULL,
            check=True, timeout=8, env={"LC_ALL": "C", "PATH": "/usr/bin:/bin"},
        )
        output.seek(0)
        data = output.read(limit + 1)
        if len(data) >= limit:
            raise ValueError("Renderer output limit reached")
        return data

def rasterize_approved_pdf_page(root: Path, filename: str, approved_sha256: str, page_number: int) -> PageSample:
    """Given a reviewed, flattened derivative hash, render only a selected page.

    Trust model: private roots are prepared by an operator; an approved digest
    is an integrity check, not an authorization or sanitization step. Do not
    point this lab helper at arbitrary uploads or PDFs from the network.
    """
    if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._-]{0,100}\.pdf", filename):
        raise ValueError("Invalid local PDF name")
    if not re.fullmatch(r"[0-9a-f]{64}", approved_sha256):
        raise ValueError("Invalid approved sample checksum")
    if type(page_number) is not int or not 1 <= page_number <= MAX_PAGES:
        raise ValueError("Invalid page")
    root_fd = os.open(root, os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        fd = os.open(filename, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=root_fd)
        with os.fdopen(fd, "rb") as pdf:
            info = os.fstat(pdf.fileno())
            if not stat.S_ISREG(info.st_mode) or not 0 < info.st_size <= MAX_PDF_BYTES:
                raise ValueError("PDF size or type not allowed")
            source = pdf.read(MAX_PDF_BYTES + 1)
    finally:
        os.close(root_fd)
    if not source.startswith(b"%PDF-") or len(source) > MAX_PDF_BYTES or sha256(source).hexdigest() != approved_sha256:
        raise ValueError("PDF does not match approved bytes")

    try:
        metadata = _poppler("/usr/bin/pdfinfo", ["-"], source, 32_768)
        count = re.search(rb"(?m)^Pages:\s*([1-9][0-9]*)$", metadata)
        if not count or not page_number <= int(count.group(1)) <= MAX_PAGES:
            raise ValueError("Page missing or document exceeds page limit")
        if not re.search(rb"(?m)^Encrypted:[ \t]+no$", metadata):
            raise ValueError("Encrypted or unknown PDF")
        # Poppler's metadata check is a second guard. The approved input
        # must independently be flattened before its digest is entered.
        if not re.search(rb"(?m)^JavaScript:[ \t]+no$", metadata):
            raise ValueError("Active or unknown PDF")
        selected = str(page_number)
        bitmap = _poppler("/usr/bin/pdftoppm", [
            "-f", selected, "-l", selected, "-singlefile", "-hide-annotations",
            "-scale-to", str(MAX_SIDE), "-",
        ], source, MAX_RASTER_BYTES)
    except (subprocess.SubprocessError, OSError) as exc:
        raise ValueError("Local PDF renderer failed") from exc
    header = re.match(rb"P6\n([1-9][0-9]{0,3}) ([1-9][0-9]{0,3})\n255\n", bitmap)
    if not header:
        raise ValueError("Unexpected local PDF raster")
    width, height = (int(value) for value in header.groups())
    rgb = bitmap[header.end():]
    if max(width, height) > MAX_SIDE or len(rgb) != 3 * width * height:
        raise ValueError("Invalid PDF raster dimensions")
    return PageSample(approved_sha256, page_number, width, height, rgb)
