"""Load IELTS Writing course books into the reference library (RAG) used for Writing marking and model answers.

Usage, from smoothie/backend (it writes to the database in DATABASE_URL, or the local SQLite one):
    .venv/Scripts/python ../tools/import_writing_refs.py --task 1 --source "Tahassoni course pack" book.pdf
    .venv/Scripts/python ../tools/import_writing_refs.py --task 2 --source "GET IELTS BAND 9" ocr-text.txt

A PDF is read for its text; a .txt file (for example OCR output with '=== Page N ===' markers) is used as it is.
Every few pages become one document, so retrieval can pick the right part of a book. Running it again for the
same source replaces that source's documents instead of adding duplicates.
"""
import argparse
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.db import SessionLocal  # noqa: E402
from app.models import KnowledgeDoc  # noqa: E402
from app.services import knowledge  # noqa: E402

PAGES_PER_DOC = 5


def pages_of(path: Path) -> list[str]:
    if path.suffix.lower() == ".pdf":
        from pypdf import PdfReader
        return [p.extract_text() or "" for p in PdfReader(str(path)).pages]
    text = path.read_text(encoding="utf-8")
    parts = re.split(r"^=== Page \d+ ===\s*$", text, flags=re.M)
    return [p for p in parts if p.strip()]


def clean(text: str) -> str:
    text = re.sub(r"www\.\S+", " ", text)            # watermarks and site footers
    text = re.sub(r"[ \t]+", " ", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--task", type=int, choices=(1, 2), required=True)
    ap.add_argument("--source", required=True, help="shown with each reference, e.g. the book's name")
    ap.add_argument("files", nargs="+", type=Path)
    a = ap.parse_args()
    kind = f"writing_task{a.task}"
    db = SessionLocal()
    try:
        for old in db.query(KnowledgeDoc).filter_by(source=a.source, kind=kind).all():
            db.delete(old)
        db.flush()
        made = 0
        for f in a.files:
            pages = [clean(p) for p in pages_of(f)]
            for start in range(0, len(pages), PAGES_PER_DOC):
                body = "\n\n".join(p for p in pages[start:start + PAGES_PER_DOC] if p)
                if len(body) < 200:   # covers, blank or image-only pages
                    continue
                end = min(start + PAGES_PER_DOC, len(pages))
                doc = KnowledgeDoc(title=f"{a.source}, Writing Task {a.task}, pages {start + 1}-{end}",
                                   kind=kind, source=a.source, text=body)
                db.add(doc)
                db.flush()
                knowledge.rechunk(db, doc)
                made += 1
        db.commit()
        knowledge.invalidate()
        print(f"{a.source}: {made} documents as {kind}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
