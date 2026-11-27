import json
import time
import requests
from . import config


class ComfyUIClient:
    def __init__(self, base_url: str = None):
        self.base_url = (base_url or config.COMFYUI_HOST).rstrip("/")

    def check_health(self) -> dict:
        """Kiểm tra ComfyUI trên host Windows và lấy thông số VRAM"""
        try:
            res = requests.get(f"{self.base_url}/system_stats", timeout=3)
            if res.status_code == 200:
                stats = res.json()
                devices = stats.get("devices", [])
                vram_free_mb = 0
                if devices:
                    vram_free_mb = int(devices[0].get("vram_free", 0) / (1024 * 1024))
                return {"online": True, "vram_free_mb": vram_free_mb}
        except Exception:
            pass
        return {"online": False, "vram_free_mb": 0}

    def generate_image(self, prompt_text: str, negative_prompt: str = None, seed: int = None, workflow_template: dict = None) -> bytes:
        """Gửi workflow sinh ảnh đến ComfyUI và tải ảnh kết quả về"""
        actual_seed = seed or int(time.time() * 1000) % 10000000

        # Nếu không có workflow tùy chỉnh, dùng workflow chuẩn SD1.5 với 512x512 và 20 steps
        workflow = workflow_template or self._build_default_workflow(prompt_text, actual_seed, negative_prompt=negative_prompt)

        # 1. Gửi POST /prompt
        res = requests.post(f"{self.base_url}/prompt", json={"prompt": workflow}, timeout=10)
        res.raise_for_status()
        prompt_id = res.json().get("prompt_id")
        if not prompt_id:
            raise RuntimeError("ComfyUI did not return prompt_id")

        # 2. Polling kết quả qua GET /history/{prompt_id}
        max_wait = 90  # 90 giây tối đa
        start_time = time.time()
        filename = None
        subfolder = ""
        folder_type = "output"

        while time.time() - start_time < max_wait:
            h_res = requests.get(f"{self.base_url}/history/{prompt_id}", timeout=5)
            if h_res.status_code == 200:
                history = h_res.json()
                if prompt_id in history:
                    outputs = history[prompt_id].get("outputs", {})
                    for node_id, node_out in outputs.items():
                        images = node_out.get("images", [])
                        if images:
                            filename = images[0].get("filename")
                            subfolder = images[0].get("subfolder", "")
                            folder_type = images[0].get("type", "output")
                            break
                    if filename:
                        break
            time.sleep(1.0)

        if not filename:
            raise TimeoutError(f"ComfyUI generation timed out after {max_wait}s")

        # 3. Tải ảnh qua GET /view
        view_url = f"{self.base_url}/view?filename={filename}&subfolder={subfolder}&type={folder_type}"
        img_res = requests.get(view_url, timeout=10)
        img_res.raise_for_status()
        return img_res.content

    def _build_default_workflow(self, prompt_text: str, seed: int, negative_prompt: str = None) -> dict:
        """Workflow ComfyUI chuẩn: steps 20, CFG 7.0, 512x512 euler_a karras để ảnh sắc nét đúng đề 100%"""
        steps = 20
        cfg = 7.0
        sampler = "euler_a"
        scheduler = "karras"
        neg = negative_prompt or config.NEGATIVE_PROMPT

        return {
            "3": {
                "inputs": {
                    "seed": seed,
                    "steps": steps,
                    "cfg": cfg,
                    "sampler_name": sampler,
                    "scheduler": scheduler,
                    "denoise": 1,
                    "model": ["4", 0],
                    "positive": ["6", 0],
                    "negative": ["7", 0],
                    "latent_image": ["5", 0]
                },
                "class_type": "KSampler"
            },
            "4": {
                "inputs": {"ckpt_name": "v1-5-pruned-emaonly.safetensors"},
                "class_type": "CheckpointLoaderSimple"
            },
            "5": {
                "inputs": {"width": 512, "height": 512, "batch_size": 1},
                "class_type": "EmptyLatentImage"
            },
            "6": {
                "inputs": {"text": prompt_text, "clip": ["4", 1]},
                "class_type": "CLIPTextEncode"
            },
            "7": {
                "inputs": {"text": neg, "clip": ["4", 1]},
                "class_type": "CLIPTextEncode"
            },
            "8": {
                "inputs": {"samples": ["3", 0], "vae": ["4", 2]},
                "class_type": "VAEDecode"
            },
            "9": {
                "inputs": {"filename_prefix": f"BT03_{config.AI_CODE}", "images": ["8", 0]},
                "class_type": "SaveImage"
            }
        }
