"""Graded stories, audiobooks, podcasts and readers (A1-C2)."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db import get_db
from app.models import ContentItem, ContentProgress, Question, Topic, User
from app.schemas import QuestionOut, TopicOut

router = APIRouter(prefix="/listen", tags=["listen"])
LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]


def _summary(c: ContentItem, done: set[int]) -> dict:
    return {"id": c.id, "slug": c.slug, "kind": c.kind, "level": c.level, "title": c.title, "summary": c.summary,
            "minutes": c.minutes, "source": c.source, "external_url": c.external_url, "attribution": c.attribution,
            "topics": [TopicOut.model_validate(t).model_dump() for t in c.topics], "completed": c.id in done}


def _done(db: Session, user: User) -> set[int]:
    return set(db.scalars(select(ContentProgress.content_id).where(ContentProgress.user_id == user.id)))


@router.get("")
def list_content(
    kind: str | None = Query(None, pattern="^(story|audiobook|podcast|reader)$"),
    level: list[str] | None = Query(None),
    topic: str | None = Query(None, max_length=60),
    q: str | None = Query(None, max_length=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(ContentItem)
    if kind:
        stmt = stmt.where(ContentItem.kind == kind)
    if level:
        stmt = stmt.where(ContentItem.level.in_([lv for lv in level if lv in LEVELS]))
    if topic:
        stmt = stmt.where(ContentItem.topics.any(Topic.slug == topic))
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(ContentItem.title.ilike(like), ContentItem.summary.ilike(like)))
    rows = list(db.scalars(stmt))
    rows.sort(key=lambda c: (c.source != "original", LEVELS.index(c.level) if c.level in LEVELS else 9, c.id))
    done = _done(db, user)
    return {"items": [_summary(c, done) for c in rows]}


@router.get("/{slug}")
def get_content(slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = db.scalar(select(ContentItem).where(ContentItem.slug == slug))
    if not c:
        raise HTTPException(404, detail={"code": "not_found", "message": "Not found."})
    data = _summary(c, _done(db, user))
    data["body"] = c.body
    data["expressions"] = c.expressions
    cue = db.get(Question, c.cue_question_id) if c.cue_question_id else None
    data["cue_question"] = QuestionOut.model_validate(cue).model_dump() if cue else None
    return data


@router.post("/{slug}/complete", status_code=204)
def complete(slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = db.scalar(select(ContentItem).where(ContentItem.slug == slug))
    if not c:
        raise HTTPException(404, detail={"code": "not_found", "message": "Not found."})
    db.add(ContentProgress(user_id=user.id, content_id=c.id))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()  # already marked
