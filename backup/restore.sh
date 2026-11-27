#!/usr/bin/env bash
# Smart Image Warehouse — Disaster Recovery Restore Script (PostgreSQL + MinIO)
# Usage: ./backup/restore.sh <path_to_warehouse_db_dump>

set -euo pipefail

if [[ -z "${1:-}" ]]; then
    echo "Usage: $0 <path_to_dump_file>"
    exit 1
fi

DUMP_FILE="$1"
if [[ ! -f "${DUMP_FILE}" ]]; then
    echo "[ERROR] Dump file not found: ${DUMP_FILE}"
    exit 1
fi

: "${POSTGRES_HOST:?Set POSTGRES_HOST}"
: "${POSTGRES_USER:?Set POSTGRES_USER}"
: "${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD}"
: "${POSTGRES_DB:?Set POSTGRES_DB}"

BACKUP_DIR="${BACKUP_DIR:-$(dirname "${DUMP_FILE}")}"

echo "[$(date -Iseconds)] Restoring PostgreSQL database '${POSTGRES_DB}' from ${DUMP_FILE}..."
PGPASSWORD="${POSTGRES_PASSWORD}" pg_restore \
    -h "${POSTGRES_HOST}" \
    -U "${POSTGRES_USER}" \
    -d "${POSTGRES_DB}" \
    --clean --if-exists "${DUMP_FILE}"
echo "[OK] PostgreSQL restore finished."

if [[ -d "${BACKUP_DIR}/minio" ]]; then
    : "${MINIO_ENDPOINT:?Set MINIO_ENDPOINT to restore object storage}"
    : "${MINIO_ACCESS_KEY:?Set MINIO_ACCESS_KEY}"
    : "${MINIO_SECRET_KEY:?Set MINIO_SECRET_KEY}"
    echo "[$(date -Iseconds)] Restoring MinIO buckets from ${BACKUP_DIR}/minio..."
    mc alias set warehouse_minio "${MINIO_ENDPOINT}" "${MINIO_ACCESS_KEY}" "${MINIO_SECRET_KEY}" >/dev/null
    mc mirror --overwrite "${BACKUP_DIR}/minio/images" warehouse_minio/images
    mc mirror --overwrite "${BACKUP_DIR}/minio/thumbs" warehouse_minio/thumbs
    echo "[OK] MinIO object storage restore finished."
fi

echo "[$(date -Iseconds)] Full restore complete."
