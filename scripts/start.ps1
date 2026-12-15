# Start Atlas using the bundled release binary; fall back to `cargo run` if it is absent.
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

if (-not $env:ATLAS_PORT) { $env:ATLAS_PORT = "8080" }

$index = Join-Path $Root "frontend\dist\index.html"
if (-not (Test-Path $index)) {
  Write-Host "[atlas] frontend/dist is missing - building frontend..."
  Push-Location (Join-Path $Root "frontend")
  npm install --no-audit --no-fund
  npm run build
  Pop-Location
}

$binary = Join-Path $Root "bin\benchmark-atlas.exe"
if (Test-Path $binary) {
  Write-Host "[atlas] starting prebuilt backend on http://localhost:$env:ATLAS_PORT"
  & $binary
} else {
  Write-Host "[atlas] bundled binary not found - running cargo run --release..."
  cargo run --release --manifest-path backend/Cargo.toml
}
