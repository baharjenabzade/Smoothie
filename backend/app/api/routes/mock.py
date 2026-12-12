import json

from fastapi import APIRouter, Depends, Form, HTTPException, Request, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.ai import prompts
from app.ai.provider import LLMProvider, get_provider
from app.ai.schemas import MockTestOutput
from app.core.config import get_settings
from app.core.deps import ai_rate_limit, get_current_user
from app.db import get_db
from app.models import MockTest, User
from app.services import mock as svc

router = APIRouter(prefix="/mock-tests", tags=["mock tests"])
AUDIO_TYPES = {"audio/wav", "audio/x-wav", "audio/wave"}


def _owned(db: Session, user: User, test_id: int) -> MockTest:
    t = db.get(MockTest, test_id)
    if not t or t.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "not_found", "message": "Mock test not found."})
    return t


def _detail(t: MockTest) -> dict:
    return {**svc.summary(t), "questions": t.questions, "feedback": t.feedback, "metrics": t.metrics,
            "max_seconds": svc.MAX_SECONDS, "model": t.model}


@router.get("")
def list_tests(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(MockTest).where(MockTest.user_id == user.id, MockTest.status == "done")
                      .order_by(MockTest.finished_at.desc()).limit(50))
    return {"items": [svc.summary(t) for t in rows], "allowance": svc.allowance(db, user)}


@router.post("", status_code=status.HTTP_201_CREATED)
def start_test(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    svc.check_allowance(db, user)
    # an unfinished test left from before is replaced: only one sitting is open at a time
    db.execute(delete(MockTest).where(MockTest.user_id == user.id, MockTest.status == "in_progress"))
    t = MockTest(user_id=user.id, questions=svc.pick_questions(db))
    db.add(t)
    db.commit()
    db.refresh(t)
    return _detail(t)


@router.get("/{test_id}")
def get_test(test_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _detail(_owned(db, user, test_id))


@router.delete("/{test_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_test(test_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.delete(_owned(db, user, test_id))
    db.commit()


@router.post("/{test_id}/submit")
async def submit_test(
    test_id: int,
    request: Request,
    stats: str = Form("[]"),
    feedback_language: str = Form("en"),
    user: User = Depends(ai_rate_limit),
    db: Session = Depends(get_db),
    provider: LLMProvider = Depends(get_provider),
):
    """All recorded answers at once (fields audio_0 … audio_N in question order) plus per-answer timing
    measured in the browser. The whole test is graded in one AI call; the audio is not stored."""
    t = _owned(db, user, test_id)
    if t.status != "in_progress":
        raise HTTPException(409, detail={"code": "already_graded", "message": "This test has already been graded."})
    svc.check_allowance(db, user)
    form = await request.form()
    clips: list[tuple[str, bytes, str]] = []
    total = 0
    limit = get_settings().max_mock_test_bytes
    for i, q in enumerate(t.questions):
        f = form.get(f"audio_{i}")
        if f is None or not hasattr(f, "read"):
            raise HTTPException(422, detail={"code": "missing_answer", "message": f"Answer {i + 1} is missing."})
        mime = (getattr(f, "content_type", "") or "").split(";")[0].lower()
        if mime not in AUDIO_TYPES:
            raise HTTPException(415, detail={"code": "bad_audio", "message": "Unsupported audio format."})
        data = await f.read()
        total += len(data)
        if total > limit:
            raise HTTPException(413, detail={"code": "audio_too_large", "message": "The recordings are too long."})
        label = f"Answer {i + 1} — Part {q['part']}: {q['text']}"
        clips.append((label, data, mime))
    try:
        raw_stats = json.loads(stats)
        clip_stats = [s if isinstance(s, dict) else {} for s in raw_stats][:len(t.questions)]
    except (ValueError, TypeError):
        clip_stats = []
    clip_stats += [{}] * (len(t.questions) - len(clip_stats))
    lang = feedback_language if feedback_language in ("en", "fa") else "en"
    target, level = user.target_band, user.level_cefr
    questions = list(t.questions)
    db.commit()  # don't hold the connection while the AI grades

    out = await provider.generate(
        system=prompts.MOCK_SYSTEM,
        prompt=prompts.mock_prompt(questions=questions, target_band=target, feedback_language=lang) + prompts.level_note(level),
        schema=MockTestOutput, temperature=0.2, audio_parts=clips, timeout_seconds=180,
    )
    t = _owned(db, user, test_id)
    svc.build_report(t, out, clip_stats, lang)
    if out.is_relevant:
        from app.services.autocards import add_from_feedback
        t.feedback = {**t.feedback, "auto_cards": add_from_feedback(db, user, t.feedback, "Mock test")}
    t.provider, t.model = provider.name, provider.model
    db.commit()
    db.refresh(t)
    return _detail(t)
