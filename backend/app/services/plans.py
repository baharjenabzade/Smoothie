"""Free vs Premium plans and free-plan daily quotas."""
import secrets
import string
from datetime import datetime, time, timezone

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Answer, PracticeSession, UsageEvent, User, WritingAnswer

QUOTA_KINDS = ("text_evaluation", "voice_evaluation", "story_adapt", "sample_answer", "vocab_generate", "dictionary_ai", "writing_evaluation")


def is_premium(user: User) -> bool:
    return get_settings().open_beta or has_premium_plan(user)


def has_premium_plan(user: User) -> bool:
    """Premium bought or granted by an admin, ignoring the open beta."""
    if user.plan != "premium":
        return False
    if user.premium_until is None:
        return True
    until = user.premium_until if user.premium_until.tzinfo else user.premium_until.replace(tzinfo=timezone.utc)
    return until > datetime.now(timezone.utc)


def _today_start() -> datetime:
    return datetime.combine(datetime.now(timezone.utc).date(), time.min, tzinfo=timezone.utc)


def limits() -> dict[str, int]:
    s = get_settings()
    return {
        "text_evaluation": s.free_text_evaluations_per_day,
        "voice_evaluation": s.free_voice_evaluations_per_day,
        "story_adapt": s.free_story_adaptations_per_day,
        "sample_answer": s.free_sample_answers_per_day,
        "vocab_generate": s.free_vocab_generations_per_day,
        "dictionary_ai": s.free_dictionary_ai_per_day,
        "writing_evaluation": s.free_writing_evaluations_per_day,
    }


def usage_today(db: Session, user: User, kind: str) -> int:
    start = _today_start()
    if kind in ("text_evaluation", "voice_evaluation"):
        mode = "text" if kind == "text_evaluation" else "voice"
        return db.scalar(select(func.count()).select_from(Answer).join(PracticeSession).where(
            PracticeSession.user_id == user.id, Answer.input_mode == mode, Answer.created_at >= start)) or 0
    if kind == "writing_evaluation":
        return db.scalar(select(func.count()).select_from(WritingAnswer).where(
            WritingAnswer.user_id == user.id, WritingAnswer.created_at >= start)) or 0
    return db.scalar(select(func.count()).select_from(UsageEvent).where(
        UsageEvent.user_id == user.id, UsageEvent.kind == kind, UsageEvent.created_at >= start)) or 0


def check_quota(db: Session, user: User, kind: str) -> None:
    if is_premium(user):
        return
    limit = limits()[kind]
    if usage_today(db, user, kind) >= limit:
        if user.ai_credits > 0:
            # Spent in the request's own transaction, so a request that fails before commit keeps the credit.
            user.ai_credits -= 1
            return
        raise HTTPException(402, detail={
            "code": "quota_reached", "message": "You've used today's free limit for this feature.",
            "kind": kind, "limit": limit, "retryable": False})


def record_usage(db: Session, user: User, kind: str) -> None:
    db.add(UsageEvent(user_id=user.id, kind=kind))


def periods() -> list[dict]:
    """The Premium packages: how many months, and the price of the whole package."""
    s = get_settings()
    return [{"months": 1, "price": s.price_monthly}, {"months": 3, "price": s.price_3_months},
            {"months": 6, "price": s.price_6_months}, {"months": 9, "price": s.price_9_months},
            {"months": 12, "price": s.price_yearly}]


def plan_summary(db: Session, user: User) -> dict:
    s = get_settings()
    premium = is_premium(user)
    return {
        "plan": "premium" if premium else "free",
        "premium_until": user.premium_until if premium else None,
        "limits": limits(),  # of the free plan, also for Premium: the plans page compares the two
        "mock_tests_per_week": s.free_mock_tests_per_week,
        "usage": {k: usage_today(db, user, k) for k in QUOTA_KINDS},
        "ai_credits": user.ai_credits,
        "prices": {"currency": s.price_currency, "periods": periods()},
        "open_beta": s.open_beta,
        "payments_connected": s.payments_provider != "none" and bool(s.zarinpal_merchant_id),
    }


def new_code(prefix: str = "", length: int = 8) -> str:
    alphabet = string.ascii_uppercase + string.digits
    alphabet = "".join(c for c in alphabet if c not in "O0I1")  # avoid look-alikes
    return prefix + "".join(secrets.choice(alphabet) for _ in range(length))


def ensure_referral_code(db: Session, user: User) -> str:
    if not user.referral_code:
        while True:
            code = new_code(length=7)
            if not db.scalar(select(User.id).where(User.referral_code == code)):
                break
        user.referral_code = code
        db.flush()
    return user.referral_code
