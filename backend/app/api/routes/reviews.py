"""Learner reviews of Smoothie: real ratings from signed-in users, shown on the homepage.

Only the reviewer's first name and last initial are public, plus how many answers they have practised
(a quiet authenticity signal). Admins can hide a review; nothing is ever written on a user's behalf.
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.routes.studio import require_admin
from app.core.deps import get_current_user
from app.core.ratelimit import limiter
from app.db import get_db
from app.models import Answer, PracticeSession, Review, User

router = APIRouter(tags=["reviews"])


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    text: str = Field(min_length=20, max_length=600)
    context: str = Field(default="", max_length=60)


def public_name(name: str) -> str:
    parts = [p for p in name.strip().split() if p]
    if not parts:
        return "Smoothie learner"
    return parts[0] if len(parts) == 1 else f"{parts[0]} {parts[-1][0].upper()}."


def _answers(db: Session, user_id: int) -> int:
    return db.scalar(select(func.count(Answer.id)).join(PracticeSession).where(PracticeSession.user_id == user_id)) or 0


def _out(db: Session, r: Review, admin: bool = False) -> dict:
    out = {"id": r.id, "name": public_name(r.user.name), "rating": r.rating, "text": r.text, "context": r.context,
           "answers": _answers(db, r.user_id), "created_at": r.created_at, "updated_at": r.updated_at}
    if admin:
        out.update(hidden=r.hidden, user_id=r.user_id)
    return out


@router.get("/reviews")
def public_reviews(limit: int = Query(12, ge=1, le=50), db: Session = Depends(get_db)):
    visible = select(Review).where(Review.hidden.is_(False))
    count = db.scalar(select(func.count()).select_from(visible.subquery())) or 0
    avg = db.scalar(select(func.avg(Review.rating)).where(Review.hidden.is_(False)))
    rows = db.scalars(visible.order_by(Review.rating.desc(), Review.updated_at.desc()).limit(limit))
    return {"items": [_out(db, r) for r in rows], "count": count, "average": round(float(avg), 1) if avg else None}


@router.get("/reviews/mine")
def my_review(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = db.scalar(select(Review).where(Review.user_id == user.id))
    return _out(db, r) | {"hidden": r.hidden} if r else None


@router.put("/reviews/mine")
def save_my_review(data: ReviewIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    limiter.check(f"review:{user.id}", 10, 3600)
    r = db.scalar(select(Review).where(Review.user_id == user.id))
    now = datetime.now(timezone.utc)
    if r is None:
        r = Review(user_id=user.id, rating=data.rating, text=data.text.strip(), context=data.context.strip())
        db.add(r)
    else:
        r.rating, r.text, r.context, r.updated_at = data.rating, data.text.strip(), data.context.strip(), now
    db.commit()
    db.refresh(r)
    return _out(db, r) | {"hidden": r.hidden}


@router.delete("/reviews/mine", status_code=status.HTTP_204_NO_CONTENT)
def delete_my_review(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = db.scalar(select(Review).where(Review.user_id == user.id))
    if r:
        db.delete(r)
        db.commit()


class ReviewModeration(BaseModel):
    hidden: bool


@router.get("/studio/reviews")
def all_reviews(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(select(Review).order_by(Review.updated_at.desc()).limit(200))
    return [_out(db, r, admin=True) for r in rows]


@router.patch("/studio/reviews/{review_id}")
def moderate_review(review_id: int, data: ReviewModeration, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    r = db.get(Review, review_id)
    if not r:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "not_found", "message": "Review not found."})
    r.hidden = data.hidden
    db.commit()
    return _out(db, r, admin=True)
