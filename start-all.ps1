param(
  [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
Write-Host "Checking ports & launching Multi-School ERP V3.7.0..." -ForegroundColor Cyan

$scriptPath = Join-Path $PSScriptRoot "scripts\auto-launch.mjs"
if ($NoBrowser) {
  node $scriptPath --no-browser
} else {
  node $scriptPath
}
exit $LASTEXITCODE
