# Smart Image Warehouse

**AI-Powered Image Generation, Semantic Discovery & Intelligent Asset Management**

Smart Image Warehouse is a full-stack SaaS-style AI image platform that unifies CLIP-based semantic image search, on-demand distributed Stable Diffusion generation, centralized S3-compatible object storage, personal asset libraries, and operational observability.

---

## 1. Product Overview

Traditional digital asset libraries return empty results when a visual concept does not yet exist. Smart Image Warehouse bridges asset discovery and AI generation into one seamless workflow:

- **Instant Hybrid Discovery**: Queries combine lexical matching (`pg_trgm`) and 512-dimensional CLIP vector similarity (`pgvector`) to surface relevant assets immediately.
- **Zero Dead-End Search**: When no strong match exists in the warehouse, the platform shows semantically similar results immediately while dispatching a high-priority generation task to distributed AI workers and streaming newly created images live over Server-Sent Events (SSE).
- **Automatic Reuse**: Every generated asset is stored in MinIO, indexed in PostgreSQL with CLIP embeddings, and immediately reusable in future searches.
- **Personal Asset Workspace**: Authenticated users can bookmark warehouse assets, upload their own images (private or public), organize custom collections, and manage active sessions.

---

## 2. Features

- **Discover Homepage (`/`)**: Intelligent semantic search bar with keyboard shortcut (`/`), recent search history, popular categories, featured highlights, recent additions, and live warehouse telemetry.
- **Explore Gallery (`/explore`)**: Responsive image grid displaying 50 newest assets per page by default, with category filters, format filters (`JPG`, `PNG`, `WebP`), sorting, density toggle, and pagination.
- **Smart Semantic Search (`/search`)**: Natural-language and English name search using CLIP embeddings, automatic background generation on cache miss, real-time SSE updates with polling fallback, and search pagination.
- **AI Studio (`/studio`)**: Dedicated prompt composer with input validation, parallel variations (`1–4` worker jobs), optional negative prompt refinement, deterministic seed support, live render queue, and retry actions.
- **My Library (`/library`)**: Personal asset management with Saved / Uploads / Studio Renders filters, custom Collections, validated image upload (magic-byte verified, 5 MB cap, private-by-default), bulk selection, and delete confirmations.
- **Image Details (`/images/:id`)**: High-clarity inspection stage with Studio/Dark/Checkerboard backdrop toggle, full generation metadata (model, dimensions, render latency, seed, copyable prompt), download, save to collection, and CLIP-powered visually similar recommendations.
- **Activity & Generation History (`/activity`)**: Filterable task monitor (`All`, `Processing`, `Queued`, `Completed`, `Failed`), job progress counters, output previews, and one-click retry.
- **Account & Settings (`/settings`)**: Profile management, Light/Dark/System theme persistence, password updates with automatic revocation of other sessions, and active session management.
- **Administration Console (`/admin`)**: Strictly restricted to `admin` accounts. Monitors PostgreSQL, RabbitMQ queue depth, MinIO storage, CLIP service status, distributed AI worker telemetry (node, VRAM, heartbeats), generation stats, and live operational logs.

---

## 3. Screenshots

No pre-baked or placeholder screenshots are bundled in this repository. Once running locally (`http://localhost` via Docker or `http://localhost:5173` via Vite dev server), you can inspect or capture live views across:

- **Discover & Explore**: Light and dark theme galleries with hover quick actions.
- **Smart Search Live Stream**: Side-by-side similar assets + live SSE generation progress banner.
- **AI Studio**: Split prompt composer and real-time variation output canvas.
- **My Library & Collections**: Personal uploads, collection folders, and bulk selection controls.
- **Administration Console**: Fleet telemetry table and structured operational log viewer.

---

## 4. Architecture Diagram

```mermaid
flowchart LR
    Client["Web Client (React + Vite + Tailwind)"] --> Gateway["Nginx Gateway (:80)"]
    Gateway -->|"/" SPA| Frontend["Frontend Container"]
    Gateway -->|"/v1/* REST & SSE"| Backend["Node.js + Express API (:3000)"]
    Gateway -->|"/media/*"| MinIO["MinIO S3 Object Storage (:9000)"]

    Backend --> PG["PostgreSQL 16 + pgvector (:5432)"]
    Backend --> RMQ["RabbitMQ Priority Queue (:5672)"]
    Backend --> CLIP["OpenCLIP ViT-B/32 Service (:8001)"]
    Backend -.->|Optional push alerts| Ntfy["ntfy (:8080)"]

    Planner["Background Topic Planner"] -->|"POST /internal/v1/planner/enqueue"| Backend
    RMQ -->|"gen.tasks (priority 1..10)"| Workers["Python AI Workers (1.1, 1.2, 3.1, 3.2)"]
    Workers -->|Workflow API| ComfyUI["ComfyUI + Stable Diffusion"]
    Workers -->|Presigned PUT| MinIO
    Workers -->|"Heartbeat / Claim / Complete"| Backend
```

See [docs/architecture/system-architecture.md](docs/architecture/system-architecture.md) for deep technical details.

---

## 5. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, React Router 6, Tailwind CSS 3, Lucide Icons |
| Backend API | Node.js 20 (ESM), Express 4, Multer 2, Server-Sent Events (SSE) |
| Database & Vector Search | PostgreSQL 16, `pgvector` (HNSW cosine index), `pg_trgm` |
| Message Broker | RabbitMQ 3.13 (priority queue `gen.tasks` + dead-letter queue `gen.dead`) |
| Object Storage | MinIO (S3-compatible buckets: `images`, `thumbs`) |
| Semantic Embeddings | Python 3.11, FastAPI, OpenCLIP `ViT-B/32` (512-d vectors) |
| AI Orchestration & Workers | Node.js Planner + Python Workers (`pika`, `Pillow`, `prometheus-client`) |
| Image Generation Engine | ComfyUI + Stable Diffusion (`SD 1.5 + LCM + Claymation LoRA`, `SD-Turbo`, `SDXS-512`) with CPU fallback |
| Gateway & Networking | Nginx (template-driven reverse proxy), Tailscale private mesh, optional Cloudflare Tunnel |
| Observability | Prometheus, Grafana, Loki, Grafana Alloy, Uptime Kuma, ntfy |

---

## 6. Project Structure

```text
.
├── frontend/                   # React + Vite + Tailwind SaaS web application
│   ├── src/
│   │   ├── api/                # REST & SSE API client
│   │   ├── components/         # Reusable design system (ui/), layout/, gallery/
│   │   ├── context/            # AuthContext, ThemeContext, ToastContext
│   │   └── pages/              # Discover, Explore, Search, Studio, Library, Detail, Activity, Settings, Admin, Auth
│   ├── Dockerfile
│   └── nginx.conf
├── backend/                    # Node.js + Express REST & SSE backend
│   ├── src/
│   │   ├── db/                 # PostgreSQL pool, schema.sql, migrations/, migrate.js
│   │   ├── middleware/         # Session auth, security headers, rate limiting, error handling
│   │   ├── queue/              # RabbitMQ priority publisher & queue metrics
│   │   ├── routes/             # publicApi, authApi, libraryApi, adminApi, internalApi, health
│   │   ├── services/           # auth, image, search, task, worker, library, embedding, promptEnricher, ntfy
│   │   ├── storage/            # MinIO S3 client & presigned upload URLs
│   │   ├── utils/              # Structured logger ring buffer & input/magic-byte validation
│   │   ├── config.js
│   │   └── server.js
│   └── Dockerfile
├── embed/                      # FastAPI OpenCLIP ViT-B/32 embedding microservice
├── planner/                    # Automated background topic planner service
├── worker/                     # Distributed Python AI worker (ComfyUI + CPU fallback)
│   ├── bt03_worker/
│   └── workflows/
├── gateway/                    # Public Nginx reverse proxy (blocks /internal/* & /metrics)
├── monitoring/                 # Prometheus, Grafana dashboards, Loki, Alloy, ntfy configs
├── deploy/                     # 4-node Linux Docker Compose configs & .env.example templates
│   ├── bt03-core/
│   ├── bt03-data/
│   ├── bt03-w1/
│   └── bt03-mon/
├── backup/                     # PostgreSQL + MinIO backup.sh and restore.sh scripts
├── scripts/
│   ├── windows/                # start.bat, stop.bat, status.bat
│   ├── linux/                  # deploy-node.sh, healthcheck.sh
│   ├── seed_images.js
│   ├── simulate_workers.js
│   ├── enqueue_1000.js
│   └── test_suite.js
├── tests/                      # Automated Node.js unit/API tests and Python worker tests
├── docs/                       # Architecture, REST API, and deployment guides
├── docker-compose.yml          # Single-host local / all-in-one Docker stack
├── .env.example
└── .gitignore
```

---

## 7. Prerequisites

### Local Docker Stack (Windows / macOS / Linux)
- Docker Engine 24+ (or Docker Desktop) with Docker Compose Plugin v2 (`docker compose`)
- At least 4 GB RAM (8 GB+ recommended when running OpenCLIP weights)

### Native Development / Testing
- Node.js 20+ and npm 10+
- Python 3.11+ with `Pillow` (for worker unit tests)
- PostgreSQL 16 with `pgvector` and `pg_trgm`, RabbitMQ, and MinIO (or run them via Docker)

---

## 8. Installation

```bash
# Clone the repository
git clone https://github.com/VAFDev06/distributed-smart-image-warehouse.git
cd distributed-smart-image-warehouse

# Install Node.js dependencies (optional for native dev/testing)
npm --prefix backend install
npm --prefix frontend install
```

---

## 9. Environment Configuration

Copy the environment template and replace all placeholder secrets before starting:

```bash
cp .env.example .env
```

Key variables in `.env`:

| Variable | Description |
|---|---|
| `INTERNAL_API_TOKEN` | Shared secret authenticating workers and planner against `/internal/v1/*` |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | PostgreSQL 16 credentials |
| `RABBITMQ_USER`, `RABBITMQ_PASSWORD`, `RABBITMQ_VHOST` | RabbitMQ credentials and vhost |
| `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD` | MinIO object storage credentials |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Optional initial administrator account created automatically on startup |
| `CORS_ORIGINS` | Allowed frontend origin(s), e.g. `https://images.example.com` |
| `COOKIE_SECURE` | Set `true` when serving over HTTPS |
| `WORKER_ENGINE` | `cpu` (standalone local dev) or `comfyui` (GPU host) |
| `COMFYUI_HOST` | ComfyUI API endpoint reachable from worker containers |

Never commit `.env` files to Git.

---

## 10. Local Development

Run the frontend and backend with hot reload while infrastructure services run in Docker:

```bash
# Start backing services only
docker compose up -d postgres rabbitmq minio clip_service

# Run database migrations
npm run migrate

# Terminal 1: Backend API on http://localhost:3000
npm run dev:backend

# Terminal 2: Frontend Vite dev server on http://localhost:5173
npm run dev:frontend
```

---

## 11. Docker Deployment (All-in-One & Windows Quick Start)

### Windows Quick Start

From Command Prompt or PowerShell in the repository root:

```cmd
scripts\windows\start.bat
```

- `scripts\windows\start.bat` validates Docker, Docker Engine, and Docker Compose, prompts before creating `.env` from `.env.example`, runs `docker compose config -q`, starts the local stack, and prints status.
- `scripts\windows\status.bat` inspects running containers and probes `/healthz`.
- `scripts\windows\stop.bat` runs `docker compose down` safely **without `-v`**, preserving all persistent data volumes.

### Linux / macOS Single-Host Docker Compose

```bash
cp .env.example .env
# Edit .env with strong passwords/tokens
docker compose config -q
docker compose up -d --build

# Optional: include Prometheus, Grafana, and ntfy locally
docker compose --profile monitoring up -d
```

Open `http://localhost` once containers are healthy.

---

## 12. Distributed Linux Deployment

The production topology separates responsibilities across four Ubuntu Server nodes over a private Tailscale VPN:

| Node | Responsibility |
|---|---|
| `bt03-core` | Public Nginx Gateway, React Frontend, Express Backend, CLIP Embedding, Planner |
| `bt03-data` | PostgreSQL 16 + pgvector, RabbitMQ, MinIO, AI Workers (`3.1`, `3.2`) |
| `bt03-w1` | Dedicated AI Workers (`1.1`, `1.2`) |
| `bt03-mon` | Prometheus, Grafana, Loki, Uptime Kuma, ntfy |

Use `./scripts/linux/deploy-node.sh <node> up` on each host after configuring `deploy/<node>/.env` from `.env.example`.

Full step-by-step instructions (prerequisites, Tailscale setup, ComfyUI GPU host configuration, firewall rules, public Cloudflare Tunnel exposure, and recovery) are in:
- [docs/deployment/linux-distributed.md](docs/deployment/linux-distributed.md)
- [docs/deployment/public-access.md](docs/deployment/public-access.md)

---

## 13. AI Generation Workflow

```mermaid
sequenceDiagram
    participant User as Web Client
    participant API as Express Backend
    participant RMQ as RabbitMQ (gen.tasks)
    participant Worker as Python AI Worker
    participant Comfy as ComfyUI / CPU Engine
    participant MinIO as MinIO S3
    participant PG as PostgreSQL + pgvector

    User->>API: POST /v1/generate or GET /v1/search (cache miss)
    API->>PG: Create task + 1..4 jobs (priority=9)
    API->>RMQ: Publish job payloads
    API-->>User: task_id (+ closest similar assets on search)
    User->>API: GET /v1/tasks/{id}/events (SSE)
    RMQ->>Worker: Deliver job (prefetch=1)
    Worker->>API: POST /internal/v1/jobs/{id}/claim
    API-->>User: SSE event: job_started
    Worker->>Comfy: Render image (512x512 -> 256x256 + 128x128 thumb)
    Worker->>API: POST /internal/v1/jobs/{id}/upload-url
    Worker->>MinIO: HTTP PUT master & thumbnail via presigned URL
    Worker->>API: POST /internal/v1/jobs/{id}/complete
    API->>PG: Compute CLIP embedding & save image metadata
    API-->>User: SSE event: image_completed / task_completed
```

---

## 14. Intelligent Search

Smart Image Warehouse preserves hybrid semantic retrieval via `GET /v1/search`:

1. Computes a normalized 512-d text vector using the CLIP embedding service (`embed/main.py`).
2. Ranks public assets (plus the signed-in user's private assets) by combining PostgreSQL `pg_trgm` lexical matching and `pgvector` HNSW cosine similarity.
3. **Strong match found**: Returns matching assets immediately.
4. **No strong match found**: Returns the closest semantically similar assets immediately (preventing empty dead-end search screens), automatically creates a deduplicated priority-9 generation task, streams progress and newly created images live over SSE, saves them into the warehouse, and serves them instantly on subsequent searches.

---

## 15. API Documentation

All legacy public endpoints remain backward-compatible:
- `GET /v1/images`, `GET /v1/images/:id`, `GET /v1/search`, `GET /v1/tasks/:id`, `GET /v1/tasks/:id/events`, `GET /v1/stats`, `GET /healthz`, `GET /metrics`.

Additional v2 endpoints cover `/v1/categories`, `/v1/images/:id/similar`, `/v1/generate`, `/v1/tasks`, `/v1/tasks/:id/retry`, `/v1/auth/*`, `/v1/library/*`, and `/v1/admin/*`.

Full endpoint reference: [docs/api/rest-api.md](docs/api/rest-api.md).

---

## 16. Database Information

- **Engine**: PostgreSQL 16 with extensions `uuid-ossp`, `pg_trgm`, and `vector` (`pgvector`).
- **Core Tables**: `users`, `sessions`, `workers`, `tasks`, `images`, `jobs`, `collections`, `user_saved_images`, `schema_migrations`, plus view `v_stats`.
- **Indexes**: HNSW cosine index on `images.embedding`, GIN trigram indexes on `name_en` and `subject`, composite descending pagination index on `(created_at DESC, id DESC)`, and filtered active-task deduplication index.
- **Migrations**:
  - Run `npm run migrate` (or automatically executed on backend startup).
  - Ordered SQL migrations live in `backend/src/db/migrations/` alongside documented rollback scripts (e.g. `001_smart_warehouse_v2.rollback.sql`).

---

## 17. Monitoring

- **Prometheus (`monitoring/prometheus/prometheus.yml`)**: Scrapes backend `/metrics`, worker Prometheus exporters (`9201`/`9202`), RabbitMQ metrics (`15692`), and `node_exporter` (`9100`) across all nodes.
- **Alert Rules (`monitoring/prometheus/alert_rules.yml`)**: Alerts on offline workers, high RabbitMQ backlog, and low GPU VRAM.
- **Grafana (`monitoring/grafana/`)**: Provisioned Prometheus & Loki datasources and the `Smart Image Warehouse Overview` dashboard.
- **Loki & Alloy (`monitoring/loki/`, `monitoring/alloy/`)**: Collects structured JSON container logs.
- **Admin Console (`/admin`)**: Built-in web operations console for authorized administrators.

---

## 18. Testing

Run the automated test suites:

```bash
# Backend unit, validation, security & Express API contract tests
npm test

# Python worker generation, postprocessing & ComfyUI workflow unit tests
python -m unittest discover -s tests -p "*_test.py" -v

# Frontend production bundle check
npm run build:frontend

# End-to-end integration tests (requires running backend + PostgreSQL + RabbitMQ + MinIO)
BACKEND_URL=http://localhost:3000 npm run test:integration
```

---

## 19. Troubleshooting

- **Containers fail to start**: Run `docker compose config` to verify `.env` variables and `docker compose logs <service>` to inspect startup output.
- **Workers stay OFFLINE**: Confirm `INTERNAL_API_TOKEN` matches between `backend` and worker containers and verify RabbitMQ connectivity.
- **Slow first startup on `clip_service`**: OpenCLIP downloads `ViT-B-32` weights on first boot; until ready, deterministic fallback embeddings keep the API responsive.
- **Admin Console returns 403 / locked**: Sign in with the account configured via `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`.

---

## 20. Security

- **Gateway isolation**: Nginx blocks `/internal/*`, `/api/internal/*`, and `/metrics` with HTTP `403`.
- **Authentication & Sessions**: Salted `scrypt` password hashing with timing-safe verification; SHA-256 hashed server-side session tokens stored in PostgreSQL and transmitted in `HttpOnly; SameSite=Lax` cookies.
- **Rate Limiting & Headers**: Per-IP rate limiting on public, auth, generation, and upload routes; defensive HTTP headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS on HTTPS).
- **Upload Validation**: Enforced size limits (5 MB default) and magic-byte inspection for JPEG, PNG, and WebP.
- **Network Exposure**: Bind PostgreSQL, RabbitMQ, MinIO, ComfyUI, and monitoring ports strictly to localhost or private Tailscale interfaces — expose only the public Nginx Gateway over TLS.

---

## 21. Backup and Recovery

Use the scripts in `backup/` with credentials supplied via environment variables:

```bash
# Backup PostgreSQL (custom compressed dump) and mirror MinIO buckets
./backup/backup.sh

# Restore database dump and MinIO buckets
./backup/restore.sh /backups/smart-image-warehouse/warehouse_db_YYYYMMDD_HHMMSS.dump
```

Always stop containers with `docker compose down` (never `docker compose down -v`) to preserve persistent volumes.

---

## 22. License

Copyright &copy; Smart Image Warehouse. Add a `LICENSE` file matching your chosen open-source or commercial distribution terms before publishing.
