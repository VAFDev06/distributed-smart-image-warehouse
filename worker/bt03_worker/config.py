import os

AI_CODE = os.getenv("AI_CODE", "1.1")
MEMBER_ID = int(os.getenv("MEMBER_ID", AI_CODE.split(".")[0] if "." in AI_CODE else "1"))
MEMBER_NAME = os.getenv("MEMBER_NAME", f"Worker Cluster {MEMBER_ID}")
VM = os.getenv("VM", "worker-node")
MODEL_ID = os.getenv(
    "MODEL_ID",
    "SD 1.5 + LCM + Claymation LoRA" if AI_CODE in ["1.1", "3.1"] else "SD-Turbo / SDXS",
)

# Output format convention: .1 engines output JPEG, .2 engines output PNG
AI_NUMBER = int(AI_CODE.split(".")[1]) if "." in AI_CODE else 1
FILE_EXT = "jpg" if AI_NUMBER == 1 else "png"

# Generation engine: 'comfyui' (GPU host via ComfyUI API) or 'cpu' (local Pillow fallback)
ENGINE = os.getenv("ENGINE", "comfyui")
COMFYUI_HOST = os.getenv("COMFYUI_HOST", "http://host.docker.internal:8188")

# Broker & Backend endpoints (configure via environment variables)
RABBITMQ_URL = os.getenv("RABBITMQ_URL", "amqp://warehouse_user:change_me@localhost:5672/warehouse")
QUEUE_NAME = os.getenv("QUEUE_NAME", "gen.tasks")
BACKEND_URL = os.getenv("BACKEND_URL", "http://localhost:3000")
INTERNAL_TOKEN = os.getenv("INTERNAL_TOKEN", os.getenv("INTERNAL_API_TOKEN", ""))
METRICS_PORT = int(os.getenv("METRICS_PORT", "9200"))

STYLE = os.getenv(
    "STYLE",
    "cute claymation style, sculpted from plasticine clay, single centered object, clean plain light grey studio background, studio lighting, smooth clay texture",
)
NEGATIVE_PROMPT = os.getenv(
    "NEGATIVE_PROMPT",
    "human, person, man, woman, child, boy, girl, character, doll, humanoid, mannequin, clothes, shirt, pants, shorts, dress, skirt, shoes, sleeves, limbs, arms, legs, face, photorealistic, realistic photo, text, watermark, signature, logo, blurry, ugly, deformed, distorted, low quality, 2 heads, multiple objects",
)
