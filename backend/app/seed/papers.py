"""Exam papers: one complete IELTS Academic test = a Listening, a Reading and a Writing section.

Two series:
- "smoothie": original papers written for Smoothie (app/seed/simulator.py). Free.
- "cambridge": Cambridge IELTS books 1-21, four tests each, used under licence. The content is NOT kept in this
  repository: each test is a JSON file in the licensed content folder (settings.cambridge_dir), named
  "<book>-<test>.json" (e.g. "17-2.json"), next to its audio and chart images. A test without a file is listed as
  "coming soon". One Cambridge test (settings.cambridge_free_test) is free; the rest need Premium.

File format (same structure as the original tests in app/seed/simulator.py, see that docstring):
{
  "listening": {"minutes": 30, "parts": [{"title", "instructions", "audio": "17-2-part1.mp3", "groups": [...],
                "script": [[voice, text], ...] (optional transcript)}]},
  "reading":   {"minutes": 60, "parts": [{"title", "instructions", "passage": {"title", "paragraphs"}, "groups": [...]}]},
  "writing":   {"minutes": 60, "tasks": [{"task": 1, "prompt", "image": "17-2-task1.png", "image_description"},
                                         {"task": 2, "prompt"}]}
}
A group may carry an "image" (e.g. "16-4-reading-q1.png"): the diagram, map or plan its questions label.
Each group's "range" ([first, last] question number) is worked out from its questions when left out.
Audio and image names are resolved inside the content folder and served only to users who may open the test.
"""
import json
import logging
import re
from pathlib import Path

from app.core.config import get_settings
from app.seed import simulator as sim
from app.seed import writing as writing_content

log = logging.getLogger(__name__)

SKILLS = ("listening", "reading", "writing")
BOOKS = range(1, 22)
TESTS_PER_BOOK = 4

PAPERS: list[dict] = [
    {"id": "smoothie-1", "series": "smoothie", "book": None, "number": 1, "title": "Smoothie Practice Test 1", "free": True,
     "sections": {"listening": "academic-listening-1", "reading": "academic-reading-1", "writing": "academic-writing-1"}},
]
BY_ID: dict[str, dict] = {}
PAPER_OF_SLUG: dict[str, dict] = {}


def content_dir() -> Path:
    return Path(get_settings().cambridge_dir).resolve()


def _load_cambridge(book: int, number: int, paper_id: str, title: str) -> dict[str, str]:
    """Registers the test's sections with the simulator (and its writing tasks with the writing bank)."""
    f = content_dir() / f"{book}-{number}.json"
    if not f.is_file():
        return {}
    try:
        data = json.loads(f.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        log.exception("Could not read %s", f)
        return {}
    sections = {}
    for skill in SKILLS:
        s = data.get(skill)
        if not s:
            continue
        slug = f"{paper_id}-{skill}"
        for part in s.get("parts", []):
            for g in part["groups"]:
                if "range" not in g:  # the question numbers a group covers, from its questions or its [[n]] gaps
                    nums = [q["n"] for q in g.get("questions", [])] or [int(n) for n in re.findall(r"\[\[(\d+)\]\]", " ".join(g.get("lines", [])))]
                    g["range"] = [min(nums), max(nums)]
        test = {**s, "slug": slug, "skill": skill, "title": f"{title} — {skill.capitalize()}",
                "minutes": s.get("minutes", 30 if skill == "listening" else 60)}
        if skill == "writing":
            ids = []
            for i, tk in enumerate(s["tasks"], 1):
                tid = f"{paper_id}-task{tk.get('task', i)}"
                writing_content.BY_ID[tid] = {**tk, "id": tid, "task": tk.get("task", i), "topic": title, "paper": paper_id}
                ids.append(tid)
            test["tasks"] = ids
        sim.BY_SLUG[slug] = test
        sections[skill] = slug
    return sections


def load() -> None:
    PAPERS[1:] = []
    free = get_settings().cambridge_free_test
    for book in BOOKS:
        for n in range(1, TESTS_PER_BOOK + 1):
            pid = f"cambridge-{book}-{n}"
            title = f"Cambridge IELTS {book} · Test {n}"
            PAPERS.append({"id": pid, "series": "cambridge", "book": book, "number": n, "title": title,
                           "free": pid == free, "sections": _load_cambridge(book, n, pid, title)})
    if not any(p["free"] and p["sections"] for p in PAPERS[1:]):  # the chosen free test isn't uploaded: the first one that is
        for p in PAPERS[1:]:
            p["free"] = False
        first = next((p for p in PAPERS[1:] if p["sections"]), None)
        if first:
            first["free"] = True
    BY_ID.clear()
    BY_ID.update({p["id"]: p for p in PAPERS})
    PAPER_OF_SLUG.clear()
    PAPER_OF_SLUG.update({slug: p for p in PAPERS for slug in p["sections"].values()})


def asset_path(paper_id: str, name: str) -> Path | None:
    """A licensed audio or image file of a Cambridge test, only if it sits inside the content folder."""
    p = BY_ID.get(paper_id)
    if not p or p["series"] != "cambridge" or not name.startswith(f"{p['book']}-{p['number']}-"):
        return None
    root = content_dir()
    f = (root / name).resolve()
    return f if f.parent == root and f.is_file() else None


load()
