import io
from PIL import Image, ImageStat
from . import config


def postprocess_image(raw_bytes: bytes, ext: str = None) -> dict:
    """
    Standard image postprocessing for Smart Image Warehouse:
    - Master asset: 256x256
    - Thumbnail: 128x128
    - Format: JPG for .1 engines, PNG for .2 engines
    - Validates image is non-blank
    """
    target_ext = (ext or config.FILE_EXT).lower().replace(".", "")
    img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")

    # 1. Kiểm tra ảnh hợp lệ (không rỗng / không toàn màu đen/trắng)
    stat = ImageStat.Stat(img)
    stddev = sum(stat.stddev) / len(stat.stddev)
    if stddev < 2.0:
        print("[Postprocessor] Warning: Image appears almost completely solid/blank.")

    # 2. Resize ảnh chính 256x256
    master_img = img.resize((256, 256), Image.Resampling.LANCZOS)
    master_buf = io.BytesIO()
    if target_ext == "png":
        master_img.save(master_buf, format="PNG", optimize=True)
    else:
        master_img.save(master_buf, format="JPEG", quality=90)
    master_bytes = master_buf.getvalue()

    # 3. Tạo Thumbnail 128x128
    thumb_img = img.resize((128, 128), Image.Resampling.LANCZOS)
    thumb_buf = io.BytesIO()
    if target_ext == "png":
        thumb_img.save(thumb_buf, format="PNG", optimize=True)
    else:
        thumb_img.save(thumb_buf, format="JPEG", quality=85)
    thumb_bytes = thumb_buf.getvalue()

    return {
        "master_bytes": master_bytes,
        "thumb_bytes": thumb_bytes,
        "width": 256,
        "height": 256,
        "ext": target_ext,
    }

