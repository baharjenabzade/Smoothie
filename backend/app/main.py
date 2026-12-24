import asyncio
import logging
import mimetypes
import re
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.background import BackgroundTask

from app.ai.provider import AIError
from app.api.routes import account, auth, games, onboarding, community, content, dictionary, groups, listen, mock, practice, reviews, rewards, stories, studio, vocabulary, notifications, writing, simulator, pulse, teacher
from app.core.config import get_settings
from app.services import dictionary as dictionary_service
from app.services import monitor

log = logging.getLogger("smoothie")
settings = get_settings()

if settings.is_production and (settings.jwt_secret.startswith(("dev-only", "change-me")) or len(settings.jwt_secret) < 32):
    raise RuntimeError("Set a strong JWT_SECRET before running in production.")
if settings.is_production and not settings.cookie_secure:
    raise RuntimeError("Set COOKIE_SECURE=true in production: the login cookie must only travel over HTTPS.")

@asynccontextmanager
async def lifespan(_app: FastAPI):
    # warm the dictionary connection in the background so the first search is quick
    task = asyncio.create_task(dictionary_service.warm_up())
    yield
    task.cancel()


app = FastAPI(title="Smoothie API", version="1.0.0", lifespan=lifespan,
              docs_url=None if settings.is_production else "/api/docs",
              openapi_url=None if settings.is_production else "/api/openapi.json")  # no public API map in production

class ApiConcurrencyLimit:
    """Admit at most `limit` API requests at once; the rest wait here, on the event loop, holding nothing.

    A request takes a DB connection in a sync dependency (one worker thread) and then needs a second worker
    thread for the route itself. Under a burst, every worker thread can end up waiting for a connection while
    every connection belongs to a request waiting for a thread, and the server stalls. With no more requests
    in flight than worker threads (anyio's default is 40, below every pool size in app.db), each admitted
    request always finds both."""

    def __init__(self, app, limit: int = 40):
        self.app = app
        self.limit = limit
        self.sem: asyncio.Semaphore | None = None

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not scope["path"].startswith("/api/"):
            return await self.app(scope, receive, send)
        if self.sem is None:  # created lazily so it binds to the running event loop
            self.sem = asyncio.Semaphore(self.limit)
        async with self.sem:
            await self.app(scope, receive, send)


app.add_middleware(ApiConcurrencyLimit)
app.add_middleware(GZipMiddleware, minimum_size=800)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])


def _csp() -> str:
    """Content-Security-Policy for the built app. Scripts only from this site, plus the one inline theme script in
    index.html, allowed by its hash (computed here so it stays right when the script changes)."""
    import base64
    import hashlib
    import re
    hashes = ""
    index = Path(__file__).resolve().parents[2] / "frontend" / "dist" / "index.html"
    if index.exists():
        for body in re.findall(r"<script>(.*?)</script>", index.read_text(encoding="utf-8"), re.S):
            hashes += " 'sha256-" + base64.b64encode(hashlib.sha256(body.encode()).digest()).decode() + "'"
    gsi = "https://accounts.google.com/gsi/"  # the Sign in with Google button (script, iframe, styles)
    return ("default-src 'self'; script-src 'self' " + gsi + "client" + hashes + "; style-src 'self' 'unsafe-inline' "
            + gsi + "style; frame-src " + gsi + "; img-src 'self' data: blob:; media-src 'self' blob: https:; "
            "font-src 'self' data:; connect-src 'self' wss: ws: " + gsi + "; frame-ancestors 'none'; base-uri 'self'; "
            "form-action 'self'")


CSP = _csp()


@app.middleware("http")
async def headers(request: Request, call_next):
    response = await call_next(request)
    if settings.is_production:
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        if not request.url.path.startswith("/api"):
            response.headers.setdefault("Content-Security-Policy", CSP)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("X-Frame-Options", "DENY")
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"  # user data must never be cached
    return response


def _where(request: Request) -> str:
    """The route, not the address, which can hold ids and codes."""
    route = request.scope.get("route")
    return f"{request.method} {getattr(route, 'path', '') or '?'}"


@app.exception_handler(Exception)
async def unexpected_error(request: Request, exc: Exception):
    """A bug. The server still logs the full traceback; this saves it for the Studio and emails the admins."""
    return JSONResponse(status_code=500, background=BackgroundTask(monitor.report_exception, exc, _where(request)),
                        content={"detail": {"code": "error", "message": "Something went wrong. Try again.", "retryable": True}})


AI_STATUS = {"ai_not_configured": 503, "ai_quota": 503, "ai_timeout": 504}


@app.exception_handler(AIError)
async def ai_error(request: Request, exc: AIError):
    log.warning("AI error: %s", exc.code)  # never log answers, keys or tokens
    # after the answer is sent: the learner shouldn't wait for our email
    alert = BackgroundTask(monitor.report, "server", f"AI: {exc.code}", _where(request))
    return JSONResponse(background=alert, status_code=AI_STATUS.get(exc.code, 502),
                        content={"detail": {"code": exc.code, "message": exc.message, "retryable": exc.code != "ai_not_configured"}})


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError):
    fields = {}
    for err in exc.errors():
        loc = [str(x) for x in err.get("loc", []) if x not in ("body", "query", "path")]
        if loc:
            msg = err.get("msg", "Invalid value").removeprefix("Value error, ")
            fields.setdefault(loc[0], msg)
    return JSONResponse(status_code=422, content={"detail": {
        "code": "validation_error", "message": "Check the highlighted fields.", "fields": fields}})


api = APIRouter(prefix="/api")
for r in (auth.router, account.router, content.router, practice.router, groups.router, stories.router, vocabulary.router,
          dictionary.router, listen.router, rewards.router, community.router, studio.router, reviews.router, mock.router,
          notifications.router, writing.router, simulator.router, games.router, onboarding.router, pulse.router, teacher.router):
    api.include_router(r)


@api.get("/health")
def health():
    return {"status": "ok", "ai_configured": bool(settings.gemini_api_key)}


app.include_router(api)

# Serve the built frontend (npm run build) from the same origin in production.
DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
mimetypes.add_type("image/webp", ".webp")  # missing from some OS tables (Windows), so covers came back as octet-stream
class HashedAssets(StaticFiles):
    """Vite puts a content hash in every asset name, so browsers may keep them for a year."""
    async def get_response(self, path, scope):
        r = await super().get_response(path, scope)
        if r.status_code == 200:
            r.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return r


# the frontend's pages (frontend/src/App.tsx); keep in step when adding a top-level page
SPA_ROUTES = re.compile(r"(|login|register|forgot-password|reset-password|privacy|about|level-test|app(/.*)?|exam/[^/]+)")

if DIST.exists():
    app.mount("/assets", HashedAssets(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": {"code": "not_found", "message": "Not found."}})
        f = (DIST / path).resolve()
        if path and f.is_file() and DIST in f.parents:
            return FileResponse(f)
        # an address the app has no page for still gets the app (it shows "page not found"), but with a real 404
        known = SPA_ROUTES.fullmatch(path.rstrip("/"))
        return FileResponse(DIST / "index.html", status_code=200 if known else 404, headers={"Cache-Control": "no-cache"})
