#!/usr/bin/env bash
# Superset "Run" button: start the Next.js dev server on this workspace's port.
set -euo pipefail
source "$(dirname "$0")/lib.sh"
cd "$WS"

if [ ! -f package.json ]; then
  log "no package.json yet; nothing to run"
  exit 1
fi

PORT="$(ensure_port)"
export PORT
log "starting dev server at http://localhost:$PORT"
exec pnpm dev --port "$PORT"
