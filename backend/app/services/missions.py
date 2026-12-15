"""Missions and points.

Every mission is checked against real stored activity at claim time, and every reward has a unique
ledger `ref`, so nothing can be claimed twice or without doing the work.
"""
from dataclasses import dataclass
from datetime import datetime, time, timedelta, timezone
from typing import Callable

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import (
    Answer, ClubMember, ClubPost, ContentProgress, DiscountCode, PointsEvent, PracticeSession, RoomMessage,
    Story, TopicGroup, UsageEvent, User, VocabularyItem,
)
from app.services.plans import new_code


def _now() -> datetime:
    return datetime.now(timezone.utc)


def period_bounds(period: str) -> tuple[datetime, datetime | None, str]:
    """(start, end, key) of the current period."""
    today = _now().date()
    if period == "daily":
        start = datetime.combine(today, time.min, tzinfo=timezone.utc)
        return start, start + timedelta(days=1), today.isoformat()
    if period == "weekly":
        monday = today - timedelta(days=today.weekday())
        start = datetime.combine(monday, time.min, tzinfo=timezone.utc)
        iso = monday.isocalendar()
        return start, start + timedelta(days=7), f"{iso.year}-W{iso.week:02d}"
    return datetime(2000, 1, 1, tzinfo=timezone.utc), None, "once"


def _answers(db, u, start, parts=False, mode=None):
    q = select(PracticeSession.part if parts else func.count()).select_from(Answer).join(PracticeSession).where(
        PracticeSession.user_id == u.id, Answer.created_at >= start)
    if mode:
        q = q.where(Answer.input_mode == mode)
    return set(db.scalars(q.distinct())) if parts else (db.scalar(q) or 0)


def _count(db, model, u, start, *extra, user_col="user_id", date_col="created_at"):
    return db.scalar(select(func.count()).select_from(model).where(
        getattr(model, user_col) == u.id, getattr(model, date_col) >= start, *extra)) or 0


@dataclass(frozen=True)
class Mission:
    key: str
    period: str          # daily | weekly | once
    points: int
    target: int
    progress: Callable[[Session, User, datetime], int]


MISSIONS: list[Mission] = [
    Mission("daily_answer", "daily", 10, 1, lambda db, u, s: _answers(db, u, s)),
    Mission("daily_words", "daily", 5, 3, lambda db, u, s: _count(db, VocabularyItem, u, s)),
    Mission("daily_listen", "daily", 5, 1, lambda db, u, s: _count(db, ContentProgress, u, s, date_col="completed_at")),
    Mission("daily_lookup", "daily", 5, 3, lambda db, u, s: _count(db, UsageEvent, u, s, UsageEvent.kind == "dictionary_lookup")),
    Mission("weekly_answers", "weekly", 40, 5, lambda db, u, s: _answers(db, u, s)),
    Mission("weekly_parts", "weekly", 30, 3, lambda db, u, s: len(_answers(db, u, s, parts=True))),
    Mission("weekly_voice", "weekly", 20, 2, lambda db, u, s: _answers(db, u, s, mode="voice")),
    Mission("weekly_community", "weekly", 20, 3, lambda db, u, s: _count(db, RoomMessage, u, s) + _count(db, ClubPost, u, s)),
    Mission("once_story", "once", 20, 1, lambda db, u, s: _count(db, Story, u, s)),
    Mission("once_group", "once", 15, 1, lambda db, u, s: _count(db, TopicGroup, u, s)),
    Mission("once_club", "once", 15, 1, lambda db, u, s: _count(db, ClubMember, u, s, date_col="joined_at")),
]
BY_KEY = {m.key: m for m in MISSIONS}

REFERRAL_POINTS = 100      # to the inviter, once the friend completes a first evaluated answer
WELCOME_POINTS = 50        # to the invited friend, after their first evaluated answer
REWARDS = [                # points -> % off one Premium purchase
    {"percent": 10, "points": 500},
    {"percent": 20, "points": 1000},
    {"percent": 30, "points": 1500},
]
CODE_DAYS = 90
AI_PACKS = [               # points -> AI credits, one credit = one AI use past the daily free limit
    {"credits": 5, "points": 150},
    {"credits": 15, "points": 400},
]


def balance(db: Session, user: User) -> int:
    return db.scalar(select(func.coalesce(func.sum(PointsEvent.points), 0)).where(PointsEvent.user_id == user.id)) or 0


def _claimed(db: Session, user: User) -> set[str]:
    return set(db.scalars(select(PointsEvent.ref).where(PointsEvent.user_id == user.id)))


def _has_answer(db: Session, user_id: int) -> bool:
    return bool(db.scalar(select(Answer.id).join(PracticeSession).where(PracticeSession.user_id == user_id).limit(1)))


def referral_rewards(db: Session, user: User) -> list[dict]:
    """Claimable/claimed rewards from friends this user invited, plus the welcome bonus."""
    claimed = _claimed(db, user)
    out = []
    for friend in db.scalars(select(User).where(User.referred_by_id == user.id).order_by(User.created_at)):
        ref = f"referral:{friend.id}"
        out.append({"ref": ref, "kind": "referral", "friend": friend.name.split(" ")[0], "points": REFERRAL_POINTS,
                    "ready": _has_answer(db, friend.id), "claimed": ref in claimed})
    if user.referred_by_id:
        out.append({"ref": "welcome", "kind": "welcome", "friend": None, "points": WELCOME_POINTS,
                    "ready": _has_answer(db, user.id), "claimed": "welcome" in claimed})
    return out


def overview(db: Session, user: User) -> dict:
    claimed = _claimed(db, user)
    missions = []
    for m in MISSIONS:
        start, end, key = period_bounds(m.period)
        ref = f"mission:{m.key}:{key}"
        progress = m.progress(db, user, start)
        missions.append({"key": m.key, "period": m.period, "points": m.points, "target": m.target,
                         "progress": min(progress, m.target), "claimed": ref in claimed, "ends_at": end})
    codes = db.scalars(select(DiscountCode).where(DiscountCode.user_id == user.id).order_by(DiscountCode.created_at.desc()))
    history = db.scalars(select(PointsEvent).where(PointsEvent.user_id == user.id)
                         .order_by(PointsEvent.created_at.desc()).limit(20))
    return {
        "balance": balance(db, user),
        "missions": missions,
        "referrals": referral_rewards(db, user),
        "rewards": REWARDS,
        "ai_packs": AI_PACKS,
        "ai_credits": user.ai_credits,
        "codes": [{"code": c.code, "percent": c.percent, "expires_at": c.expires_at, "used": c.used_at is not None}
                  for c in codes],
        "history": [{"kind": e.kind, "ref": e.ref, "points": e.points, "created_at": e.created_at} for e in history],
    }


def _add(db: Session, user: User, kind: str, ref: str, points: int) -> None:
    db.add(PointsEvent(user_id=user.id, kind=kind, ref=ref, points=points))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, detail={"code": "already_claimed", "message": "This reward was already claimed."})


def claim_mission(db: Session, user: User, key: str) -> int:
    m = BY_KEY.get(key)
    if not m:
        raise HTTPException(404, detail={"code": "not_found", "message": "Mission not found."})
    start, _, pkey = period_bounds(m.period)
    if m.progress(db, user, start) < m.target:
        raise HTTPException(400, detail={"code": "mission_incomplete", "message": "This mission isn't complete yet."})
    _add(db, user, "mission", f"mission:{m.key}:{pkey}", m.points)
    return m.points


def claim_referral(db: Session, user: User, ref: str) -> int:
    item = next((r for r in referral_rewards(db, user) if r["ref"] == ref), None)
    if not item:
        raise HTTPException(404, detail={"code": "not_found", "message": "Reward not found."})
    if not item["ready"]:
        raise HTTPException(400, detail={"code": "mission_incomplete", "message": "Your friend hasn't completed a first answer yet."})
    _add(db, user, "referral", ref, item["points"])
    return item["points"]


def redeem(db: Session, user: User, percent: int) -> DiscountCode:
    reward = next((r for r in REWARDS if r["percent"] == percent), None)
    if not reward:
        raise HTTPException(404, detail={"code": "not_found", "message": "Reward not found."})
    if balance(db, user) < reward["points"]:
        raise HTTPException(400, detail={"code": "not_enough_points", "message": "You don't have enough points yet."})
    code = DiscountCode(user_id=user.id, code=new_code("SMOOTH-", 6), percent=percent, points_cost=reward["points"],
                        expires_at=_now() + timedelta(days=CODE_DAYS))
    db.add(code)
    db.flush()
    db.add(PointsEvent(user_id=user.id, kind="redeem", ref=f"redeem:{code.code}", points=-reward["points"]))
    from app.services.notifications import notify
    notify(db, user.id, "discount", data={"code": code.code, "percent": percent,
                                          "expires_at": code.expires_at.isoformat()}, link="/app/plans")
    db.commit()
    return code


def redeem_credits(db: Session, user: User, credits: int) -> int:
    pack = next((p for p in AI_PACKS if p["credits"] == credits), None)
    if not pack:
        raise HTTPException(404, detail={"code": "not_found", "message": "Reward not found."})
    if balance(db, user) < pack["points"]:
        raise HTTPException(400, detail={"code": "not_enough_points", "message": "You don't have enough points yet."})
    db.add(PointsEvent(user_id=user.id, kind="redeem", ref=f"credits:{new_code(length=10)}", points=-pack["points"]))
    user.ai_credits += credits
    db.commit()
    return user.ai_credits
