# Smoothie Next.js trial frontend

This independent sibling of `../frontend` (Vite) is an evaluation migration. The existing Vite code and FastAPI backend are untouched. Do not remove the Vite version until the acceptance tests pass.

## Run alongside Vite

Requires Node.js 20.9+ (the project was prepared on Node 24), Python and pnpm 10.26.2.

From the repository root, start all three services, with dependency installation, migrations, seed data, port cleanup and health checks:

```powershell
.\frontend-next\start-local.ps1
```

The script stops listeners on ports 3000, 5173 and 8010 only, after dependency installation succeeds. Server logs are kept in the ignored `frontend-next/.local-logs/` directory.

To start Next.js alone:

```powershell
cd frontend-next
pnpm install
pnpm dev
```

Open http://localhost:3000. Existing Vite remains on port 5173. Start the existing FastAPI backend on `127.0.0.1:8010` separately. The Next server rewrites `/api/*` to that backend at the same browser origin; set `SMOOTHIE_API` in `.env.local` if the origin differs. Backend credentials, Gemini keys and JWT secrets must remain in `backend/.env`, not in this project. For Google sign-in, authorize `http://localhost:3000` as an OAuth JavaScript origin. Use development cookie settings for local HTTP. For the backend WebSocket origin check, add `CORS_ORIGINS=["http://localhost:5173","http://localhost:3000"]` to your backend development environment (add `127.0.0.1` variants only if you actually use them). Cookies are not isolated by port: use separate browser profiles if you need separate Vite and Next sessions.

```powershell
pnpm typecheck
pnpm build
pnpm start
```

## Migration choices

- Native Next.js App Router paths for all existing Vite screens, including dynamic IDs and slugs. The home, about and privacy pages are intended for server pre-rendering with metadata; the browser-dependent dashboard, auth, exams, microphone, and community screens use client-only dynamic imports while being migrated incrementally.
- Existing components, styles, translations and static media are copied into `src/legacy` and `public`; the copy does not mutate the Vite source. `src/legacy/lib/navigation.tsx` maps existing Link, active navigation, query parameters, dynamic route params and auth return URLs to Next.js. The adapter is transitional, not a second router.
- The original CSS and forms are preserved; no redesign or form-library rewrite is introduced. TanStack Query is used for the public plan and authentication-provider queries, and Zustand stores theme and language preferences. Existing screen data loaders remain in place to preserve behavior.
- Existing REST API paths, cookie authentication, user data and backend are reused. The next.config.mjs rewrite keeps HTTP API requests same-origin. Confirm WebSocket upgrades for live room messaging in the target Next runtime before deployment; production can also use an ingress proxy routing `/api` and `/api/ws` to FastAPI on the same origin.
- No production deployment settings have been switched. The security findings from the previous audit are not automatically fixed by this frontend migration.

## Acceptance checklist

1. Both frontends run independently; Vite source unchanged.
2. Next builds and type-checks. Direct navigation and refresh on every route returns the expected screen or login gate; unmatched routes return 404.
3. Initial HTML includes public landing/about/privacy content and metadata. Compare light/dark, Persian/English, mobile/desktop and major interactions with Vite.
4. Log in/out/register, Google OAuth (after authorized origin setup), password recovery with fragment token, and return after login. Confirm same-origin cookies and API responses, not just frontend rendering.
5. Test speaking recording/upload (mock provider first), writing, vocabulary dictionary suggestions, classroom/live room WebSocket, notifications and payments in sandbox mode.
6. Confirm no secrets in browser bundle, run backend tests, compare performance and accessibility. Only switch production traffic after parity is verified.

Dependency and full browser verification must be completed where pnpm can access its registry.

Static source validation: all 38 original routes are represented, the 54 public and source media files and 12 stylesheet files are byte-identical, all relative and alias imports resolve to local files, and the API client matches the Vite version. This is not a substitute for a successful build or browser acceptance test.
