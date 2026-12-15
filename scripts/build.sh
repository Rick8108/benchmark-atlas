#!/usr/bin/env bash
# Rebuild the frontend and backend from source and refresh the bundled Windows binary.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "[atlas] building frontend…"
(cd frontend && npm install --no-audit --no-fund && npm run build)

echo "[atlas] building backend (release)…"
if [ -n "${ATLAS_CARGO:-}" ]; then
  # Example: ATLAS_CARGO="$HOME/.cargo/bin/cargo +1.96.0-x86_64-pc-windows-gnu"
  eval "$ATLAS_CARGO build --release --manifest-path backend/Cargo.toml"
else
  cargo build --release --manifest-path backend/Cargo.toml
fi

TARGET_DIR="${CARGO_TARGET_DIR:-backend/target}"
BIN="$TARGET_DIR/release/benchmark-atlas.exe"
if [ -f "$BIN" ]; then
  mkdir -p bin
  cp "$BIN" bin/benchmark-atlas.exe
  echo "[atlas] bundled binary refreshed: bin/benchmark-atlas.exe"
fi
echo "[atlas] build complete."
