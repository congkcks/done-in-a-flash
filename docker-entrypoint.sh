#!/bin/sh
set -eu

export PORT="${PORT:-10000}"
export HOST="${HOST:-0.0.0.0}"
export BACKEND_PORT="${BACKEND_PORT:-4000}"
export BACKEND_INTERNAL_URL="${BACKEND_INTERNAL_URL:-http://127.0.0.1:${BACKEND_PORT}}"

node /app/backend/dist/main.js &
BACKEND_PID=$!

node /app/.output/server/index.mjs &
FRONTEND_PID=$!

cleanup() {
  kill -TERM "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true
  wait "$BACKEND_PID" "$FRONTEND_PID" 2>/dev/null || true
}

trap cleanup INT TERM

while kill -0 "$BACKEND_PID" 2>/dev/null && kill -0 "$FRONTEND_PID" 2>/dev/null; do
  sleep 1
done

cleanup
exit 1
