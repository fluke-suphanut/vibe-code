#!/usr/bin/env bash
# Runs when Superset deletes a workspace: stop the dev server started by run.sh
# and release the reserved port.
set -uo pipefail
source "$(dirname "$0")/lib.sh"

if [ -f "$PORT_FILE" ]; then
  port="$(cat "$PORT_FILE")"
  for pid in $(ws_listeners "$port"); do
    # Stop the listener and its pnpm/node parents (pnpm -> next dev -> next-server),
    # stopping at the first process that isn't node/pnpm (e.g. the terminal shell).
    victims=""
    p="$pid"
    while [ -n "$p" ] && [ "$p" -gt 1 ]; do
      case "$(ps -o command= -p "$p")" in
        *node*|*pnpm*|next-server*) victims="$victims $p" ;;
        *) break ;;
      esac
      p="$(ps -o ppid= -p "$p" | tr -d ' ')"
    done
    kill -TERM $victims 2>/dev/null
    log "stopped dev server on port $port (pids:$victims)"
  done
  rm -f "$PORT_FILE"
fi

# Stop and delete this workspace's Supabase containers and volumes.
if [ -f "$WS/.supabase-local.json" ]; then
  (cd "$WS" && node scripts/sb.mjs stop --no-backup) || log "could not stop Supabase stack"
fi

log "teardown complete"
