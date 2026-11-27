# REST & Real-Time API Reference

Base URL: `/v1` (also aliased under `/api/v1`).

## Health & Observability

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/healthz` | Public | Returns API uptime, PostgreSQL health, and RabbitMQ queue counts |
| `GET` | `/metrics` | Internal only (blocked at Gateway) | Prometheus exposition metrics (`siw_*` and compatible `bt03_*` gauges) |

## Public Discovery, Search & Generation

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/v1/images` | Paginated public gallery (default `page=1`, `page_size=50`, newest first). Supports `category`, `sort` (`newest`, `oldest`, `fastest`, `name`), `ext` (`jpg`, `png`, `webp`), `q`. |
| `GET` | `/v1/images/:id` | Full image metadata plus top 8 semantically related assets via CLIP `pgvector`. |
| `GET` | `/v1/images/:id/similar` | Visually/semantically similar assets (`limit`, max 24). |
| `GET` | `/v1/categories` | Live category counts across public warehouse assets. |
| `GET` | `/v1/search` | Hybrid semantic search (`q`, `page`, `page_size`). Automatically triggers a high-priority generation task when no strong match exists. |
| `POST` | `/v1/generate` | Submit an AI Studio generation task (`{ prompt, variations?: 1..4, negative_prompt?, seed? }`). Rate-limited. |
| `GET` | `/v1/tasks` | List recent generation tasks (`status`, `kind`, `mine`, `page`, `page_size`). |
| `GET` | `/v1/tasks/:id` | Inspect task status, worker jobs, and generated images. |
| `POST` | `/v1/tasks/:id/retry` | Re-queue a failed or completed task. |
| `GET` | `/v1/tasks/:id/events` | Server-Sent Events (SSE) stream emitting `connected`, `job_started`, `image_completed`, `task_completed`, `job_failed`, `task_failed`. |
| `GET` | `/v1/stats` | Public-safe warehouse summary (total assets, active engines, average latency; hides private VM/node metadata). |

## Authentication & Account Management

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/v1/auth/register` | Public | Create user account (`email`, `password`, `display_name`) and issue session cookie. |
| `POST` | `/v1/auth/login` | Public | Authenticate user and issue session cookie. |
| `POST` | `/v1/auth/logout` | Optional | Revoke current session and clear cookie. |
| `GET` | `/v1/auth/me` | Optional | Return `{ user }` or `{ user: null }`. |
| `PATCH` | `/v1/auth/profile` | Auth | Update `display_name` and `theme` (`light`, `dark`, `system`). |
| `POST` | `/v1/auth/change-password` | Auth | Verify current password, update hash, and revoke other sessions. |
| `GET` | `/v1/auth/sessions` | Auth | List active user sessions. |
| `DELETE` | `/v1/auth/sessions/:id` | Auth | Revoke a specific session. |
| `POST` | `/v1/auth/sessions/revoke-others` | Auth | Sign out all sessions except the current one. |

## Personal Library & Collections (Authenticated)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/v1/library/images` | List user's saved, generated, and uploaded assets (`filter`, `collection_id`, `q`, `sort`, `page`, `page_size`). |
| `POST` | `/v1/library/save/:imageId` | Bookmark a warehouse asset (optionally into `collection_id`). |
| `DELETE` | `/v1/library/save/:imageId` | Remove bookmark from library. |
| `POST` | `/v1/library/upload` | Multipart upload (`file`, `subject`, `description?`, `category?`, `is_public?`). Magic-byte validated (JPG/PNG/WebP, max 5 MB). |
| `DELETE` | `/v1/library/images/:id` | Delete owned uploaded asset or remove bookmark (strict ownership check). |
| `POST` | `/v1/library/images/bulk-delete` | Bulk delete/remove (`{ image_ids: string[] }`). |
| `GET` | `/v1/library/collections` | List user's collections with asset counts. |
| `POST` | `/v1/library/collections` | Create a collection (`{ name, description? }`). |
| `DELETE` | `/v1/library/collections/:id` | Delete a collection owned by the user. |

## Administration (Admin Role Only)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/v1/admin/overview` | Live health of PostgreSQL, RabbitMQ, MinIO, CLIP, storage stats, task metrics, and worker telemetry. |
| `GET` | `/v1/admin/workers` | Full worker fleet telemetry (VM node, VRAM, RAM, heartbeats, generation averages). |
| `GET` | `/v1/admin/tasks` | System-wide task listing. |
| `GET` | `/v1/admin/logs` | Recent structured operational logs (`limit`, `level`). |

## Internal Worker & Planner Endpoints (Private Network + `INTERNAL_API_TOKEN`)

Blocked by Nginx Gateway (`403`); accessible only from private infrastructure nodes:

- `POST /internal/v1/workers/heartbeat`
- `POST /internal/v1/jobs/:id/claim`
- `POST /internal/v1/jobs/:id/upload-url`
- `POST /internal/v1/jobs/:id/complete`
- `POST /internal/v1/jobs/:id/fail`
- `POST /internal/v1/planner/enqueue`
