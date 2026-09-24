#!/usr/bin/env bash
# Shared helpers for Superset lifecycle scripts. Sourced, not executed.
# Must stay compatible with macOS bash 3.2 (no mapfile / associative arrays).

WS="${SUPERSET_WORKSPACE_PATH:-$(git rev-parse --show-toplevel)}"
ROOT="${SUPERSET_ROOT_PATH:-$WS}"
WS_NAME="${SUPERSET_WORKSPACE_NAME:-$(basename "$WS")}"
PORT_FILE="$WS/.superset/.port"

# Workspace dev servers live in this range; 3000 stays free for the main checkout.
PORT_MIN=3100
PORT_MAX=3999

log() { printf '[superset] %s\n' "$*"; }

port_listening() {
  lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
}

# PIDs listening on the port whose working directory is inside this workspace.
ws_listeners() {
  local pid cwd
  for pid in $(lsof -nP -t -iTCP:"$1" -sTCP:LISTEN 2>/dev/null); do
    cwd="$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p')"
    case "$cwd" in "$WS"|"$WS"/*) echo "$pid" ;; esac
  done
}

# True if another worktree of this repo has already reserved the port.
port_claimed_elsewhere() {
  local port="$1" wt
  while IFS= read -r wt; do
    [ "$wt" = "$WS" ] && continue
    [ -f "$wt/.superset/.port" ] && [ "$(cat "$wt/.superset/.port")" = "$port" ] && return 0
  done <<EOF
$(git -C "$ROOT" worktree list --porcelain 2>/dev/null | sed -n 's/^worktree //p')
EOF
  return 1
}

# Reuse the workspace's reserved port if still usable; otherwise pick a free one,
# starting from a hash of the workspace name so the port is stable per workspace.
ensure_port() {
  local port span start i
  if [ -f "$PORT_FILE" ]; then
    port="$(cat "$PORT_FILE")"
    if ! port_claimed_elsewhere "$port" && { ! port_listening "$port" || [ -n "$(ws_listeners "$port")" ]; }; then
      echo "$port"; return 0
    fi
  fi
  span=$((PORT_MAX - PORT_MIN + 1))
  start=$(( $(printf '%s' "$WS_NAME" | cksum | cut -d' ' -f1) % span ))
  for ((i = 0; i < span; i++)); do
    port=$((PORT_MIN + (start + i) % span))
    if ! port_listening "$port" && ! port_claimed_elsewhere "$port"; then
      echo "$port" > "$PORT_FILE"
      echo "$port"; return 0
    fi
  done
  log "no free port in $PORT_MIN-$PORT_MAX" >&2
  return 1
}
