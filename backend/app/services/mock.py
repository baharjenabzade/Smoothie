"""Mock speaking tests: picking the questions, the weekly free allowance and turning the AI grade into a report."""
import random
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.ai.schemas import MockTestOutput
from app.core.config import get_settings
from app.models import MockTest, Question, User
from app.services.bands import clean_criterion, floor_half
from app.services.evaluation import real_corrections, speaking_upgrades
from app.services.metrics import speaking_metrics
from app.services.plans import is_premium

PART1_COUNT, PART3_COUNT = 4, 3
# longest answer the test records for each part, in seconds (the browser stops the recording there)
MAX_SECONDS = {1: 45, 2: 120, 3: 75}
CRITERIA = ("fluency_coherence", "lexical_resource", "grammar", "pronunciation")


def _q(q: Question) -> dict:
    return {"question_id": q.id, "part": q.part, "text": q.text, "cue_points": q.cue_points or []}


def pick_questions(db: Session) -> list[dict]:
    """Part 1: four questions on one everyday topic. Part 2: one cue card. Part 3: three questions that
    discuss the cue card's topic when the bank has them, otherwise any Part 3 questions."""
    active = Question.is_active.is_(True)
    p1 = list(db.scalars(select(Question).where(active, Question.part == 1)))
    p2 = list(db.scalars(select(Question).where(active, Question.part == 2)))
    p3 = list(db.scalars(select(Question).where(active, Question.part == 3)))
    if len(p1) < PART1_COUNT or not p2 or len(p3) < PART3_COUNT:
        raise HTTPException(409, detail={"code": "not_enough_questions",
                                         "message": "There aren't enough questions yet for a full mock test."})
    by_topic: dict[int, list[Question]] = {}
    for q in p1:
        for t in q.topics:
            by_topic.setdefault(t.id, []).append(q)
    groups = [g for g in by_topic.values() if len(g) >= PART1_COUNT]
    part1 = random.sample(random.choice(groups), PART1_COUNT) if groups else random.sample(p1, PART1_COUNT)

    cue = random.choice(p2)
    cue_topics = {t.id for t in cue.topics}
    linked = [q for q in p3 if cue_topics & {t.id for t in q.topics}]
    pool = linked if len(linked) >= PART3_COUNT else p3
    part3 = random.sample(pool, PART3_COUNT)
    return [_q(q) for q in (*part1, cue, *part3)]


def allowance(db: Session, user: User) -> dict:
    """Free plan: a set number of completed tests in any rolling 7 days. Premium: unlimited."""
    if is_premium(user):
        return {"premium": True, "limit": None, "remaining": None, "next_at": None}
    limit = get_settings().free_mock_tests_per_week
    since = datetime.now(timezone.utc) - timedelta(days=7)
    done = list(db.scalars(select(MockTest.finished_at).where(
        MockTest.user_id == user.id, MockTest.status == "done", MockTest.finished_at >= since)
        .order_by(MockTest.finished_at)))
    remaining = max(0, limit - len(done))
    next_at = None
    if remaining == 0 and done:
        first = done[0] if done[0].tzinfo else done[0].replace(tzinfo=timezone.utc)
        next_at = first + timedelta(days=7)
    return {"premium": False, "limit": limit, "remaining": remaining, "next_at": next_at}


def check_allowance(db: Session, user: User) -> None:
    a = allowance(db, user)
    if not a["premium"] and a["remaining"] == 0:
        raise HTTPException(402, detail={
            "code": "quota_reached", "message": "You've used this week's free mock test.",
            "kind": "mock_test", "limit": a["limit"], "next_at": a["next_at"].isoformat() if a["next_at"] else None,
            "retryable": False})


def build_report(test: MockTest, out: MockTestOutput, clip_stats: list[dict], feedback_language: str) -> None:
    bands: dict[str, float] = {}
    for key in CRITERIA:
        b = clean_criterion(getattr(out, key).band)
        if b is None:
            from app.ai.provider import AIError
            raise AIError("ai_malformed", "The AI returned an invalid band score. Try again.")
        bands[key] = b
    overall = floor_half(sum(bands.values()) / len(CRITERIA))

    transcripts = list(out.transcripts[:len(test.questions)])
    transcripts += [""] * (len(test.questions) - len(transcripts))
    per_answer = []
    for q, text, st in zip(test.questions, transcripts, clip_stats):
        per_answer.append(speaking_metrics(text, st.get("duration_seconds"), st.get("pauses"), st.get("long_pauses")) or {})
    total_secs = sum(m.get("duration_seconds", 0) for m in per_answer)
    total_words = sum(m.get("words", 0) for m in per_answer)
    total = {"words": total_words, "fillers": sum(m.get("fillers", 0) for m in per_answer),
             "duration_seconds": round(total_secs, 1),
             "pauses": sum(m.get("pauses", 0) for m in per_answer),
             "long_pauses": sum(m.get("long_pauses", 0) for m in per_answer)}
    if total_secs >= 10:
        total["wpm"] = round(total_words / (total_secs / 60))

    comments = {c.part: c.comment for c in out.part_comments if c.part in (1, 2, 3)}
    test.overall_band = overall
    test.bands = bands
    test.metrics = {"answers": per_answer, "total": total}
    test.feedback = {
        "is_relevant": out.is_relevant,
        "feedback_language": feedback_language,
        "criteria": {k: {"band": bands[k], "comment": getattr(out, k).comment} for k in CRITERIA},
        "part_comments": {str(p): comments.get(p, "") for p in (1, 2, 3)},
        "part_bands": None,
        "examiner_summary": out.examiner_summary,
        "strengths": out.strengths[:4],
        "priorities": out.priorities[:4],
        "corrections": real_corrections(out.corrections, 8),
        "vocabulary_upgrades": speaking_upgrades(out.vocabulary_upgrades),
        "pronunciation_issues": [p.model_dump() for p in out.pronunciation_issues[:6]],
        "transcripts": transcripts,
        "limitations": out.limitations,
    }
    test.status = "done"
    test.finished_at = datetime.now(timezone.utc)


def summary(t: MockTest) -> dict:
    return {"id": t.id, "status": t.status, "overall_band": t.overall_band, "bands": t.bands,
            "created_at": t.created_at, "finished_at": t.finished_at}


def count_in_progress(db: Session, user: User) -> int:
    return db.scalar(select(func.count()).select_from(MockTest).where(
        MockTest.user_id == user.id, MockTest.status == "in_progress")) or 0
