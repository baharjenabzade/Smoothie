from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db import get_db
from app.models import Notification, User
from app.services import exam_review
from app.services import notifications as svc

router = APIRouter(prefix="/notifications", tags=["notifications"])


class NotificationOut(BaseModel):
    id: int
    kind: str
    data: dict
    title: str
    body: str
    link: str
    created_at: datetime
    read: bool


class ReadIn(BaseModel):
    ids: list[int] | None = Field(default=None, max_length=200)  # None: mark everything read


@router.get("")
def list_notifications(limit: int = Query(50, ge=1, le=100), user: User = Depends(get_current_user),
                       db: Session = Depends(get_db)):
    rows = db.scalars(select(Notification).where(Notification.user_id == user.id)
                      .order_by(Notification.created_at.desc(), Notification.id.desc()).limit(limit))
    items = [NotificationOut(id=n.id, kind=n.kind, data=n.data or {}, title=n.title, body=n.body, link=n.link,
                             # SQLite hands back naive datetimes; they are UTC
                             created_at=n.created_at if n.created_at.tzinfo else n.created_at.replace(tzinfo=timezone.utc),
                             read=n.read_at is not None) for n in rows]
    return {"items": items, "unread": svc.unread_count(db, user.id)}


@router.get("/unread")
def unread(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    exam_review.remind(db, user)  # the app asks for this every minute, so no scheduler is needed
    return {"unread": svc.unread_count(db, user.id)}


@router.post("/read", status_code=204)
def read(data: ReadIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    svc.mark_read(db, user.id, data.ids)
    db.commit()
