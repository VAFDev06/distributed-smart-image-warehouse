#!/usr/bin/env bash
# Smart Image Warehouse — Distributed Linux Node Deployment Helper
# Usage: ./scripts/linux/deploy-node.sh <bt03-core|bt03-data|bt03-w1|bt03-mon> <up|down|restart|status|logs|validate>

set -euo pipefail

NODE="${1:-}"
ACTION="${2:-status}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"

usage() {
    echo "Usage: $0 <bt03-core|bt03-data|bt03-w1|bt03-mon> <up|down|restart|status|logs|validate>"
    exit 1
}

if [[ ! "$NODE" =~ ^(bt03-core|bt03-data|bt03-w1|bt03-mon)$ ]]; then
    echo "[ERROR] Invalid or missing node name: '${NODE}'"
    usage
fi

NODE_DIR="${REPO_ROOT}/deploy/${NODE}"
ENV_FILE="${NODE_DIR}/.env"

if ! command -v docker >/dev/null 2>&1; then
    echo "[ERROR] Docker is not installed. Install Docker Engine and the Compose plugin first."
    exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
    echo "[ERROR] Docker Compose v2 plugin ('docker compose') is required."
    exit 1
fi

if [[ ! -f "${ENV_FILE}" ]]; then
    echo "[ERROR] Missing ${ENV_FILE}."
    echo "        Copy ${NODE_DIR}/.env.example to ${ENV_FILE} and configure your private network IPs and secrets."
    exit 1
fi

cd "${NODE_DIR}"

case "${ACTION}" in
    validate)
        echo "[INFO] Validating Compose configuration for ${NODE}..."
        docker compose --env-file "${ENV_FILE}" config -q
        echo "[OK] Configuration valid."
        ;;
    up)
        echo "[INFO] Validating and starting services on ${NODE}..."
        docker compose --env-file "${ENV_FILE}" config -q
        docker compose --env-file "${ENV_FILE}" up -d --build
        docker compose --env-file "${ENV_FILE}" ps
        ;;
    down)
        echo "[INFO] Stopping services on ${NODE} (preserving persistent volumes)..."
        docker compose --env-file "${ENV_FILE}" down
        ;;
    restart)
        echo "[INFO] Restarting services on ${NODE}..."
        docker compose --env-file "${ENV_FILE}" restart
        docker compose --env-file "${ENV_FILE}" ps
        ;;
    status)
        docker compose --env-file "${ENV_FILE}" ps
        ;;
    logs)
        docker compose --env-file "${ENV_FILE}" logs -f --tail=100
        ;;
    *)
        echo "[ERROR] Unsupported action: '${ACTION}'"
        usage
        ;;
esac
