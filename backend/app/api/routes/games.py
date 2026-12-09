"""Games in the Missions area. First game: the weekly vocabulary quiz with a leaderboard."""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.core.ratelimit import limiter
from app.db import get_db
from app.models import PointsEvent, User, VocabQuizAttempt
from app.services import vocab_quiz as vq
from app.services.community import display_name

router = APIRouter(prefix="/games", tags=["games"])
BOARD_SIZE = 10


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)  # SQLite hands datetimes back without a zone


def _mine(db: Session, user: User, week: str, lock: bool = False) -> VocabQuizAttempt | None:
    stmt = select(VocabQuizAttempt).where(VocabQuizAttempt.user_id == user.id, VocabQuizAttempt.week == week)
    return db.scalar(stmt.with_for_update() if lock else stmt)


def _finished(week: str):
    return select(VocabQuizAttempt).where(VocabQuizAttempt.week == week, VocabQuizAttempt.finished_at.is_not(None))


def _rank(db: Session, a: VocabQuizAttempt) -> int:
    """1 + players with a higher score, or the same score finished earlier."""
    ahead = db.scalar(select(func.count()).select_from(_finished(a.week).where(or_(
        VocabQuizAttempt.score > a.score,
        (VocabQuizAttempt.score == a.score) & (VocabQuizAttempt.finished_at < a.finished_at))).subquery()))
    return (ahead or 0) + 1


def _board(db: Session, week: str, user: User, size: int) -> list[dict]:
    rows = db.execute(_finished(week).add_columns(User)
                      .join(User, User.id == VocabQuizAttempt.user_id)
                      .order_by(VocabQuizAttempt.score.desc(), VocabQuizAttempt.finished_at)
                      .limit(size)).all()
    return [{"rank": i + 1, "name": display_name(u), "score": a.score, "correct": a.correct, "me": u.id == user.id}
            for i, (a, u) in enumerate(rows)]


def _attempt_out(db: Session, a: VocabQuizAttempt | None) -> dict | None:
    if not a:
        return None
    done = a.finished_at is not None
    return {"answered": len(a.answers), "score": a.score, "correct": a.correct, "finished": done,
            "rank": _rank(db, a) if done else None}


@router.get("/vocab-quiz")
def vocab_quiz(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    week = vq.week_key()
    start, end = vq.week_bounds()
    last_week = vq.week_key(start - timedelta(days=1))
    players = db.scalar(select(func.count()).select_from(_finished(week).subquery())) or 0
    return {"week": week, "ends_at": end, "total": vq.QUESTIONS_PER_WEEK, "players": players,
            "attempt": _attempt_out(db, _mine(db, user, week)),
            "leaderboard": _board(db, week, user, BOARD_SIZE),
            "last_week": _board(db, last_week, user, 3)}


@router.post("/vocab-quiz/start")
def start_vocab_quiz(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    week = vq.week_key()
    a = _mine(db, user, week)
    if a is None:
        a = VocabQuizAttempt(user_id=user.id, week=week, answers=[])
        db.add(a)
        try:
            db.commit()
        except IntegrityError:  # a second tab started it at the same moment
            db.rollback()
            a = _mine(db, user, week)
    if a.finished_at is not None:
        raise HTTPException(409, detail={"code": "quiz_done", "message": "You've already played this week's quiz."})
    # resuming: the clock for the current question restarts now, so leaving doesn't cost or gain time
    a.last_at = datetime.now(timezone.utc)
    db.commit()
    i = len(a.answers)
    return {"total": vq.QUESTIONS_PER_WEEK, "answered": i, "score": a.score,
            "question": vq.public_question(vq.questions(week)[i], i)}


class AnswerIn(BaseModel):
    index: int = Field(ge=0, lt=vq.QUESTIONS_PER_WEEK)
    choice: str = Field(min_length=1, max_length=200)


@router.post("/vocab-quiz/answer")
def answer_vocab_quiz(data: AnswerIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    limiter.check(f"vocabquiz:{user.id}", 60, 600)
    week = vq.week_key()
    a = _mine(db, user, week, lock=True)
    if a is None or a.finished_at is not None:
        raise HTTPException(409, detail={"code": "quiz_not_started", "message": "Start this week's quiz first."})
    if data.index != len(a.answers):  # double tap or a stale tab: only the current question counts
        raise HTTPException(409, detail={"code": "quiz_out_of_step", "message": "That question was already answered."})
    qs = vq.questions(week)
    q = qs[data.index]
    if data.choice not in q["options"]:
        raise HTTPException(422, detail={"code": "bad_choice", "message": "Pick one of the two options."})
    now = datetime.now(timezone.utc)
    seconds = (now - _aware(a.last_at)).total_seconds()
    correct = data.choice == q["answer"]
    pts = vq.points_for(correct, seconds)
    a.answers = [*a.answers, {"choice": data.choice, "correct": correct, "ms": int(seconds * 1000), "points": pts}]
    a.score += pts
    a.correct += int(correct)
    a.last_at = now
    finished = len(a.answers) == vq.QUESTIONS_PER_WEEK
    if finished:
        a.finished_at = now
        if a.correct:
            db.add(PointsEvent(user_id=user.id, kind="game", ref=f"vocabquiz:{week}",
                               points=a.correct * vq.SMOOTHIE_POINTS_PER_CORRECT))
    db.commit()
    nxt = None if finished else vq.public_question(qs[data.index + 1], data.index + 1)
    return {"correct": correct, "answer": q["answer"], "meaning": q["meaning"], "points": pts, "score": a.score,
            "correct_total": a.correct, "finished": finished, "next": nxt,
            "rank": _rank(db, a) if finished else None,
            "smoothie_points": a.correct * vq.SMOOTHIE_POINTS_PER_CORRECT if finished else 0}
