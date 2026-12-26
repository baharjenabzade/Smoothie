"""Reference library retrieval (RAG) with BM25.

Admins add documents (sample answers, band notes, tips, vocabulary notes). They're split into chunks; at
evaluation time the most relevant chunks are passed to the AI as reference material. Pure Python, no API
key or extra service needed. The in-memory index is rebuilt whenever the library changes.
"""
import math
import re
import threading
from collections import Counter
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import KnowledgeChunk, KnowledgeDoc

TOKEN_RE = re.compile(r"[\w']+", re.UNICODE)
STOP = set("""a an the and or but if of to in on at for with by from as is are was were be been being it its this that
these those i you he she we they me my your our their them his her do does did doing have has had not no so very can
could would should will just than then there here what which who whom how when where why about into over also more most
such only own same too s t don isn""".split())


def tokens(text: str) -> list[str]:
    out = []
    for w in TOKEN_RE.findall(text):
        t = w.lower().strip("'")
        if t.endswith("'s"):
            t = t[:-2]
        if len(t) > 1 and t not in STOP:
            out.append(t)
    return out


def chunk_text(text: str, size: int = 900, overlap: int = 150) -> list[str]:
    """Split on paragraphs, then pack into ~size-character chunks with a little overlap for context."""
    paras = [p.strip() for p in re.split(r"\n\s*\n", text.replace("\r", "")) if p.strip()]
    pieces: list[str] = []
    for p in paras:
        if len(p) <= size:
            pieces.append(p)
        else:  # long paragraph: split by sentence
            buf = ""
            for sent in re.split(r"(?<=[.!?؟])\s+", p):
                if len(buf) + len(sent) > size and buf:
                    pieces.append(buf.strip())
                    buf = buf[-overlap:] + " " + sent
                else:
                    buf += " " + sent
            if buf.strip():
                pieces.append(buf.strip())
    chunks, cur = [], ""
    for piece in pieces:
        if len(cur) + len(piece) + 2 > size and cur:
            chunks.append(cur.strip())
            cur = piece
        else:
            cur = f"{cur}\n\n{piece}" if cur else piece
    if cur.strip():
        chunks.append(cur.strip())
    return chunks or ([text.strip()] if text.strip() else [])


def rechunk(db: Session, doc: KnowledgeDoc) -> None:
    doc.chunks = [KnowledgeChunk(position=i, text=c) for i, c in enumerate(chunk_text(doc.text))]
    invalidate()


@dataclass
class _Entry:
    chunk_id: int
    doc_id: int
    title: str
    source: str
    kind: str
    part: int | None
    text: str
    tf: Counter
    length: int


_lock = threading.Lock()
_index: dict = {"key": None, "entries": [], "df": Counter(), "avgdl": 1.0}


def invalidate() -> None:
    with _lock:
        _index["key"] = None


def _ensure(db: Session) -> None:
    key = db.execute(select(func.count(KnowledgeChunk.id), func.max(KnowledgeDoc.updated_at))
                     .select_from(KnowledgeChunk).join(KnowledgeDoc)).one()
    key = (key[0], str(key[1]))
    with _lock:
        if _index["key"] == key:
            return
        entries, df = [], Counter()
        rows = db.execute(select(KnowledgeChunk, KnowledgeDoc).join(KnowledgeDoc)
                          .where(KnowledgeDoc.is_active.is_(True))
                          .order_by(KnowledgeDoc.id.desc(), KnowledgeChunk.position)).all()  # equal scores: newest first
        for ch, doc in rows:
            # the title is weighted in, so a document titled "Hometown" ranks for hometown questions
            toks = tokens(f"{doc.title} {doc.title} {ch.text}")
            tf = Counter(toks)
            df.update(tf.keys())
            entries.append(_Entry(ch.id, doc.id, doc.title, doc.source, doc.kind, doc.part, ch.text, tf, len(toks)))
        _index.update(key=key, entries=entries, df=df,
                      avgdl=(sum(e.length for e in entries) / len(entries)) if entries else 1.0)


WRITING_KINDS = {"writing_task1", "writing_task2"}
TEACHER_KIND = "teacher_evaluation"  # notes from live mock tests: only for marking Speaking


def search(db: Session, query: str, k: int = 3, part: int | None = None, min_score: float = 1.0,
           k1: float = 1.4, b: float = 0.75, kinds: set[str] | None = None) -> list[dict]:
    """BM25 over the reference library. `kinds` limits it to those kinds; without it, Writing material and
    the teacher's marking notes are left out (they would only be noise)."""
    _ensure(db)
    q = set(tokens(query))
    if not q:
        return []
    with _lock:
        entries, df, avgdl = _index["entries"], _index["df"], _index["avgdl"]
        n = len(entries)
        scored = []
        for e in entries:
            if (e.kind not in kinds) if kinds else (e.kind in WRITING_KINDS or e.kind == TEACHER_KIND):
                continue
            if part and e.part and e.part != part:
                continue  # a document tagged for another speaking part is noise here (e.g. Part 2 stories for Part 1)
            score = 0.0
            for term in q:
                f = e.tf.get(term)
                if not f:
                    continue
                idf = math.log(1 + n / df[term])  # smoothed so small libraries still rank sensibly
                score += idf * f * (k1 + 1) / (f + k1 * (1 - b + b * e.length / avgdl))
            if score >= min_score:
                scored.append((score, e))
    scored.sort(key=lambda x: -x[0])
    out, seen_docs = [], Counter()
    for score, e in scored:
        if seen_docs[e.doc_id] >= 2:  # keep variety across documents
            continue
        seen_docs[e.doc_id] += 1
        out.append({"chunk_id": e.chunk_id, "doc_id": e.doc_id, "title": e.title, "source": e.source,
                    "kind": e.kind, "text": e.text, "score": round(score, 2)})
        if len(out) == k:
            break
    return out
