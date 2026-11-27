"""
Unit tests for Python AI Worker image generation, postprocessing, and ComfyUI workflow builder.
"""
import io
import os
import sys
import types
import unittest

from PIL import Image

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(REPO_ROOT, "worker"))

# Provide a lightweight requests stub when running unit tests outside the worker virtualenv
if "requests" not in sys.modules:
    try:
        import requests  # noqa: F401
    except ModuleNotFoundError:
        sys.modules["requests"] = types.SimpleNamespace(get=None, post=None, put=None)

from bt03_worker.cpu_engine import generate_claymation_image
from bt03_worker.postprocessor import postprocess_image
from bt03_worker.comfyui_client import ComfyUIClient


class WorkerPipelineTests(unittest.TestCase):
    def test_cpu_engine_generates_valid_jpeg(self):
        raw = generate_claymation_image("red rocket", seed=12345, size=256)
        self.assertIsInstance(raw, bytes)
        self.assertGreater(len(raw), 500)

        img = Image.open(io.BytesIO(raw))
        self.assertEqual(img.size, (256, 256))

    def test_postprocessor_produces_master_and_thumbnail_jpg_and_png(self):
        raw = generate_claymation_image("cute dinosaur", seed=42, size=512)

        jpg_out = postprocess_image(raw, ext="jpg")
        self.assertEqual(jpg_out["ext"], "jpg")
        self.assertEqual(jpg_out["width"], 256)
        self.assertEqual(jpg_out["height"], 256)
        self.assertEqual(Image.open(io.BytesIO(jpg_out["master_bytes"])).size, (256, 256))
        self.assertEqual(Image.open(io.BytesIO(jpg_out["thumb_bytes"])).size, (128, 128))

        png_out = postprocess_image(raw, ext="png")
        self.assertEqual(png_out["ext"], "png")
        self.assertEqual(Image.open(io.BytesIO(png_out["master_bytes"])).format, "PNG")
        self.assertEqual(Image.open(io.BytesIO(png_out["thumb_bytes"])).size, (128, 128))

    def test_comfyui_default_workflow_structure(self):
        client = ComfyUIClient("http://127.0.0.1:8188")
        wf = client._build_default_workflow("cute panda", seed=777, negative_prompt="blurry")
        self.assertEqual(wf["3"]["inputs"]["seed"], 777)
        self.assertEqual(wf["6"]["inputs"]["text"], "cute panda")
        self.assertEqual(wf["7"]["inputs"]["text"], "blurry")
        self.assertEqual(wf["5"]["inputs"]["width"], 512)


if __name__ == "__main__":
    unittest.main()
