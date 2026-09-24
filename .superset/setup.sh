#!/usr/bin/env bash
# Runs when Superset creates a workspace. Idempotent: safe to re-run.
set -euo pipefail
source "$(dirname "$0")/lib.sh"
cd "$WS"

# 1. Copy untracked env files (.env, .env.local, apps/*/.env, ...) from the main checkout.
if [ "$ROOT" != "$WS" ]; then
  find "$ROOT" \( -name node_modules -o -name .git -o -name .next -o -name .superset \) -prune \
    -o -type f \( -name '.env' -o -name '.env.*' \) ! -name '.env.example' -print |
  while IFS= read -r src; do
    rel="${src#"$ROOT"/}"
    git -C "$ROOT" ls-files --error-unmatch -- "$rel" >/dev/null 2>&1 && continue # tracked: already checked out
    if [ -e "$WS/$rel" ]; then
      log "keep existing $rel"
    else
      mkdir -p "$(dirname "$WS/$rel")"
      cp -p "$src" "$WS/$rel"
      log "copied $rel"
    fi
  done
fi
if [ -f .env.example ] && [ ! -f .env ] && [ ! -f .env.local ]; then
  cp .env.example .env.local
  log "no env found; created .env.local from .env.example"
fi

# 2. Reserve a dev-server port for this workspace (used by run.sh).
log "dev server port: $(ensure_port)"

# 3. Install dependencies.
if [ -f package.json ]; then
  if [ -f pnpm-lock.yaml ]; then
    pnpm install --frozen-lockfile
  else
    pnpm install
  fi
else
  log "no package.json yet; skipping pnpm install"
fi

# 4. This workspace's own local Supabase stack (never share the main checkout's database).
#    .env.local copied above points at the main checkout until `pnpm sb start` rewrites it.
if [ -f package.json ] && docker info >/dev/null 2>&1; then
  pnpm sb start && pnpm db:reset
else
  log "docker not running; run 'pnpm sb start && pnpm db:reset' before using the database"
fi

log "setup complete"
