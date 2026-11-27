import json
import signal
import sys
import threading
import time
import pika
import requests

sys.stdout.reconfigure(line_buffering=True)
sys.stderr.reconfigure(line_buffering=True)

from . import config
from .comfyui_client import ComfyUIClient
from .cpu_engine import generate_claymation_image
from .postprocessor import postprocess_image
from .s3_uploader import upload_to_s3
from .metrics import (
    start_metrics_server,
    bt03_images_generated_total,
    bt03_worker_online,
    bt03_gpu_vram_free_mb,
    bt03_job_duration_seconds,
)

comfy_client = ComfyUIClient()
is_running = True
current_status = "ONLINE"
images_count = 0


def _handle_shutdown(signum, _frame):
    global is_running
    print(f"[Worker {config.AI_CODE}] Received signal {signum}, shutting down gracefully...")
    is_running = False


signal.signal(signal.SIGINT, _handle_shutdown)
signal.signal(signal.SIGTERM, _handle_shutdown)


def send_heartbeat():
    """Send periodic worker health telemetry every 15 seconds."""
    global current_status, images_count
    backend_url = config.BACKEND_URL.rstrip("/")
    headers = {
        "Authorization": f"Bearer {config.INTERNAL_TOKEN}",
        "Content-Type": "application/json",
    }

    while is_running:
        try:
            vram_mb = 0
            if config.ENGINE == "comfyui":
                health = comfy_client.check_health()
                vram_mb = health.get("vram_free_mb", 0)
                bt03_gpu_vram_free_mb.labels(ai_code=config.AI_CODE).set(vram_mb)

            payload = {
                "ai_code": config.AI_CODE,
                "member_id": config.MEMBER_ID,
                "member_name": config.MEMBER_NAME,
                "vm": config.VM,
                "model_id": config.MODEL_ID,
                "status": current_status,
                "mem_mb": 512,
                "vram_free_mb": vram_mb,
                "images_total": images_count,
                "version": "v2.0",
            }

            requests.post(
                f"{backend_url}/internal/v1/workers/heartbeat",
                json=payload,
                headers=headers,
                timeout=5,
            )
        except Exception as exc:
            print(f"[Worker {config.AI_CODE}] Heartbeat failed: {exc}")

        time.sleep(15)


def process_job(ch, method, properties, body):
    global current_status, images_count
    start_time = time.time()
    job_id = None

    try:
        data = json.loads(body.decode("utf-8"))
        job_id = data.get("job_id")
        subject = data.get("subject", "clay sculpture")
        prompt = data.get("prompt", "")
        negative_prompt = data.get("negative_prompt", "")
        priority = data.get("priority", 1)

        if not job_id:
            raise ValueError("Missing job_id in RabbitMQ message payload")

        print(f"\n[Worker {config.AI_CODE}] Received job {job_id} (subject: '{subject}', priority: {priority})")
        current_status = "BUSY"

        backend_url = config.BACKEND_URL.rstrip("/")
        headers = {
            "Authorization": f"Bearer {config.INTERNAL_TOKEN}",
            "Content-Type": "application/json",
        }
        claim_res = requests.post(
            f"{backend_url}/internal/v1/jobs/{job_id}/claim",
            json={"ai_code": config.AI_CODE},
            headers=headers,
            timeout=10,
        )
        claim_res.raise_for_status()

        requested_seed = data.get("seed")
        seed = int(requested_seed) if requested_seed is not None else int(time.time() * 1000) % 10000000

        if config.ENGINE == "comfyui":
            try:
                raw_image_bytes = comfy_client.generate_image(prompt, negative_prompt=negative_prompt, seed=seed)
            except Exception as exc:
                print(f"[Worker {config.AI_CODE}] ComfyUI failed ({exc}), falling back to CPU engine...")
                raw_image_bytes = generate_claymation_image(subject, seed=seed)
        else:
            raw_image_bytes = generate_claymation_image(subject, seed=seed)

        processed = postprocess_image(raw_image_bytes, ext=config.FILE_EXT)

        upload_result = upload_to_s3(
            job_id,
            processed["master_bytes"],
            processed["thumb_bytes"],
            ext=processed["ext"],
        )

        gen_ms = int((time.time() - start_time) * 1000)

        complete_payload = {
            "ai_code": config.AI_CODE,
            "model_id": config.MODEL_ID,
            "seed": seed,
            "gen_ms": gen_ms,
            "width": processed["width"],
            "height": processed["height"],
            "ext": processed["ext"],
            "object_key": upload_result["object_key"],
            "thumb_key": upload_result["thumb_key"],
        }

        comp_res = requests.post(
            f"{backend_url}/internal/v1/jobs/{job_id}/complete",
            json=complete_payload,
            headers=headers,
            timeout=10,
        )
        comp_res.raise_for_status()

        images_count += 1
        current_status = "ONLINE"
        duration = time.time() - start_time
        bt03_images_generated_total.labels(ai_code=config.AI_CODE, model_id=config.MODEL_ID).inc()
        bt03_job_duration_seconds.labels(ai_code=config.AI_CODE).observe(duration)

        print(f"[Worker {config.AI_CODE}] Completed job {job_id} in {gen_ms}ms")
        ch.basic_ack(delivery_tag=method.delivery_tag)

    except Exception as exc:
        current_status = "ONLINE"
        print(f"[Worker {config.AI_CODE}] Error processing job {job_id}: {exc}")
        if job_id:
            try:
                requests.post(
                    f"{config.BACKEND_URL.rstrip('/')}/internal/v1/jobs/{job_id}/fail",
                    json={"error": str(exc)},
                    headers={"Authorization": f"Bearer {config.INTERNAL_TOKEN}"},
                    timeout=5,
                )
            except Exception:
                pass
        ch.basic_nack(delivery_tag=method.delivery_tag, requeue=False)


def run_worker():
    global is_running
    print("==================================================")
    print(f"   Smart Image Warehouse — AI Worker {config.AI_CODE}")
    print(f"   Node: {config.VM} | Model: {config.MODEL_ID}")
    print(f"   Engine: {config.ENGINE} | Output: .{config.FILE_EXT}")
    print("==================================================")

    start_metrics_server()

    hb_thread = threading.Thread(target=send_heartbeat, daemon=True)
    hb_thread.start()

    while is_running:
        try:
            print(f"[Worker {config.AI_CODE}] Connecting to RabbitMQ queue '{config.QUEUE_NAME}'...")
            params = pika.URLParameters(config.RABBITMQ_URL)
            connection = pika.BlockingConnection(params)
            channel = connection.channel()

            channel.queue_declare(
                queue=config.QUEUE_NAME,
                durable=True,
                arguments={"x-max-priority": 10},
            )

            channel.basic_qos(prefetch_count=1)
            print(f"[Worker {config.AI_CODE}] Ready and listening on '{config.QUEUE_NAME}'...")
            channel.basic_consume(
                queue=config.QUEUE_NAME,
                on_message_callback=process_job,
            )

            channel.start_consuming()

        except pika.exceptions.AMQPConnectionError as exc:
            print(f"[Worker {config.AI_CODE}] RabbitMQ connection lost ({exc}). Retrying in 5s...")
            time.sleep(5)
        except KeyboardInterrupt:
            print(f"[Worker {config.AI_CODE}] Shutting down...")
            is_running = False
            break
        except Exception as exc:
            print(f"[Worker {config.AI_CODE}] Unexpected error: {exc}. Retrying in 5s...")
            time.sleep(5)

    bt03_worker_online.labels(ai_code=config.AI_CODE).set(0)


if __name__ == "__main__":
    run_worker()
