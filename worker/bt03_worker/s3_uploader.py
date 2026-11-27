import requests
from urllib.parse import urlparse
from . import config


def upload_to_s3(job_id: str, master_bytes: bytes, thumb_bytes: bytes, ext: str = "jpg") -> dict:
    """
    1. Gọi Backend nội bộ xin URL ký sẵn MinIO (Presigned PUT URL)
    2. Upload trực tiếp qua HTTP PUT mà không cần giữ access key MinIO
    3. Hỗ trợ fallback thông minh qua 'minio:9000' nếu Tailscale hairpin bị chặn trong Docker
    """
    backend_url = config.BACKEND_URL.rstrip("/")
    headers = {
        "Authorization": f"Bearer {config.INTERNAL_TOKEN}",
        "Content-Type": "application/json",
    }

    # 1. Lấy URL ký sẵn từ Backend
    res = requests.post(
        f"{backend_url}/internal/v1/jobs/{job_id}/upload-url",
        json={"ext": ext},
        headers=headers,
        timeout=10
    )
    res.raise_for_status()
    urls = res.json()

    content_type = "image/png" if ext.lower() == "png" else "image/jpeg"

    def do_put(url: str, data: bytes):
        put_headers = {"Content-Type": content_type}
        # Thử upload qua URL ký sẵn gốc (dành cho máy ngoài hoặc mạng thông thường)
        try:
            r = requests.put(url, data=data, headers=put_headers, timeout=5)
            r.raise_for_status()
            return
        except Exception as e:
            # Khi Worker chạy trên cùng máy với MinIO (bt03-data), Docker không cho hairpin vào IP Tailscale của chính nó.
            # Ta tự động chuyển sang http://minio:9000 và giữ Host header để bảo toàn chữ ký AWS S3!
            parsed = urlparse(url)
            fallback_endpoints = ["http://minio:9000", "http://172.18.0.1:9000", "http://localhost:9000"]
            last_err = e
            for endpoint in fallback_endpoints:
                try:
                    local_url = url.replace(f"{parsed.scheme}://{parsed.netloc}", endpoint)
                    put_headers["Host"] = parsed.netloc
                    r = requests.put(local_url, data=data, headers=put_headers, timeout=10)
                    r.raise_for_status()
                    return
                except Exception as ex:
                    last_err = ex
                    continue
            raise last_err

    # 2. Upload ảnh chính
    do_put(urls["upload_url"], master_bytes)

    # 3. Upload thumbnail
    do_put(urls["thumb_upload_url"], thumb_bytes)

    return {
        "object_key": urls["object_key"],
        "thumb_key": urls["thumb_key"],
        "ext": urls["ext"],
    }
