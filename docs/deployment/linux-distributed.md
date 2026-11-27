# Distributed Linux Deployment Guide

This guide covers deploying Smart Image Warehouse across four Ubuntu Server Linux nodes connected via a private Tailscale mesh VPN.

## 1. Prerequisites (All 4 Nodes)

- **Operating System**: Ubuntu Server 22.04 LTS or 24.04 LTS (64-bit)
- **Container Runtime**: Docker Engine 24+ and Docker Compose Plugin v2 (`docker compose version`)
- **Private Mesh Network**: Tailscale (`curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up`)
- **Firewall**: Allow SSH and Tailscale interface traffic; expose HTTP/HTTPS **only** on `bt03-core` (or use Cloudflare Tunnel without opening inbound router ports)

Install Docker Engine on Ubuntu:

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker "$USER"
newgrp docker
docker --version && docker compose version
```

## 2. Node Allocation

| Node | Compose Directory | Hosted Services |
|---|---|---|
| `bt03-core` | `deploy/bt03-core/` | Nginx Gateway, React Frontend, Express Backend, CLIP Embedding, Planner, Node Exporter |
| `bt03-data` | `deploy/bt03-data/` | PostgreSQL 16 + pgvector, RabbitMQ, MinIO, AI Workers (`3.1`, `3.2`), Node Exporter |
| `bt03-w1` | `deploy/bt03-w1/` | AI Workers (`1.1`, `1.2`), Node Exporter |
| `bt03-mon` | `deploy/bt03-mon/` | Prometheus, Grafana, Loki, Uptime Kuma, ntfy, Node Exporter |

## 3. Network & Environment Configuration

1. Join all four nodes to your private Tailscale network and record each node's Tailscale IP (`tailscale ip -4`).
2. Clone the repository on each node.
3. Copy each node's `.env.example` to `.env` and populate your actual Tailscale IPs, strong unique passwords, and shared `INTERNAL_API_TOKEN`:

```bash
# Example on bt03-data
cp deploy/bt03-data/.env.example deploy/bt03-data/.env
chmod 600 deploy/bt03-data/.env
nano deploy/bt03-data/.env
```

> **Security**: Set `TAILSCALE_BIND_IP` to each node's Tailscale IP so PostgreSQL (`5432`), RabbitMQ (`5672`/`15672`), MinIO (`9000`/`9001`), Prometheus (`9090`), Grafana (`3000`), and Backend (`3000`) bind exclusively to the private VPN interface rather than public network interfaces.

## 4. GPU Host Setup (ComfyUI)

On GPU hosts supporting `bt03-data` and/or `bt03-w1`:

1. Install ComfyUI and place your Stable Diffusion checkpoints/LoRAs in `models/checkpoints/` and `models/loras/`.
2. Launch ComfyUI listening on the host-to-VM private network adapter IP (never `0.0.0.0` on an untrusted public network):
   ```bash
   python main.py --listen <GPU_HOST_LAN_IP> --port 8188 --lowvram
   ```
3. Set `COMFYUI_HOST_IP=<GPU_HOST_LAN_IP>` and `ENGINE=comfyui` in the worker node's `.env`. (Set `ENGINE=cpu` if no GPU host is available.)

## 5. Recommended Startup Order

Start services in dependency order using the provided helper script:

```bash
chmod +x scripts/linux/deploy-node.sh scripts/linux/healthcheck.sh backup/backup.sh backup/restore.sh

# 1. Data, Queue, Storage & Data-node Workers (on bt03-data)
./scripts/linux/deploy-node.sh bt03-data up

# 2. Core Gateway, Frontend, Backend, CLIP, Planner (on bt03-core)
./scripts/linux/deploy-node.sh bt03-core up

# 3. Dedicated AI Worker Node (on bt03-w1)
./scripts/linux/deploy-node.sh bt03-w1 up

# 4. Monitoring & Alerting Stack (on bt03-mon)
./scripts/linux/deploy-node.sh bt03-mon up
```

## 6. Health Checks, Logs & Restarts

```bash
# Verify gateway & API health on bt03-core
./scripts/linux/healthcheck.sh http://localhost

# View container status
./scripts/linux/deploy-node.sh bt03-core status

# Tail live container logs
./scripts/linux/deploy-node.sh bt03-core logs

# Restart services gracefully
./scripts/linux/deploy-node.sh bt03-core restart

# Stop services safely (preserves persistent volumes)
./scripts/linux/deploy-node.sh bt03-core down
```

## 7. Backup & Restore

Run backups from a host with `pg_dump` (PostgreSQL 16 client) and `mc` (MinIO Client) installed:

```bash
export POSTGRES_HOST=<BT03_DATA_TAILSCALE_IP>
export POSTGRES_USER=warehouse_user
export POSTGRES_PASSWORD=<YOUR_DB_PASSWORD>
export POSTGRES_DB=image_warehouse
export MINIO_ENDPOINT=http://<BT03_DATA_TAILSCALE_IP>:9000
export MINIO_ACCESS_KEY=<YOUR_MINIO_USER>
export MINIO_SECRET_KEY=<YOUR_MINIO_PASSWORD>

./backup/backup.sh
```

Schedule nightly backups via `cron` (`0 2 * * *`). To restore from a dump:

```bash
./backup/restore.sh /backups/smart-image-warehouse/warehouse_db_YYYYMMDD_HHMMSS.dump
```

## 8. Troubleshooting

| Symptom | Check & Resolution |
|---|---|
| Workers remain `OFFLINE` in Admin Console | Verify `INTERNAL_API_TOKEN` matches between `bt03-core` and worker nodes, and verify Tailscale reachability (`ping <CORE_HOST>`). |
| Images fail to load (`/media/*` returns 502) | Verify `DATA_HOST` in `deploy/bt03-core/.env` points to `bt03-data` Tailscale IP and MinIO is listening on port `9000`. |
| Search returns fallback results without CLIP ranking | Check `docker logs siw_clip` on `bt03-core`; OpenCLIP downloads weights on first startup and needs outbound HTTPS access once. |
| RabbitMQ connection refused | Ensure `bt03-data` RabbitMQ container is healthy and `RABBITMQ_USER`, `RABBITMQ_PASSWORD`, and `RABBITMQ_VHOST` match across all nodes. |
