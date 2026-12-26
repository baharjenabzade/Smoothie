"""Content studio (admins only): questions, hand-made dictionary, graded library and the reference library (RAG)."""
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db import get_db
from app.models import (
    Answer, ContentItem, CuratedWord, ErrorEvent, KnowledgeChunk, KnowledgeDoc, MockTest, PracticeSession, Question,
    SimAttempt, TeacherNote, Topic, User, WritingAnswer,
)
from app.schemas import TopicOut
from app.services import importers as im
from app.services import knowledge, monitor
from app.services.plans import has_premium_plan

router = APIRouter(prefix="/studio", tags=["studio"])


def require_admin(user: User = Depends(get_current_user)) -> User:
    if not user.is_admin:
        raise HTTPException(403, detail={"code": "forbidden", "message": "Admins only."})
    return user


A = Depends(require_admin)


def _404(what: str = "Not found."):
    return HTTPException(404, detail={"code": "not_found", "message": what})


def _resolve_topics(db: Session, names: list[str], create: bool) -> tuple[list[Topic], list[str]]:
    """Match topics by slug or English/Persian name; optionally create unknown ones under 'More topics'."""
    all_topics = list(db.scalars(select(Topic)))
    by = {}
    for t in all_topics:
        for key in (t.slug, t.name_en.lower(), t.name_fa):
            by[key] = t
    found, missing = [], []
    for n in names:
        t = by.get(n.strip().lower()) or by.get(n.strip()) or by.get(re.sub(r"[^a-z0-9]+", "_", n.lower()).strip("_"))
        if t:
            if t not in found:
                found.append(t)
        elif create:
            slug = re.sub(r"[^a-z0-9]+", "_", n.lower()).strip("_")[:50] or f"topic_{uuid.uuid4().hex[:6]}"
            t = Topic(slug=slug, name_en=n.strip()[:120], name_fa=n.strip()[:120], cluster="custom")
            db.add(t)
            db.flush()
            by[slug] = by[t.name_en.lower()] = t
            found.append(t)
        else:
            missing.append(n)
    return found, missing


class ImportIn(BaseModel):
    format: Literal["csv", "json"]
    data: str = Field(min_length=1, max_length=2_000_000)
    source: str = Field(default="", max_length=120)
    dry_run: bool = True
    rights_confirmed: bool = False
    create_topics: bool = True


def _check_rights(data: ImportIn):
    if not data.dry_run and not data.rights_confirmed:
        raise HTTPException(422, detail={"code": "rights_required", "message": "Confirm you have the right to use this content.",
                                         "fields": {"rights_confirmed": "rights_required"}})


def _parse(data: ImportIn) -> list[dict]:
    try:
        return im.parse_rows(data.format, data.data)
    except im.ImportFormatError as e:
        raise HTTPException(422, detail={"code": "bad_import", "message": str(e), "fields": {"data": str(e)}})


# ============================================================================ overview

@router.get("/overview")
def overview(_: User = A, db: Session = Depends(get_db)):
    sources = db.execute(select(Question.source, func.count()).group_by(Question.source)).all()
    return {
        "questions": db.scalar(select(func.count()).select_from(Question)) or 0,
        "questions_inactive": db.scalar(select(func.count()).select_from(Question).where(Question.is_active.is_(False))) or 0,
        "question_sources": [{"source": s or "", "count": c} for s, c in sources],
        "words": db.scalar(select(func.count()).select_from(CuratedWord)) or 0,
        "content": db.scalar(select(func.count()).select_from(ContentItem)) or 0,
        "docs": db.scalar(select(func.count()).select_from(KnowledgeDoc)) or 0,
        "chunks": db.scalar(select(func.count()).select_from(KnowledgeChunk)) or 0,
        "heard_from": [{"source": h or "", "count": c} for h, c in
                       db.execute(select(User.heard_from, func.count()).where(User.heard_from.is_not(None))
                                  .group_by(User.heard_from).order_by(func.count().desc())).all()],
    }


# ============================================================================ questions

class QuestionIn(BaseModel):
    part: int = Field(ge=1, le=3)
    text: str = Field(min_length=8, max_length=600)
    cue_points: list[str] = Field(default_factory=list, max_length=8)
    topics: list[str] = Field(min_length=1, max_length=6)
    source: str = Field(default="", max_length=120)
    is_active: bool = True


def q_out(q: Question) -> dict:
    return {"id": q.id, "part": q.part, "text": q.text, "cue_points": q.cue_points, "source": q.source,
            "is_active": q.is_active, "topics": [TopicOut.model_validate(t).model_dump() for t in q.topics]}


@router.get("/questions")
def list_questions(q: str | None = None, source: str | None = None, part: int | None = Query(None, ge=1, le=3),
                   limit: int = Query(50, le=1000), offset: int = 0, _: User = A, db: Session = Depends(get_db)):
    stmt = select(Question)
    if q:
        stmt = stmt.where(Question.text.ilike(f"%{q.strip()}%"))
    if source:
        stmt = stmt.where(Question.source == source)
    if part:
        stmt = stmt.where(Question.part == part)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(Question.id.desc()).limit(limit).offset(offset))
    return {"items": [q_out(x) for x in rows], "total": total}


def _apply_question(db: Session, q: Question, data: QuestionIn) -> None:
    if data.part == 2 and not data.cue_points:
        raise HTTPException(422, detail={"code": "validation_error", "message": "Part 2 cue cards need cue points.",
                                         "fields": {"cue_points": "Part 2 cue cards need cue points"}})
    topics, _ = _resolve_topics(db, data.topics, create=True)
    q.part, q.text, q.cue_points = data.part, data.text.strip(), [c.strip() for c in data.cue_points if c.strip()] if data.part == 2 else []
    q.source, q.is_active, q.topics = data.source.strip() or "Smoothie", data.is_active, topics


@router.post("/questions", status_code=201)
def create_question(data: QuestionIn, _: User = A, db: Session = Depends(get_db)):
    q = Question()
    _apply_question(db, q, data)
    db.add(q)
    db.commit()
    return q_out(q)


@router.put("/questions/{qid}")
def update_question(qid: int, data: QuestionIn, _: User = A, db: Session = Depends(get_db)):
    q = db.get(Question, qid)
    if not q:
        raise _404()
    _apply_question(db, q, data)
    db.commit()
    return q_out(q)


@router.delete("/questions/{qid}")
def delete_question(qid: int, _: User = A, db: Session = Depends(get_db)):
    q = db.get(Question, qid)
    if not q:
        raise _404()
    if db.scalar(select(Answer.id).where(Answer.question_id == qid).limit(1)):
        q.is_active = False  # learners have answered it: keep their history, hide it from practice
        db.commit()
        return {"result": "deactivated"}
    db.delete(q)
    db.commit()
    return {"result": "deleted"}


@router.post("/questions/import")
def import_questions(data: ImportIn, _: User = A, db: Session = Depends(get_db)):
    _check_rights(data)
    rows, errors = im.validate_questions(_parse(data), data.source.strip() or "Imported")
    existing = {(p, t.strip().lower()) for p, t in db.execute(select(Question.part, Question.text)).all()}
    created, dupes, preview = 0, 0, []
    for r in rows:
        if (r["part"], r["text"].lower()) in existing:
            dupes += 1
            continue
        topics, missing = _resolve_topics(db, r["topics"], create=data.create_topics and not data.dry_run)
        if missing and not data.create_topics:
            errors.append({"row": r["row"], "message": f"unknown topics: {', '.join(missing)}", "text": r["text"][:80]})
            continue
        preview.append({"row": r["row"], "part": r["part"], "text": r["text"], "cue_points": r["cue_points"],
                        "topics": [t.name_en for t in topics] + missing, "source": r["source"]})
        if not data.dry_run:
            db.add(Question(part=r["part"], text=r["text"], cue_points=r["cue_points"], topics=topics, source=r["source"]))
        existing.add((r["part"], r["text"].lower()))
        created += 1
    if data.dry_run:
        db.rollback()
    else:
        db.commit()
    return {"dry_run": data.dry_run, "valid": created, "duplicates": dupes, "errors": errors, "preview": preview[:200]}


# ============================================================================ curated dictionary

class WordIn(BaseModel):
    word: str = Field(min_length=1, max_length=80)
    part_of_speech: str = Field(default="", max_length=30)
    ipa: str = Field(default="", max_length=80)
    level: str = Field(default="", pattern="^(|A1|A2|B1|B2|C1|C2)$")
    entry_type: Literal["word", "collocation", "idiom", "phrasal_verb", "expression"] = "word"
    meaning: str = Field(default="", max_length=2000)
    meaning_fa: str = Field(default="", max_length=2000)
    examples: list[str] = Field(default_factory=list, max_length=10)
    synonyms: list[str] = Field(default_factory=list, max_length=20)
    antonyms: list[str] = Field(default_factory=list, max_length=20)
    collocations: list[str] = Field(default_factory=list, max_length=20)
    notes: str = Field(default="", max_length=2000)
    source: str = Field(default="", max_length=120)


def w_out(w: CuratedWord) -> dict:
    from app.api.routes.dictionary import curated_out
    return curated_out(w)


@router.get("/words")
def list_words(q: str | None = None, limit: int = Query(100, le=500), offset: int = 0, _: User = A, db: Session = Depends(get_db)):
    stmt = select(CuratedWord)
    if q:
        stmt = stmt.where(or_(CuratedWord.word.ilike(f"%{q.strip().lower()}%"), CuratedWord.meaning.ilike(f"%{q.strip()}%")))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    return {"items": [w_out(w) for w in db.scalars(stmt.order_by(CuratedWord.word).limit(limit).offset(offset))], "total": total}


def _save_word(db: Session, w: CuratedWord, d: dict) -> None:
    for k, v in d.items():
        if k not in ("row",) and hasattr(w, k):
            setattr(w, k, v)
    w.word = " ".join(w.word.lower().split())


@router.post("/words", status_code=201)
def create_word(data: WordIn, _: User = A, db: Session = Depends(get_db)):
    word = " ".join(data.word.lower().split())
    if db.scalar(select(CuratedWord).where(CuratedWord.word == word)):
        raise HTTPException(409, detail={"code": "duplicate_term", "message": "This word is already in the dictionary.",
                                         "fields": {"word": "duplicate_term"}})
    if not data.meaning and not data.meaning_fa:
        raise HTTPException(422, detail={"code": "validation_error", "message": "Add a meaning.", "fields": {"meaning": "Add a meaning"}})
    w = CuratedWord(word=word)
    _save_word(db, w, data.model_dump())
    db.add(w)
    db.commit()
    return w_out(w)


@router.put("/words/{wid}")
def update_word(wid: int, data: WordIn, _: User = A, db: Session = Depends(get_db)):
    w = db.get(CuratedWord, wid)
    if not w:
        raise _404()
    _save_word(db, w, data.model_dump())
    db.commit()
    return w_out(w)


@router.delete("/words/{wid}", status_code=204)
def delete_word(wid: int, _: User = A, db: Session = Depends(get_db)):
    w = db.get(CuratedWord, wid)
    if w:
        db.delete(w)
        db.commit()


@router.post("/words/import")
def import_words(data: ImportIn, _: User = A, db: Session = Depends(get_db)):
    _check_rights(data)
    rows, errors = im.validate_words(_parse(data), data.source.strip())
    existing = {w.word: w for w in db.scalars(select(CuratedWord))}
    created = updated = 0
    for r in rows:
        if r["word"] in existing:
            updated += 1
            if not data.dry_run:
                _save_word(db, existing[r["word"]], r)
        else:
            created += 1
            if not data.dry_run:
                w = CuratedWord(word=r["word"])
                _save_word(db, w, r)
                db.add(w)
                existing[r["word"]] = w
    if not data.dry_run:
        db.commit()
    return {"dry_run": data.dry_run, "valid": created, "updated": updated, "errors": errors,
            "preview": [{"row": r["row"], "word": r["word"], "level": r["level"], "meaning": r["meaning"] or r["meaning_fa"]} for r in rows[:200]]}


# ============================================================================ library content

class ContentIn(BaseModel):
    kind: Literal["story", "audiobook", "podcast", "reader"]
    level: Literal["A1", "A2", "B1", "B2", "C1", "C2"]
    title: str = Field(min_length=2, max_length=200)
    summary: str = Field(default="", max_length=600)
    body_text: str = Field(default="", max_length=60000)
    expressions_text: str = Field(default="", max_length=5000)
    topics: list[str] = Field(default_factory=list, max_length=6)
    minutes: int = Field(default=0, ge=0, le=180)
    external_url: str = Field(default="", max_length=400)
    attribution: str = Field(default="", max_length=200)
    cue_question_id: int | None = None


def c_out(c: ContentItem) -> dict:
    return {"id": c.id, "slug": c.slug, "kind": c.kind, "level": c.level, "title": c.title, "summary": c.summary,
            "minutes": c.minutes, "source": c.source, "external_url": c.external_url, "attribution": c.attribution,
            "cue_question_id": c.cue_question_id, "topics": [TopicOut.model_validate(t).model_dump() for t in c.topics],
            "body_text": im.body_to_text(c.body), "expressions_text": "\n".join(f"{e['phrase']} = {e['meaning']}" for e in c.expressions)}


def _apply_content(db: Session, c: ContentItem, data: dict) -> None:
    rows, errors = im.validate_content([{**data, "body": data.get("body_text", ""), "expressions": data.get("expressions_text", "")}], data.get("attribution", ""))
    if errors:
        raise HTTPException(422, detail={"code": "validation_error", "message": errors[0]["message"], "fields": {"body_text": errors[0]["message"]}})
    r = rows[0]
    topics, _ = _resolve_topics(db, r["topics"], create=True)
    c.kind, c.level, c.title, c.summary, c.body, c.expressions = r["kind"], r["level"], r["title"], r["summary"], r["body"], r["expressions"]
    c.minutes = data.get("minutes") or r["minutes"]
    c.source, c.external_url, c.attribution, c.topics = r["source"], r["external_url"], r["attribution"], topics
    if "cue_question_id" in data:
        c.cue_question_id = data["cue_question_id"]


def _slug(db: Session, title: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:60] or "item"
    slug, n = base, 2
    while db.scalar(select(ContentItem.id).where(ContentItem.slug == slug)):
        slug, n = f"{base}-{n}", n + 1
    return slug


@router.get("/content")
def list_content(_: User = A, db: Session = Depends(get_db)):
    return [c_out(c) for c in db.scalars(select(ContentItem).order_by(ContentItem.level, ContentItem.title))]


@router.post("/content", status_code=201)
def create_content(data: ContentIn, _: User = A, db: Session = Depends(get_db)):
    c = ContentItem(slug=_slug(db, data.title))
    _apply_content(db, c, data.model_dump())
    db.add(c)
    db.commit()
    return c_out(c)


@router.put("/content/{cid}")
def update_content(cid: int, data: ContentIn, _: User = A, db: Session = Depends(get_db)):
    c = db.get(ContentItem, cid)
    if not c:
        raise _404()
    _apply_content(db, c, data.model_dump())
    db.commit()
    return c_out(c)


@router.delete("/content/{cid}", status_code=204)
def delete_content(cid: int, _: User = A, db: Session = Depends(get_db)):
    c = db.get(ContentItem, cid)
    if c:
        db.delete(c)
        db.commit()


@router.post("/content/import")
def import_content(data: ImportIn, _: User = A, db: Session = Depends(get_db)):
    _check_rights(data)
    rows, errors = im.validate_content(_parse(data), data.source.strip())
    cue_by_text = {q.text.lower(): q.id for q in db.scalars(select(Question).where(Question.part == 2))}
    if not data.dry_run:
        for r in rows:
            topics, _ = _resolve_topics(db, r["topics"], create=data.create_topics)
            db.add(ContentItem(slug=_slug(db, r["title"]), kind=r["kind"], level=r["level"], title=r["title"],
                               summary=r["summary"], body=r["body"], expressions=r["expressions"], minutes=r["minutes"],
                               source=r["source"], external_url=r["external_url"], attribution=r["attribution"],
                               cue_question_id=cue_by_text.get(r["cue"].lower()) if r["cue"] else None, topics=topics))
            db.flush()
        db.commit()
    return {"dry_run": data.dry_run, "valid": len(rows), "errors": errors,
            "preview": [{"row": r["row"], "kind": r["kind"], "level": r["level"], "title": r["title"], "minutes": r["minutes"],
                         "sections": len(r["body"])} for r in rows[:200]]}


# ============================================================================ reference library (RAG)

class DocIn(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    kind: Literal["sample_answer", "band_notes", "vocabulary", "tips", "notes", "writing_task1", "writing_task2", "teacher_evaluation"] = "notes"
    source: str = Field(default="", max_length=120)
    part: int | None = Field(default=None, ge=1, le=3)
    text: str = Field(min_length=20, max_length=500_000)
    is_active: bool = True
    rights_confirmed: bool = False


def d_out(d: KnowledgeDoc, with_text: bool = False) -> dict:
    out = {"id": d.id, "title": d.title, "kind": d.kind, "source": d.source, "part": d.part, "is_active": d.is_active,
           "chunks": len(d.chunks), "characters": len(d.text), "updated_at": d.updated_at}
    if with_text:
        out["text"] = d.text
    return out


@router.get("/docs")
def list_docs(_: User = A, db: Session = Depends(get_db)):
    return [d_out(d) for d in db.scalars(select(KnowledgeDoc).order_by(KnowledgeDoc.updated_at.desc()))]


@router.get("/docs/{did}")
def get_doc(did: int, _: User = A, db: Session = Depends(get_db)):
    d = db.get(KnowledgeDoc, did)
    if not d:
        raise _404()
    return d_out(d, with_text=True)


@router.post("/docs", status_code=201)
def create_doc(data: DocIn, _: User = A, db: Session = Depends(get_db)):
    if not data.rights_confirmed:
        raise HTTPException(422, detail={"code": "rights_required", "message": "Confirm you have the right to use this content.",
                                         "fields": {"rights_confirmed": "rights_required"}})
    d = KnowledgeDoc(**data.model_dump(exclude={"rights_confirmed"}))
    db.add(d)
    db.flush()
    knowledge.rechunk(db, d)
    db.commit()
    return d_out(d)


@router.put("/docs/{did}")
def update_doc(did: int, data: DocIn, _: User = A, db: Session = Depends(get_db)):
    d = db.get(KnowledgeDoc, did)
    if not d:
        raise _404()
    for k, v in data.model_dump(exclude={"rights_confirmed"}).items():
        setattr(d, k, v)
    knowledge.rechunk(db, d)
    db.commit()
    return d_out(d)


@router.delete("/docs/{did}", status_code=204)
def delete_doc(did: int, _: User = A, db: Session = Depends(get_db)):
    d = db.get(KnowledgeDoc, did)
    if d:
        db.delete(d)
        db.commit()
        knowledge.invalidate()


@router.get("/docs-search")
def search_docs(q: str = Query(min_length=2, max_length=300), part: int | None = None, _: User = A, db: Session = Depends(get_db)):
    """Preview what the AI would receive for a question."""
    return (knowledge.search(db, q, k=5, part=part, min_score=0.5)
            + knowledge.search(db, q, k=2, min_score=0.5, kinds={knowledge.TEACHER_KIND}))


# ---------------------------------------------------------------- news (notifications to everyone)
class NewsIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    body: str = Field(default="", max_length=2000)
    link: str = Field(default="", max_length=300)

    @field_validator("link")
    @classmethod
    def safe_link(cls, v: str) -> str:
        v = v.strip()
        # browsers treat a backslash as "/", so "/\x.com" would leave the site just like "//x.com"
        if "\\" in v or any(c.isspace() or ord(c) < 32 for c in v) or (
                v and not (v.startswith("/") and not v.startswith("//")) and not v.startswith("https://")):
            raise ValueError("Use an in-app path like /app/plans or an https:// address.")
        return v


@router.post("/news")
def send_news(data: NewsIn, _: User = A, db: Session = Depends(get_db)):
    from app.services.notifications import broadcast
    sent = broadcast(db, title=data.title.strip(), body=data.body.strip(), link=data.link)
    db.commit()
    return {"sent": sent}


# ---------------------------------------------------------------- members: Premium access given by an admin

def _member(u: User) -> dict:
    return {"id": u.id, "name": u.name, "email": u.email, "premium": has_premium_plan(u),
            "premium_until": u.premium_until, "created_at": u.created_at}


def _waiting(db: Session, ids: list[int]) -> dict[int, int]:
    """How many pieces of work each student has that no teacher has commented on (same pieces as the student's page)."""
    N = TeacherNote
    out: dict[int, int] = {}
    for model, noted in (
        (PracticeSession, select(Answer.session_id).join(N, N.answer_id == Answer.id)),
        (WritingAnswer, select(N.writing_answer_id).where(N.writing_answer_id.is_not(None))),
        (SimAttempt, select(N.sim_attempt_id).where(N.sim_attempt_id.is_not(None))),
        (MockTest, select(N.mock_test_id).where(N.mock_test_id.is_not(None))),
    ):
        stmt = select(model.user_id, func.count()).where(model.user_id.in_(ids), model.id.not_in(noted)).group_by(model.user_id)
        if model is MockTest:
            stmt = stmt.where(MockTest.status == "done")
        for uid, n in db.execute(stmt):
            out[uid] = out.get(uid, 0) + n
    return out


@router.get("/members")
def members(q: str = Query("", max_length=120), _: User = A, db: Session = Depends(get_db)):
    """Users whose name or email matches q; with no q, everyone who has Premium. Most work without a comment first."""
    stmt = select(User).order_by(User.created_at.desc()).limit(30)
    if q.strip():
        like = f"%{q.strip().lower()}%"
        stmt = stmt.where(or_(func.lower(User.email).like(like), func.lower(User.name).like(like)))
    else:
        stmt = stmt.where(User.plan == "premium").limit(200)
    users = list(db.scalars(stmt))
    waiting = _waiting(db, [u.id for u in users])
    return sorted(({**_member(u), "waiting": waiting.get(u.id, 0)} for u in users), key=lambda m: -m["waiting"])


class MemberIn(BaseModel):
    days: int | None = Field(None, ge=0, le=3650)  # 0 = no end date; None = remove Premium


@router.patch("/members/{uid}")
def set_member(uid: int, data: MemberIn, _: User = A, db: Session = Depends(get_db)):
    u = db.get(User, uid)
    if not u:
        raise _404("No such user.")
    if data.days is None:
        u.plan, u.premium_until = "free", None
    else:
        u.plan = "premium"
        u.premium_until = None if data.days == 0 else datetime.now(timezone.utc) + timedelta(days=data.days)
    db.commit()
    return _member(u)


# ---------------------------------------------------------------- visitor numbers and errors

@router.get("/stats")
def site_stats(_: User = A, db: Session = Depends(get_db)):
    return monitor.stats(db)


@router.post("/errors/{eid}/fixed", status_code=204)
def error_fixed(eid: int, _: User = A, db: Session = Depends(get_db)):
    """Hides it from the list; it comes back by itself if it happens again."""
    e = db.get(ErrorEvent, eid)
    if not e:
        raise _404("No such error.")
    e.fixed = True
    db.commit()
