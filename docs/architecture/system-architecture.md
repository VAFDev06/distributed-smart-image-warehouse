# System Architecture — Smart Image Warehouse

Smart Image Warehouse is a distributed full-stack AI creative platform combining semantic CLIP vector retrieval, on-demand and automated background image generation, object storage, and full observability.

## High-Level Component Architecture

```mermaid
flowchart LR
    User["Web Browser (Desktop / Mobile)"] --> Gateway["Nginx Gateway :80"]
    Gateway -->|Static SPA| Frontend["React + Vite + Tailwind"]
    Gateway -->|/v1/* REST & SSE| Backend["Node.js + Express API :3000"]
    Gateway -->|/media/*| MinIO["MinIO S3 Storage :9000"]

    Backend --> PG["PostgreSQL 16 + pgvector :5432"]
    Backend --> RMQ["RabbitMQ Priority Queue :5672"]
    Backend --> CLIP["CLIP Embedding Service :8001"]
    Backend -.->|Optional alerts| Ntfy["ntfy Server :8080"]

    Planner["Background Planner"] -->|Internal API| Backend
    RMQ -->|gen.tasks| Workers["Python AI Workers (1.1, 1.2, 3.1, 3.2)"]
    Workers -->|HTTP Workflow API| ComfyUI["ComfyUI + Stable Diffusion GPU"]
    Workers -->|Presigned PUT| MinIO
    Workers -->|Heartbeat & Completion| Backend
```

## Generation & Semantic Discovery Pipeline

1. **Hybrid Semantic Search (`GET /v1/search`)**:
   - The backend computes a 512-dimensional vector for the user's English query via `embed/main.py` (OpenCLIP ViT-B/32, with deterministic L2-normalized fallback when CPU weights are unavailable).
   - PostgreSQL executes a hybrid ranking combining `pg_trgm` lexical matching (`name_en`, `subject`) and `pgvector` HNSW cosine similarity (`embedding <=> query_vector`).
   - If strong matches exist (text match or cosine similarity >= threshold `0.27`), results return immediately with zero generation latency.
   - If no strong match exists, closest semantically similar assets are returned immediately while a high-priority (`priority=9`) task is created and dispatched to RabbitMQ (`gen.tasks`).
   - The client listens to `GET /v1/tasks/:id/events` (SSE) with automatic polling fallback (`/v1/tasks/:id`). As workers finish rendering, images are uploaded to MinIO, persisted in PostgreSQL with CLIP embeddings, streamed live into the UI, and reused for all future searches.

2. **AI Studio Generation (`POST /v1/generate`)**:
   - Users compose prompts with 1–4 parallel variations, optional negative prompt refinement, and optional deterministic seeds.
   - Jobs execute through the exact same RabbitMQ → Python Worker → ComfyUI → MinIO → PostgreSQL → SSE pipeline.

3. **Distributed 4-Node Linux Topology**:

| Node Identifier | Services | Network Exposure |
|---|---|---|
| `bt03-core` | Nginx Gateway, React Frontend, Express Backend, CLIP Embedding, Planner, Node Exporter | Only Gateway `:80` (via HTTPS tunnel / TLS proxy) is public |
| `bt03-data` | PostgreSQL 16 (`pgvector`), RabbitMQ, MinIO, AI Workers (`3.1`, `3.2`), Node Exporter | Private Tailscale network only |
| `bt03-w1` | AI Workers (`1.1`, `1.2`), Node Exporter | Private Tailscale network only |
| `bt03-mon` | Prometheus, Grafana, Loki, Uptime Kuma, ntfy, Node Exporter | Private Tailscale network only |

## Security Boundaries

- **Gateway isolation**: Nginx explicitly returns `403` on `/internal/*`, `/api/internal/*`, and `/metrics`.
- **Internal worker authentication**: Timing-safe Bearer token verification (`INTERNAL_API_TOKEN`) protects all `/internal/v1/*` endpoints.
- **User sessions**: Server-side opaque tokens hashed with SHA-256 in PostgreSQL `sessions`, delivered via `HttpOnly; SameSite=Lax` cookies.
- **Passwords**: Salted `crypto.scryptSync` (64-byte derived key) verified with `crypto.timingSafeEqual`.
- **Upload protection**: Strict file size limit (5 MB default) and magic-byte header verification (JPEG, PNG, WebP).
- **Private assets**: Non-public user uploads require matching `owner_id` and are excluded from public discovery and search queries.
