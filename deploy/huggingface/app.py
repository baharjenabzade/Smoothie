"""Hugging Face Spaces entry point (Gradio SDK, free CPU tier).

The Space runs `python app.py`. This updates the database, loads the seed data and starts Smoothie's
FastAPI server on the Space's port. The React app is prebuilt in frontend/dist and served by FastAPI.
Data lives in the Postgres database named by the DATABASE_URL secret (Neon). Without that secret it falls back
to a SQLite file inside the Space, which is reset whenever the Space restarts.
"""
try:  # ZeroGPU hardware (the only free option) refuses to start without one @spaces.GPU function. It never runs.
    import spaces

    @spaces.GPU
    def _zerogpu_placeholder():
        return None

    # Gradio's own server start sends ZeroGPU's startup report; we start uvicorn ourselves, so send it here.
    from spaces.zero import zerogpu_mode_enabled, zerogpu_startup
    if zerogpu_mode_enabled():
        zerogpu_startup()
except ImportError:  # not on Hugging Face
    pass

import os
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent / "backend"
os.environ.setdefault("ENVIRONMENT", "production")
os.environ.setdefault("COOKIE_SECURE", "true")
os.environ.setdefault("PAYMENTS_PROVIDER", "none")
os.chdir(BACKEND)
sys.path.insert(0, str(BACKEND))


def fetch_cambridge() -> None:
    """Download the licensed Cambridge tests from the private dataset named by CAMBRIDGE_DATASET.

    The tests never go in this public Space. HF_TOKEN (a read token, kept as a Space secret) opens the dataset.
    If anything fails the site still starts; the Cambridge shelf then shows the books as coming soon.
    """
    repo, token = os.environ.get("CAMBRIDGE_DATASET"), os.environ.get("HF_TOKEN")
    if not repo or not token:
        print("Cambridge tests: CAMBRIDGE_DATASET or HF_TOKEN not set, skipping", flush=True)
        return
    try:
        from huggingface_hub import snapshot_download
        snapshot_download(repo_id=repo, repo_type="dataset", token=token,
                          local_dir=BACKEND / "content" / "cambridge", allow_patterns=["*.json", "*.mp3", "*.png"])
        print("Cambridge tests: downloaded", flush=True)
    except Exception as e:  # never block the site on licensed content
        print(f"Cambridge tests: download failed ({type(e).__name__}: {e})", flush=True)


fetch_cambridge()
subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], check=True)
subprocess.run([sys.executable, "-m", "app.seed.copy_from_sqlite"], check=True)  # no-op unless MIGRATE_FROM is set
subprocess.run([sys.executable, "-m", "app.seed.seed"], check=True)

import uvicorn  # noqa: E402

uvicorn.run("app.main:app", host="0.0.0.0", port=int(os.environ.get("GRADIO_SERVER_PORT", "7860")),
            proxy_headers=True, forwarded_allow_ips="*")
