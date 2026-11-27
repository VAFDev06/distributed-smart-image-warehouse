#!/usr/bin/env bash
# Smart Image Warehouse — Automated Backup Script (PostgreSQL + MinIO Object Storage)
# Required env vars: POSTGRES_HOST, POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB,
#                    MINIO_ENDPOINT, MINIO_ACCESS_KEY, MINIO_SECRET_KEY

set -euo pipefail

: "${POSTGRES_HOST:?Set POSTGRES_HOST (e.g. bt03-data)}"
: "${POSTGRES_USER:?Set POSTGRES_USER}"
: "${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD}"
: "${POSTGRES_DB:?Set POSTGRES_DB}"
: "${MINIO_ENDPOINT:?Set MINIO_ENDPOINT (e.g. http://bt03-data:9000)}"
: "${MINIO_ACCESS_KEY:?Set MINIO_ACCESS_KEY}"
: "${MINIO_SECRET_KEY:?Set MINIO_SECRET_KEY}"

DATE="$(date +%Y%m%d_%H%M%S)"
BACKUP_DIR="${BACKUP_DIR:-/backups/smart-image-warehouse}"
KEEP_DAYS="${KEEP_DAYS:-7}"

echo "[$(date -Iseconds)] Starting Smart Image Warehouse backup..."
mkdir -p "${BACKUP_DIR}/minio/images" "${BACKUP_DIR}/minio/thumbs"

# 1. PostgreSQL dump (custom compressed format preserving pgvector embeddings & schemas)
DUMP_PATH="${BACKUP_DIR}/warehouse_db_${DATE}.dump"
echo "[1/3] Dumping PostgreSQL database '${POSTGRES_DB}'..."
PGPASSWORD="${POSTGRES_PASSWORD}" pg_dump \
    -h "${POSTGRES_HOST}" \
    -U "${POSTGRES_USER}" \
    -d "${POSTGRES_DB}" \
    -Fc > "${DUMP_PATH}"

# 2. Mirror MinIO buckets (images + thumbnails)
echo "[2/3] Mirroring MinIO buckets..."
mc alias set warehouse_minio "${MINIO_ENDPOINT}" "${MINIO_ACCESS_KEY}" "${MINIO_SECRET_KEY}" >/dev/null
mc mirror --overwrite warehouse_minio/images "${BACKUP_DIR}/minio/images"
mc mirror --overwrite warehouse_minio/thumbs "${BACKUP_DIR}/minio/thumbs"

# 3. Prune expired database dumps
echo "[3/3] Pruning database dumps older than ${KEEP_DAYS} days..."
find "${BACKUP_DIR}" -maxdepth 1 -name "warehouse_db_*.dump" -mtime "+${KEEP_DAYS}" -delete

echo "[$(date -Iseconds)] Backup completed successfully: ${DUMP_PATH}"
