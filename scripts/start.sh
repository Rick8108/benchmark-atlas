#!/usr/bin/env bash
# Start Atlas using the bundled release binary; fall back to `cargo run` if it is absent.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

export ATLAS_PORT="${ATLAS_PORT:-8080}"

if [ ! -f "frontend/dist/index.html" ]; then
  echo "[atlas] frontend/dist is missing — building frontend…"
  (cd frontend && npm install --no-audit --no-fund && npm run build)
fi

if [ -x "bin/benchmark-atlas.exe" ]; then
  exec "./bin/benchmark-atlas.exe"
elif [ -x "bin/benchmark-atlas" ]; then
  exec "./bin/benchmark-atlas"
fi

echo "[atlas] bundled binary not found — running from source…"
exec cargo run --release --manifest-path backend/Cargo.toml
