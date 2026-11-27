#!/usr/bin/env bash
# Smart Image Warehouse — Health Verification Script
# Usage: ./scripts/linux/healthcheck.sh [http://localhost]

set -euo pipefail

BASE_URL="${1:-http://localhost}"

echo "Checking Smart Image Warehouse at ${BASE_URL}..."

if curl -fsS --max-time 5 "${BASE_URL}/healthz" >/tmp/siw_health.json; then
    echo "[OK] /healthz:"
    cat /tmp/siw_health.json
    echo ""
    rm -f /tmp/siw_health.json
else
    echo "[FAIL] /healthz is unreachable at ${BASE_URL}/healthz"
    exit 1
fi

if curl -fsS --max-time 5 "${BASE_URL}/v1/stats" >/dev/null; then
    echo "[OK] /v1/stats responding"
else
    echo "[FAIL] /v1/stats failed"
    exit 1
fi

echo "Health verification complete."
