# Smoothie Go backend (migration trial)

This is a separate development backend. `../backend` (FastAPI), `../frontend` (Vite) and `../frontend-next` (Next.js) remain intact. This is intentionally a **staged migration**, not a completed replacement for Python.

## Run alongside FastAPI

Requirements: Go 1.25+, the existing Python backend and its local database. The Go module uses the standard library only and does not download Go dependencies.

Keep FastAPI running on port 8010 as before. In a separate PowerShell terminal, from the repository root:

```powershell
cd backend-go
go run ./cmd/smoothie
```

The Go service listens on `http://127.0.0.1:8020`. It reads configuration from `../backend/.env` without copying the credentials or changing the Python database. Environment variables take precedence. `SMOOTHIE_GO_CONFIG` can point at a different development config file; `SMOOTHIE_GO_LISTEN` and `SMOOTHIE_LEGACY_API` change the loopback listening address and upstream origin respectively. The gateway rejects production configuration and non-loopback origins.

To test the whole website through the Go API, leave Vite connected to FastAPI on port 8010 and restart **only** the Next.js dev server with the Go backend address:

```powershell
cd frontend-next
$env:SMOOTHIE_API = 'http://127.0.0.1:8020'
pnpm dev
```

Next.js remains on http://localhost:3000 and its `/api` rewrite now goes through Go. This is a process-local setting; no frontend files are modified. To switch back, stop Next.js, `Remove-Item Env:SMOOTHIE_API -ErrorAction SilentlyContinue`, and run `pnpm dev` again. The original Vite server can keep running on port 5173. Google OAuth must authorize the actual frontend origin, exactly as with the direct Python backend.

## Implementation status

| Endpoint | Implementation |
|---|---|
| `GET /api/health` | Native Go |
| `GET /api/plans` | Native Go |
| `GET /api/auth/providers` | Native Go |
| `POST /api/auth/logout` | Native Go |
| `GET /api/level-test` | Native Go (answers not disclosed) |
| `POST /api/level-test/grade` | Native Go for guests; forwarded when a session cookie is present to preserve account updates |
| Other API paths | Forwarded to the existing Python backend |

Responses have an `X-Smoothie-Backend: go` or `X-Smoothie-Backend: fastapi` header so native and forwarded behavior can be distinguished. The gateway preserves HTTP methods, bodies, query strings, cookies, status codes, streaming and WebSocket upgrade handling using `net/http/httputil.ReverseProxy`. End-to-end WebSocket, uploads, AI and authenticated browser workflows still require real local verification. HTTP requests never silently retry a native write against the old service.

The 156 declared API routes, including health, are inventoried in `contracts/routes.json`. Five are fully native, one partly native, and 150 are still forwarded. The public placement test bank is a byte-for-byte server-only copy of the original source data. Update both banks when editing the content until the migration is finished.

## Test and build

```powershell
go test ./...
go vet ./...
New-Item -ItemType Directory -Force bin | Out-Null
go build -o bin/smoothie-go.exe ./cmd/smoothie
curl.exe -i http://127.0.0.1:8020/api/health
curl.exe -i http://127.0.0.1:8020/api/plans
curl.exe -i http://127.0.0.1:8020/api/auth/me
```

`/api/auth/me` returns the original FastAPI response (normally 401 if not signed in). `/api/health` verifies Go itself, not the availability of the legacy backend. The tests cover the native handlers, config validation, guest placement scoring and rate limiting, logout cookie clearing, CORS and mocked forwarding. They do not execute external AI calls or mutate the backend database.

## Migration plan

1. **Foundation and contract tests (this phase):** backwards-compatible route dispatch, local configuration, public metadata, pure placement scoring, legacy API forwarding. Preserve both backends and all frontend URLs.
2. **Data access:** introduce a supported SQLite and PostgreSQL driver, match existing Alembic schema and transaction semantics, implement real integration tests using disposable databases. Keep Alembic as the schema authority until Go migrations are proven; do not dual-write or create a second production schema.
3. **Authentication and account:** port Argon2id verification, JWT signature/expiry/session-version checks, exact cookie attributes, registration/referrals, Google ID-token verification, reset/email and profile/onboarding. Validate existing accounts and cross-backend sessions before switching routes.
4. **Read and CRUD features:** question bank, groups, vocabulary, reviews, stories, notifications, listening and library, with ownership and pagination parity.
5. **Practice and AI:** Gemini structured output, audio uploads, grading, quotas and usage, exam simulator, insight calculations, and timed mock tests. Use test doubles and disposable fixtures, not live API credits by default.
6. **Community and payments:** room WebSockets, permissions, streaming, storage, billing provider verification and idempotent purchases. Test the same frontend flows on both servers.
7. **Independent operation:** migrate the final forwarded route, run the full contract and browser suite, remove the proxy dependence from Go only after acceptance. Keep the original FastAPI implementation until explicitly approved for removal.

Do not deploy the migration gateway to production. Nothing in this phase fixes all previously reported security problems in the original backend. No database or production traffic changes were made.
