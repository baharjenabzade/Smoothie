# Starts a throwaway copy of the Smoothie backend for load testing, on http://localhost:8020.
# - its own database (loadtest/loadtest.db), rebuilt from scratch each run, so the real local DB is untouched
# - AI turned off (no Gemini calls, no quota used)
# - login and AI rate limits raised so many test users from one machine are not blocked
# Same single-process uvicorn as the Hugging Face Space, so results are comparable.
# Then, in a second terminal:  k6 run loadtest/k6-smoothie.js
# Postgres instead: -DatabaseUrl postgresql://user:pass@127.0.0.1:5433/loadtest (pass an empty, throwaway database).
param([string]$DatabaseUrl = "")
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend"
$db = Join-Path $PSScriptRoot "loadtest.db"
Remove-Item $db, "$db-wal", "$db-shm" -ErrorAction SilentlyContinue

$env:DATABASE_URL = if ($DatabaseUrl) { $DatabaseUrl } else { "sqlite:///" + ($db -replace "\\", "/") }
$env:LLM_PROVIDER = "none"
$env:GEMINI_API_KEY = ""
$env:OPEN_BETA = "true"
$env:AUTH_RATE_PER_MINUTE = "100000"
$env:AI_RATE_PER_10_MINUTES = "100000"
$env:ENVIRONMENT = "development"

Push-Location $backend
try {
    & .venv\Scripts\alembic upgrade head
    & .venv\Scripts\python -m app.seed.seed
    & .venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8020
} finally {
    Pop-Location
}
