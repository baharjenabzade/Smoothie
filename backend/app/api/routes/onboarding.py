"""Placement test (open to visitors) and the first-visit questionnaire."""
from datetime import date, datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import client_ip, get_current_user, session_user
from app.core.ratelimit import limiter
from app.db import get_db
from app.models import User
from app.schemas import UserOut, _half_band
from app.services import level_test

router = APIRouter(tags=["onboarding"])

HEARD = Literal["instagram", "telegram", "friend", "google", "youtube", "teacher", "other"]


@router.get("/level-test")
def get_level_test():
    return {"questions": level_test.public()}


class LevelAnswers(BaseModel):
    answers: dict[str, str] = Field(max_length=40)


@router.post("/level-test/grade")
def grade_level_test(data: LevelAnswers, request: Request, db: Session = Depends(get_db)):
    limiter.check(f"leveltest:{client_ip(request)}", 30, 600)
    result = level_test.grade(data.answers)
    user = session_user(db, request.cookies.get(get_settings().cookie_name))
    if user:  # signed in: keep the level on the account
        user.level_cefr = result["level"]
        user.level_at = datetime.now(timezone.utc)
        db.commit()
    result["saved"] = bool(user)
    return result


class OnboardingIn(BaseModel):
    skip: bool = False
    target_band: float | None = Field(default=None, ge=4.0, le=9.0)
    exam_date: date | None = None
    exam_type: Literal["academic", "general"] | None = None
    weak_skill: Literal["speaking", "writing", "reading", "listening", "vocabulary"] | None = None
    heard_from: HEARD | None = None
    heard_other: str = Field(default="", max_length=80)

    @field_validator("target_band")
    @classmethod
    def half(cls, v: float | None) -> float | None:
        return _half_band(v)


@router.post("/account/onboarding", response_model=UserOut)
def onboarding(data: OnboardingIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not data.skip:
        if data.target_band is not None:
            user.target_band = data.target_band
        if data.exam_date is not None:
            user.exam_date = data.exam_date
        user.exam_type = data.exam_type or user.exam_type
        user.weak_skill = data.weak_skill or user.weak_skill
        if data.heard_from:
            user.heard_from = data.heard_from
            user.heard_other = data.heard_other.strip() if data.heard_from == "other" else ""
    user.onboarded_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user)
    return user
