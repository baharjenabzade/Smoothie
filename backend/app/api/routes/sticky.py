"""A learner's own sticky notes on a story, an answer or a report. Private: teachers don't see them."""
from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, StringConstraints, field_validator
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db import get_db
from app.models import StickyNote, User

router = APIRouter(prefix="/notes", tags=["notes"])
MAX_NOTES = 1000

# the pages that take notes; the saved path is also the link back, so nothing else gets in
Page = Annotated[str, StringConstraints(
    max_length=140, pattern=r"^/app/(listen/[a-z0-9-]{1,120}|(stories|history|mock|writing/answers)/[1-9][0-9]{0,9})$")]
NoteText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
Color = Literal["peach", "coral", "violet"]


class NoteEdit(BaseModel):
    text: NoteText
    color: Color = "peach"


class NoteNew(NoteEdit):
    page: Page
    title: Annotated[str, StringConstraints(strip_whitespace=True)] = ""
    quote: Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)] = ""
    nth: int = Field(default=0, ge=0, le=10_000)

    @field_validator("title")
    @classmethod
    def _short(cls, v: str) -> str:
        return v[:200]  # a long question is only a label here


class NoteOut(NoteEdit):
    id: int
    page: str
    title: str
    quote: str
    nth: int
    created_at: datetime


def _out(n: StickyNote) -> NoteOut:
    at = n.created_at if n.created_at.tzinfo else n.created_at.replace(tzinfo=timezone.utc)  # SQLite drops the zone
    return NoteOut(id=n.id, page=n.page, title=n.title, quote=n.quote, nth=n.nth, text=n.text, color=n.color, created_at=at)


def _owned(db: Session, user: User, note_id: int) -> StickyNote:
    n = db.get(StickyNote, note_id)
    if not n or n.user_id != user.id:
        raise HTTPException(404, detail={"code": "not_found", "message": "Note not found."})
    return n


def drop_notes(db: Session, user: User, page: str) -> None:
    """The story or session is being deleted: its notes go too, so a reused id can't bring them back."""
    db.execute(delete(StickyNote).where(StickyNote.user_id == user.id, StickyNote.page == page))


@router.get("", response_model=list[NoteOut])
def list_notes(page: str | None = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = select(StickyNote).where(StickyNote.user_id == user.id)
    if page is not None:
        q = q.where(StickyNote.page == page)
    return [_out(n) for n in db.scalars(q.order_by(StickyNote.created_at.desc(), StickyNote.id.desc()))]


@router.post("", response_model=NoteOut, status_code=201)
def add_note(data: NoteNew, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if db.scalar(select(func.count()).select_from(StickyNote).where(StickyNote.user_id == user.id)) >= MAX_NOTES:
        raise HTTPException(409, detail={"code": "notes_full", "message": "Delete some old notes first."})
    n = StickyNote(user_id=user.id, **data.model_dump())
    db.add(n)
    db.commit()
    return _out(n)


@router.put("/{note_id}", response_model=NoteOut)
def edit_note(note_id: int, data: NoteEdit, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = _owned(db, user, note_id)
    n.text, n.color = data.text, data.color
    db.commit()
    return _out(n)


@router.delete("/{note_id}", status_code=204)
def delete_note(note_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.delete(_owned(db, user, note_id))
    db.commit()
