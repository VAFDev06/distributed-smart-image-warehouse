"""
Smart Image Warehouse — CLIP Embedding Service (OpenCLIP ViT-B/32 on CPU)
Encodes text queries and images into normalized 512-dimensional vectors for pgvector semantic search.
"""
import base64
import hashlib
import io
from typing import List

import numpy as np
from fastapi import FastAPI, HTTPException
from PIL import Image
from pydantic import BaseModel

app = FastAPI(title="Smart Image Warehouse — CLIP Embedding Service", version="2.0.0")

# Model state
model = None
preprocess = None
tokenizer = None
use_real_clip = False

try:
    import open_clip
    import torch

    print("[CLIP Service] Loading OpenCLIP ViT-B-32 on CPU...")
    model, _, preprocess = open_clip.create_model_and_transforms(
        "ViT-B-32", pretrained="laion2b_s34b_b79k", device="cpu"
    )
    tokenizer = open_clip.get_tokenizer("ViT-B-32")
    model.eval()
    use_real_clip = True
    print("[CLIP Service] OpenCLIP ViT-B-32 loaded successfully.")
except Exception as exc:
    print(f"[CLIP Service] Warning: OpenCLIP unavailable ({exc}). Using deterministic fallback vectors.")
    use_real_clip = False


class TextRequest(BaseModel):
    text: str


class ImageRequest(BaseModel):
    image: str  # Base64-encoded image string (optional data URL prefix)


class EmbeddingResponse(BaseModel):
    embedding: List[float]
    dim: int = 512
    model: str


def fallback_embedding(seed_text: str) -> List[float]:
    """Generate a deterministic L2-normalized 512-d vector when OpenCLIP weights are unavailable."""
    dim = 512
    digest = hashlib.sha256(seed_text.lower().strip().encode("utf-8")).digest()
    rng = np.random.default_rng(int.from_bytes(digest[:8], "big"))
    vec = rng.standard_normal(dim).astype(np.float32)
    norm = np.linalg.norm(vec)
    if norm > 0:
        vec = vec / norm
    return vec.tolist()


@app.get("/healthz")
def healthz():
    return {
        "status": "healthy",
        "service": "clip-embedding",
        "clip_loaded": use_real_clip,
        "device": "cpu",
        "dim": 512,
    }


@app.post("/embed/text", response_model=EmbeddingResponse)
def embed_text(req: TextRequest):
    if not req.text or not req.text.strip():
        raise HTTPException(status_code=400, detail="Text input must not be empty.")

    text = req.text.strip()

    if use_real_clip and model is not None and tokenizer is not None:
        try:
            import torch

            with torch.no_grad():
                tokens = tokenizer([text])
                text_features = model.encode_text(tokens)
                text_features = text_features / text_features.norm(dim=-1, keepdim=True)
                vec = text_features.squeeze(0).cpu().numpy().tolist()
                return EmbeddingResponse(embedding=vec, model="open_clip-ViT-B-32")
        except Exception as exc:
            print(f"[CLIP Service] Text encoding error: {exc}")

    return EmbeddingResponse(embedding=fallback_embedding(text), model="fallback-deterministic-512")


@app.post("/embed/image", response_model=EmbeddingResponse)
def embed_image(req: ImageRequest):
    if not req.image or not req.image.strip():
        raise HTTPException(status_code=400, detail="Image payload must not be empty.")

    if use_real_clip and model is not None and preprocess is not None:
        try:
            import torch

            raw = req.image.strip()
            if "," in raw and raw.startswith("data:"):
                raw = raw.split(",", 1)[1]
            img_bytes = base64.b64decode(raw)
            pil_img = Image.open(io.BytesIO(img_bytes)).convert("RGB")
            image_tensor = preprocess(pil_img).unsqueeze(0)

            with torch.no_grad():
                img_features = model.encode_image(image_tensor)
                img_features = img_features / img_features.norm(dim=-1, keepdim=True)
                vec = img_features.squeeze(0).cpu().numpy().tolist()
                return EmbeddingResponse(embedding=vec, model="open_clip-ViT-B-32")
        except Exception as exc:
            print(f"[CLIP Service] Image encoding error: {exc}")

    return EmbeddingResponse(embedding=fallback_embedding(req.image[:128]), model="fallback-image-512")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8001)
