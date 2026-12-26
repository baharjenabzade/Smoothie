"""Parsing and validation for content imports (CSV or JSON), shared by the admin API.

Every importer returns (valid_rows, errors) so the admin can preview with a dry run before saving.
"""
import csv
import io
import json
import re
from typing import Any

LEVELS = {"A1", "A2", "B1", "B2", "C1", "C2"}
VOCAB_TYPES = {"word", "collocation", "idiom", "phrasal_verb", "expression"}
KINDS = {"story", "audiobook", "podcast", "reader"}
DOC_KINDS = {"sample_answer", "band_notes", "vocabulary", "tips", "notes", "writing_task1", "writing_task2", "teacher_evaluation"}


class ImportFormatError(ValueError):
    pass


def split_list(v: Any, seps: str = "|;") -> list[str]:
    if v is None:
        return []
    if isinstance(v, list):
        return [str(x).strip() for x in v if str(x).strip()]
    return [x.strip() for x in re.split(f"[{re.escape(seps)}]", str(v)) if x.strip()]


def parse_rows(fmt: str, data: str) -> list[dict]:
    data = data.strip().lstrip("﻿")
    if not data:
        raise ImportFormatError("Nothing to import.")
    if fmt == "json":
        try:
            rows = json.loads(data)
        except json.JSONDecodeError as e:
            raise ImportFormatError(f"Invalid JSON: {e.msg} (line {e.lineno})") from e
        if isinstance(rows, dict):
            rows = rows.get("items") or rows.get("questions") or [rows]
        if not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows):
            raise ImportFormatError("JSON must be a list of objects.")
        return rows
    if fmt == "csv":
        reader = csv.DictReader(io.StringIO(data))
        if not reader.fieldnames:
            raise ImportFormatError("CSV needs a header row.")
        return [{(k or "").strip().lower(): (v or "").strip() for k, v in r.items()} for r in reader]
    raise ImportFormatError("Format must be csv or json.")


def _get(r: dict, *names: str, default: Any = "") -> Any:
    for n in names:
        if n in r and r[n] not in (None, ""):
            return r[n]
    return default


# ---------------------------------------------------------------- questions
def validate_questions(rows: list[dict], default_source: str) -> tuple[list[dict], list[dict]]:
    ok, errors = [], []
    for i, r in enumerate(rows, start=1):
        text = str(_get(r, "text", "question", "prompt")).strip()
        try:
            part = int(str(_get(r, "part", default="")).lower().replace("part", "").strip() or 0)
        except ValueError:
            part = 0
        cue = split_list(_get(r, "cue_points", "cue", "bullets", default=[]), "|")
        topics = split_list(_get(r, "topics", "topic", default=[]))
        problems = []
        if part not in (1, 2, 3):
            problems.append("part must be 1, 2 or 3")
        if len(text) < 8:
            problems.append("question text is missing or too short")
        if len(text) > 600:
            problems.append("question text is too long")
        if part == 2 and not cue:
            problems.append("Part 2 cue cards need cue_points (separate them with |)")
        if not topics:
            problems.append("add at least one topic")
        if problems:
            errors.append({"row": i, "message": "; ".join(problems), "text": text[:80]})
        else:
            ok.append({"row": i, "part": part, "text": text, "cue_points": cue if part == 2 else [],
                       "topics": topics, "source": str(_get(r, "source", default=default_source)).strip()[:120]})
    return ok, errors


# ---------------------------------------------------------------- curated dictionary
def validate_words(rows: list[dict], default_source: str) -> tuple[list[dict], list[dict]]:
    ok, errors = [], []
    for i, r in enumerate(rows, start=1):
        word = " ".join(str(_get(r, "word", "term")).lower().split())
        level = str(_get(r, "level", "cefr")).upper().strip()
        etype = str(_get(r, "type", "entry_type", default="word")).lower().strip().replace(" ", "_")
        meaning = str(_get(r, "meaning", "definition")).strip()
        problems = []
        if not word or len(word) > 80:
            problems.append("word is missing")
        if level and level not in LEVELS:
            problems.append("level must be A1–C2 or empty")
        if etype not in VOCAB_TYPES:
            problems.append("type must be word, collocation, idiom, phrasal_verb or expression")
        if not meaning and not str(_get(r, "meaning_fa")).strip():
            problems.append("add a meaning")
        if problems:
            errors.append({"row": i, "message": "; ".join(problems), "text": word})
            continue
        ok.append({"row": i, "word": word, "part_of_speech": str(_get(r, "part_of_speech", "pos")).strip()[:30],
                   "ipa": str(_get(r, "ipa", "pronunciation")).strip()[:80], "level": level, "entry_type": etype,
                   "meaning": meaning, "meaning_fa": str(_get(r, "meaning_fa", "persian")).strip(),
                   "examples": split_list(_get(r, "examples", "example", default=[]), "|"),
                   "synonyms": split_list(_get(r, "synonyms", default=[])),
                   "antonyms": split_list(_get(r, "antonyms", default=[])),
                   "collocations": split_list(_get(r, "collocations", default=[]), "|"),
                   "notes": str(_get(r, "notes", "usage")).strip(),
                   "source": str(_get(r, "source", default=default_source)).strip()[:120]})
    return ok, errors


# ---------------------------------------------------------------- library content
SPEAKER_RE = re.compile(r"^([A-Z][\w .'\-]{0,28}):\s+(.+)$")


def parse_body(kind: str, text: str) -> list[dict]:
    """Plain text -> sections. '## Title' starts a chapter; podcasts use 'Speaker: line'."""
    sections, cur = [], {"title": "", "paragraphs": [], "lines": []}
    for block in re.split(r"\n\s*\n", text.replace("\r", "").strip()):
        block = block.strip()
        if not block:
            continue
        if block.startswith("## "):
            first, _, rest = block.partition("\n")
            if cur["paragraphs"] or cur["lines"]:
                sections.append(cur)
            cur = {"title": first[3:].strip(), "paragraphs": [], "lines": []}
            block = rest.strip()
            if not block:
                continue
        if kind == "podcast":
            for line in block.split("\n"):
                m = SPEAKER_RE.match(line.strip())
                if m:
                    cur["lines"].append({"speaker": m.group(1).strip(), "text": m.group(2).strip()})
                elif cur["lines"] and line.strip():
                    cur["lines"][-1]["text"] += " " + line.strip()
        else:
            cur["paragraphs"].append(" ".join(block.split()))
    if cur["paragraphs"] or cur["lines"]:
        sections.append(cur)
    return [{k: v for k, v in s.items() if v or k == "title"} for s in sections]


def body_to_text(body: list[dict]) -> str:
    out = []
    for s in body:
        if s.get("title"):
            out.append(f"## {s['title']}")
        out.extend(s.get("paragraphs", []))
        if s.get("lines"):
            out.append("\n".join(f"{ln['speaker']}: {ln['text']}" for ln in s["lines"]))
    return "\n\n".join(out)


def parse_expressions(v: Any) -> list[dict]:
    if isinstance(v, list):
        return [{"phrase": str(x.get("phrase", "")).strip(), "meaning": str(x.get("meaning", "")).strip()}
                for x in v if isinstance(x, dict) and x.get("phrase")]
    out = []
    for line in str(v or "").splitlines():
        phrase, sep, meaning = line.partition("=")
        if phrase.strip():
            out.append({"phrase": phrase.strip(), "meaning": meaning.strip() if sep else ""})
    return out


def validate_content(rows: list[dict], default_source: str) -> tuple[list[dict], list[dict]]:
    ok, errors = [], []
    for i, r in enumerate(rows, start=1):
        kind = str(_get(r, "kind", "type", default="story")).lower().strip()
        level = str(_get(r, "level", "cefr")).upper().strip()
        title = str(_get(r, "title")).strip()
        body_raw = _get(r, "body", "text", default="")
        body = body_raw if isinstance(body_raw, list) else parse_body(kind, str(body_raw))
        url = str(_get(r, "external_url", "url")).strip()
        problems = []
        if kind not in KINDS:
            problems.append("kind must be story, audiobook, podcast or reader")
        if level not in LEVELS:
            problems.append("level must be A1–C2")
        if len(title) < 2:
            problems.append("title is missing")
        if not body and not url:
            problems.append("add a body (or an external_url for a link)")
        if url and not url.startswith(("https://", "http://")):
            problems.append("external_url must start with https://")
        if problems:
            errors.append({"row": i, "message": "; ".join(problems), "text": title[:80]})
            continue
        words = sum(len(" ".join(s.get("paragraphs", []) + [ln["text"] for ln in s.get("lines", [])]).split()) for s in body)
        ok.append({"row": i, "kind": kind, "level": level, "title": title[:200],
                   "summary": str(_get(r, "summary", "description")).strip() or title,
                   "body": body, "expressions": parse_expressions(_get(r, "expressions", default=[])),
                   "minutes": int(_get(r, "minutes", default=0) or 0) or max(1, round(words / 130)),
                   "topics": split_list(_get(r, "topics", default=[])),
                   "source": "external" if url and not body else "original",
                   "external_url": url, "attribution": str(_get(r, "attribution", "source", default=default_source)).strip()[:200],
                   "cue": str(_get(r, "cue_card", "cue", default="")).strip()})
    return ok, errors
