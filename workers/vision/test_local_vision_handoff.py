import base64
import json
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from local_video_frames import Sample, IMAGE_BYTES, sample_video
from test_local_video_frames import write_chart_fixture
from local_vision_handoff import classify_red_bar_change

class TransportTest(TestCase):
    def test_denies_disabled_or_incomplete_config_without_a_connection(self):
        with patch("local_vision_handoff.http.client.HTTPConnection") as connector:
            self.assertIsNone(classify_red_bar_change({}, ()))
            self.assertIsNone(classify_red_bar_change({"DENA_VISION_LAB_ENABLED": "1"}, ()))
            connector.assert_not_called()

    def test_fake_provider_gets_png_inputs_and_no_external_endpoint_or_redirect(self):
        a = Sample(250, b"\x00" * IMAGE_BYTES)
        b = Sample(2250, b"\xff" * IMAGE_BYTES)
        env = {"DENA_VISION_LAB_ENABLED": "1", "DENA_VISION_LAB_MODEL": "test/model", "DENA_VISION_LAB_TOKEN": "fixture" * 5}
        with patch("local_vision_handoff.http.client.HTTPConnection") as connector:
            connection = connector.return_value
            response = connection.getresponse.return_value
            response.status = 200
            response.read.return_value = json.dumps({"choices": [{"message": {"content": '{"direction":"rising"}'}}]}).encode()
            self.assertEqual(classify_red_bar_change(env, (a, b)), {"direction": "rising", "source_seek_offsets_ms": (250, 2250)})
            connector.assert_called_once_with("127.0.0.1", 8000, timeout=6)
            args, kwargs = connection.request.call_args
            self.assertEqual(args, ("POST", "/v1/chat/completions"))
            messages = json.loads(kwargs["body"])["messages"]
            images = [base64.b64decode(item["image_url"]["url"].split(",")[1])
                      for item in messages[0]["content"] if item["type"] == "image_url"]
            self.assertEqual(len(images), 2)
            self.assertTrue(all(img.startswith(b"\x89PNG\r\n\x1a\n") for img in images))
            self.assertNotEqual(images[0], images[1])
            response.status = 302
            connection.request.reset_mock()
            self.assertIsNone(classify_red_bar_change(env, (a, b)))
            connection.request.assert_called_once()
            response.status = 200
            response.read.return_value = b"not-json"
            self.assertIsNone(classify_red_bar_change(env, (a, b)))

    def test_decoded_frames_preserve_order_and_reverse_in_mock_model_request(self):
        env = {"DENA_VISION_LAB_ENABLED": "1", "DENA_VISION_LAB_MODEL": "test/model", "DENA_VISION_LAB_TOKEN": "fixture" * 5}
        with TemporaryDirectory() as path:
            root = Path(path)
            clip = root / "chart.mp4"
            write_chart_fixture(clip)
            first, second = sample_video(root, clip.name, sha256(clip.read_bytes()).hexdigest(), (250, 2250))
        forward = (first, second)
        reversed_content = (Sample(250, second.rgb), Sample(2250, first.rgb))
        with patch("local_vision_handoff.http.client.HTTPConnection") as connector:
            connection = connector.return_value
            response = connection.getresponse.return_value
            response.status = 200
            response.read.side_effect = [
                json.dumps({"choices": [{"message": {"content": json.dumps({"direction": direction})}}]}).encode()
                for direction in ("rising", "falling")
            ]
            self.assertEqual(classify_red_bar_change(env, forward)["direction"], "rising")
            self.assertEqual(classify_red_bar_change(env, reversed_content)["direction"], "falling")
            actual = []
            for call in connection.request.call_args_list:
                items = json.loads(call.kwargs["body"])["messages"][0]["content"]
                actual.append([item["image_url"]["url"] for item in items if item["type"] == "image_url"])
            self.assertNotEqual(actual[0][0], actual[0][1])
            self.assertEqual(actual[0], list(reversed(actual[1])))
