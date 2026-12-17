from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import zlib

from local_pdf_page import MAX_SIDE, rasterize_approved_pdf_page

def _image_xobject(is_chart):
    def color(x, y):
        if not is_chart and 16 <= y <= 47 and abs(x - 32) <= (y - 16) / 2:
            return bytes((0, 0, 255))
        if is_chart and (12 <= x <= 20 and 39 <= y <= 50 or 28 <= x <= 36 and 27 <= y <= 50 or 44 <= x <= 52 and 15 <= y <= 50):
            return bytes((255, 0, 0))
        return bytes((255, 255, 255))
    rgb = b"".join(color(x, y) for y in range(64) for x in range(64))
    compressed = zlib.compress(rgb)
    return (b"<< /Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 "
            b"/Width 64 /Height 64 /Filter /FlateDecode /Length " + str(len(compressed)).encode() +
            b" >>\nstream\n" + compressed + b"\nendstream")

def write_book(path: Path, *, with_active_action: bool = False):
    # Both pages are image XObjects only: no fonts, text or OCR.
    objects = [
        (b"<< /Type /Catalog /Pages 2 0 R /OpenAction << /S /JavaScript /JS (1 + 1) >> >>"
         if with_active_action else b"<< /Type /Catalog /Pages 2 0 R >>"),
        b"<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 64 64] /Resources << /XObject << /F 6 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 64 64] /Resources << /XObject << /F 7 0 R >> >> /Contents 5 0 R >>",
        b"<< /Length 28 >>\nstream\nq\n64 0 0 64 0 0 cm\n/F Do\nQ\n\nendstream",
        _image_xobject(False),
        _image_xobject(True),
    ]
    doc = bytearray(b"%PDF-1.4\n")
    offsets = []
    for index, obj in enumerate(objects, 1):
        offsets.append(len(doc))
        doc += f"{index} 0 obj\n".encode() + obj + b"\nendobj\n"
    xref_offset = len(doc)
    doc += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    for ptr in offsets:
        doc += f"{ptr:010d} 00000 n \n".encode()
    doc += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n".encode()
    path.write_bytes(doc)
    return sha256(doc).hexdigest()

class PdfVisualTest(unittest.TestCase):
    def test_exact_page_changed_pixels_on_a_two_page_image_only_book(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            path = root / "synthetic.pdf"
            digest = write_book(path)
            triangle, chart = [rasterize_approved_pdf_page(root, path.name, digest, page) for page in (1, 2)]
            self.assertEqual((triangle.page_number, chart.page_number), (1, 2))
            self.assertEqual((triangle.source_sha256, chart.source_sha256), (digest, digest))
            self.assertEqual((chart.width, chart.height), (MAX_SIDE, MAX_SIDE))
            def pixel(frame, x, y):
                index = ((y * frame.height // 64) * frame.width + (x * frame.width // 64)) * 3
                return tuple(frame.rgb[index:index + 3])
            self.assertEqual(pixel(triangle, 32, 32), (0, 0, 255))
            self.assertEqual(pixel(chart, 32, 32), (255, 0, 0))
            self.assertEqual(pixel(chart, 48, 21), (255, 0, 0))
            self.assertEqual(pixel(chart, 16, 21), (255, 255, 255))
            for filename, approval_hash, page in (
                (path.name, "1" * 64, 1), (path.name, digest, 3),
                ("../synthetic.pdf", digest, 2), ("https://example.com/book.pdf", digest, 2),
                (path.name, digest, True),
            ):
                with self.subTest(page=page, filename=filename), self.assertRaises(ValueError):
                    rasterize_approved_pdf_page(root, filename, approval_hash, page)
            (root / "alias.pdf").symlink_to(path)
            with self.assertRaises(OSError):
                rasterize_approved_pdf_page(root, "alias.pdf", digest, 1)


    def test_denies_a_pinned_pdf_with_detected_javascript(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            path = root / "synthetic-purpose-built.pdf"
            digest = write_book(path, with_active_action=True)
            with self.assertRaisesRegex(ValueError, "Active or unknown PDF"):
                rasterize_approved_pdf_page(root, path.name, digest, 1)
