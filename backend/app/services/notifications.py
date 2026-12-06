"""In-app notifications: partner requests, room messages, discounts, Premium, referrals and admin news.

Callers add notifications inside their own transaction and commit as usual.
"""
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, insert, select, update
from sqlalchemy.orm import Session

from app.models import Notification, User


KEEP_READ = timedelta(days=90)


def notify(db: Session, user_id: int, kind: str, *, actor_id: int | None = None, data: dict | None = None,
           title: str = "", body: str = "", link: str = "") -> None:
    db.add(Notification(user_id=user_id, actor_id=actor_id, kind=kind, data=data or {}, title=title, body=body, link=link))


def notify_once(db: Session, user_id: int, kind: str, key: str, value, **kw) -> None:
    """Like notify, but while an unread one with the same data[key] exists, only refresh it (no pile-up per room)."""
    existing = next((n for n in db.scalars(select(Notification).where(
        Notification.user_id == user_id, Notification.kind == kind, Notification.read_at.is_(None)))
        if (n.data or {}).get(key) == value), None)
    if existing:
        existing.data = {**(kw.get("data") or {})}
        existing.actor_id = kw.get("actor_id")
        existing.created_at = datetime.now(timezone.utc)
    else:
        notify(db, user_id, kind, **kw)


def broadcast(db: Session, *, title: str, body: str, link: str = "") -> int:
    """Admin news, copied to every account that exists now."""
    # shortcut: one row per user; fine for thousands of users, move to a shared table + read receipts beyond that
    ids = list(db.scalars(select(User.id)))
    if ids:
        db.execute(insert(Notification), [{"user_id": i, "kind": "news", "data": {}, "title": title, "body": body,
                                           "link": link, "created_at": datetime.now(timezone.utc)} for i in ids])
    return len(ids)


def unread_count(db: Session, user_id: int) -> int:
    return db.scalar(select(func.count()).select_from(Notification).where(
        Notification.user_id == user_id, Notification.read_at.is_(None))) or 0


def forget_actor(db: Session, user_id: int, actor_id: int) -> None:
    """After a block: drop what the blocked learner sent this user (names, request messages)."""
    db.execute(delete(Notification).where(Notification.user_id == user_id, Notification.actor_id == actor_id))


def mark_read(db: Session, user_id: int, ids: list[int] | None) -> None:
    # read notifications are kept for KEEP_READ, then removed
    db.execute(delete(Notification).where(Notification.user_id == user_id, Notification.read_at.is_not(None),
                                          Notification.read_at < datetime.now(timezone.utc) - KEEP_READ))
    stmt = update(Notification).where(Notification.user_id == user_id, Notification.read_at.is_(None))
    if ids is not None:
        stmt = stmt.where(Notification.id.in_(ids))
    db.execute(stmt.values(read_at=datetime.now(timezone.utc)))
