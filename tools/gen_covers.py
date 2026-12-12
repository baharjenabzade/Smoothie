"""Generate library/club cover images with Google's Gemini image model (Nano Banana Pro).

Reads the prompts table in docs/cover-prompts.md, calls the Gemini API with GEMINI_API_KEY from backend/.env,
and writes frontend/public/covers/<slug>.webp (1280px wide). Existing files are skipped unless --force.

    backend/.venv/Scripts/python tools/gen_covers.py [slug ...] [--force]

Set HTTPS_PROXY if the API is only reachable through a proxy.
"""
import base64
import io
import json
import os
import re
import sys
import time
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "frontend" / "public" / "covers"
MODEL = "gemini-3-pro-image"


def api_key() -> str:
    for line in (ROOT / "backend" / ".env").read_text(encoding="utf-8").splitlines():
        if line.startswith("GEMINI_API_KEY="):
            return line.split("=", 1)[1].strip().strip('"')
    sys.exit("GEMINI_API_KEY missing from backend/.env")


def prompts() -> dict[str, str]:
    doc = (ROOT / "docs" / "cover-prompts.md").read_text(encoding="utf-8")
    style = re.search(r"^> (.+)$", doc, re.M).group(1)
    rows = re.findall(r"^\| ([a-z0-9-]+) \| (.+?) \|$", doc, re.M)
    return {slug: f"Flat vector illustration for a {scene} {style}" for slug, scene in rows if slug != "slug"}


def generate(prompt: str, key: str) -> bytes:
    body = {"contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"responseModalities": ["IMAGE"], "imageConfig": {"aspectRatio": "16:9"}}}
    req = urllib.request.Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent",
        data=json.dumps(body).encode(), headers={"Content-Type": "application/json", "x-goog-api-key": key})
    with urllib.request.urlopen(req, timeout=180) as r:
        data = json.load(r)
    for part in data["candidates"][0]["content"]["parts"]:
        if "inlineData" in part:
            return base64.b64decode(part["inlineData"]["data"])
    raise RuntimeError(f"no image in response: {json.dumps(data)[:300]}")


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    force = "--force" in sys.argv
    table, key = prompts(), api_key()
    OUT.mkdir(parents=True, exist_ok=True)
    for slug in args or table:
        dest = OUT / f"{slug}.webp"
        if dest.exists() and not force:
            print(f"skip {slug}")
            continue
        for attempt in range(3):
            try:
                img = Image.open(io.BytesIO(generate(table[slug], key))).convert("RGB")
                break
            except Exception as e:  # rate limits and the odd empty answer: wait and retry
                print(f"retry {slug}: {e}")
                time.sleep(10 * (attempt + 1))
        else:
            print(f"FAILED {slug}")
            continue
        img.thumbnail((1280, 1280))
        img.save(dest, "WEBP", quality=82, method=6)
        print(f"ok {slug} {img.size} {dest.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
