# Public Internet Exposure Guide

Smart Image Warehouse is designed so that **only the Nginx Gateway (`gateway:80`) on `bt03-core`** is exposed publicly. PostgreSQL, RabbitMQ, MinIO, ComfyUI, internal worker endpoints (`/internal/*`), and Prometheus metrics (`/metrics`) remain strictly private.

## Option A: Cloudflare Tunnel (Recommended)

Cloudflare Tunnel provides automatic HTTPS termination and hides your origin IP without opening inbound ports on your firewall or router.

### Quick Test Tunnel

```bash
cloudflared tunnel --url http://localhost:80
```

### Production Named Tunnel

1. Authenticate with Cloudflare:
   ```bash
   cloudflared tunnel login
   cloudflared tunnel create smart-image-warehouse
   ```
2. Copy `gateway/cloudflared.yml.example` to `/etc/cloudflared/config.yml` and set your tunnel UUID, credentials path, and domain hostname.
3. Create the DNS route and install the systemd service:
   ```bash
   cloudflared tunnel route dns smart-image-warehouse images.example.com
   sudo cloudflared service install
   sudo systemctl enable --now cloudflared
   ```
4. Update `deploy/bt03-core/.env`:
   - `CORS_ORIGINS=https://images.example.com`
   - `COOKIE_SECURE=true`

## Option B: Reverse Proxy with TLS (Caddy / Nginx + Let's Encrypt)

If hosting on a VPS with a public IPv4 address and DNS A record pointing to `bt03-core`, terminate TLS in front of the gateway on port `443` and forward `X-Forwarded-Proto: https` and `X-Forwarded-For` headers. Ensure SSE buffering remains disabled (`proxy_buffering off;`) for `/v1/tasks/*/events`.
