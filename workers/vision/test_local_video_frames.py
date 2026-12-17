from hashlib import sha256
from pathlib import Path
import os
import subprocess
import tempfile
import unittest

from local_video_frames import FRAME_WIDTH, FRAME_HEIGHT, sample_video

def write_chart_fixture(video: Path):
    # One bar grows while the other stays constant. No fonts/audio/text.
    subprocess.run(
        ["/usr/bin/ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=black:s=384x288:r=8:d=4",
         "-vf", "drawbox=x=30:y=235:w=50:h=50:color=blue:t=fill,"
         "drawbox=x=150:y=170:w=50:h=115:color=red:t=fill:enable='gte(t,2)'",
         "-an", "-c:v", "mpeg4", "-q:v", "2", str(video)],
        check=True, timeout=8,
    )

class OfflineFramesTest(unittest.TestCase):
    def test_decodes_two_different_visual_states_from_mp4_with_no_audio(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            video = root / "chart.mp4"
            write_chart_fixture(video)
            digest = sha256(video.read_bytes()).hexdigest()
            a, b = sample_video(root, video.name, digest, (250, 2250))
            self.assertEqual((a.requested_offset_ms, b.requested_offset_ms), (250, 2250))
            self.assertEqual(len(a.rgb), FRAME_WIDTH * FRAME_HEIGHT * 3)
            def pixel(frame, x, y):
                start = (y * FRAME_WIDTH + x) * 3
                return tuple(frame.rgb[start:start + 3])
            self.assertLess(max(pixel(a, 175, 200)), 12)
            red, green, blue = pixel(b, 175, 200)
            self.assertGreater(red, 180)
            self.assertLess(max(green, blue), 35)
            self.assertGreater(pixel(a, 50, 250)[2], 180)
            self.assertGreater(pixel(b, 50, 250)[2], 180)
            with self.assertRaises(ValueError):
                sample_video(root, video.name, "1" * 64, (250,))
            with self.assertRaises(ValueError):
                sample_video(root, video.name, digest, (4000,))
            with self.assertRaises(ValueError):
                sample_video(root, "../chart.mp4", digest, (250,))
            os.symlink(video, root / "alias.mp4")
            with self.assertRaises(OSError):
                sample_video(root, "alias.mp4", digest, (250,))

if __name__ == "__main__":
    unittest.main()
