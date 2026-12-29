import json
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from pydantic import BaseModel

from app.ai import prompts
from app.ai.provider import LLMProvider, get_provider
from app.api.routes.sticky import drop_notes
from app.core.deps import ai_rate_limit, get_current_user
from app.db import get_db
from app.models import Answer, CoachReport, PracticeSession, Question, Story, TopicGroup, User
from app.schemas import AnswerIn, AnswerOut, HelpfulIn, HighlightedAnswer, HighlightsIn, ModelAnswerIn, SessionDetail, SessionPage
from app.services import insights as insight_svc
from app.core.config import get_settings
from app.services.evaluation import find_references, run_evaluation, run_voice_evaluation, save_answer, teacher_examples
from app.services.metrics import measured_note, speaking_metrics
from app.services.highlights import clean_highlights
from app.services.plans import check_quota, record_usage
from app.services.sample_answers import write_checked
from app.ai.schemas import CoachOutput, ModelAnswerOutput

router = APIRouter(tags=["practice"])


def _not_found(what: str):
    return HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "not_found", "message": f"{what} not found."})


def _owned_session(db: Session, user: User, session_id: int) -> PracticeSession:
    s = db.get(PracticeSession, session_id)
    if not s or s.user_id != user.id:
        raise _not_found("Session")
    return s


def _retry_target(db: Session, user: User, retry_of: int | None, question: Question) -> Answer | None:
    """The earlier answer a retry improves on. It must be the learner's own and to the same question."""
    if not retry_of:
        return None
    prev = db.get(Answer, retry_of)
    if not prev or prev.session.user_id != user.id:
        raise _not_found("Answer")
    if prev.question_id != question.id:
        raise HTTPException(422, detail={"code": "retry_mismatch",
                                         "message": "You can only answer the same question again."})
    return prev


def _prepare(db: Session, user: User, question_id: int, session_id: int | None, group_id: int | None,
             story_id: int | None) -> tuple[Question, PracticeSession | None]:
    question = db.get(Question, question_id)
    if not question:
        raise _not_found("Question")
    session = None
    if session_id:
        session = _owned_session(db, user, session_id)
        if session.part != question.part:
            session = None  # a session holds one speaking part; start a fresh one
    for model, oid, label in ((TopicGroup, group_id, "Group"), (Story, story_id, "Story")):
        if oid:
            obj = db.get(model, oid)
            if not obj or obj.user_id != user.id:
                raise _not_found(label)
    return question, session


@router.post("/practice/answers", response_model=AnswerOut, status_code=status.HTTP_201_CREATED)
async def submit_answer(
    data: AnswerIn,
    user: User = Depends(ai_rate_limit),
    db: Session = Depends(get_db),
    provider: LLMProvider = Depends(get_provider),
):
    question, session = _prepare(db, user, data.question_id, data.session_id, data.group_id, data.story_id)
    prev = _retry_target(db, user, data.retry_of, question)
    if prev is not None:
        session = prev.session  # a retry stays next to the answer it improves on
    check_quota(db, user, "text_evaluation")
    target, level = user.target_band, user.level_cefr
    refs = find_references(db, question) + teacher_examples(db, question)
    db.commit()  # release the connection while waiting on the AI provider

    out = await run_evaluation(provider, question=question, text=data.text, target_band=target,
                               feedback_language=data.feedback_language, references=refs, level=level)
    return save_answer(db, user=user, question=question, session=session, group_id=data.group_id,
                       story_id=data.story_id, text=data.text, out=out,
                       feedback_language=data.feedback_language, provider=provider,
                       prompt_version=prompts.EVALUATION_PROMPT_VERSION, references=refs, retry_of=prev)


AUDIO_TYPES = {"audio/wav", "audio/x-wav", "audio/wave", "audio/webm", "audio/ogg", "audio/mpeg", "audio/mp4",
               "audio/aac", "audio/flac"}


@router.post("/practice/voice-answers", response_model=AnswerOut, status_code=status.HTTP_201_CREATED)
async def submit_voice_answer(
    question_id: int = Form(...),
    feedback_language: str = Form("en"),
    session_id: int | None = Form(None),
    group_id: int | None = Form(None),
    story_id: int | None = Form(None),
    retry_of: int | None = Form(None),
    duration_seconds: float | None = Form(None),
    pauses: int | None = Form(None),
    long_pauses: int | None = Form(None),
    audio: UploadFile = File(...),
    user: User = Depends(ai_rate_limit),
    db: Session = Depends(get_db),
    provider: LLMProvider = Depends(get_provider),
):
    """Evaluates a recorded answer on all four criteria. The audio is sent to the AI and not stored."""
    mime = (audio.content_type or "").split(";")[0].lower()
    if mime not in AUDIO_TYPES:
        raise HTTPException(415, detail={"code": "bad_audio", "message": "Unsupported audio format."})
    data = await audio.read(get_settings().max_voice_answer_bytes + 1)
    if len(data) > get_settings().max_voice_answer_bytes:
        raise HTTPException(413, detail={"code": "audio_too_large", "message": "The recording is too long."})
    if len(data) < 2000:
        raise HTTPException(422, detail={"code": "audio_too_short", "message": "The recording is too short."})
    lang = feedback_language if feedback_language in ("en", "fa") else "en"
    question, session = _prepare(db, user, question_id, session_id, group_id, story_id)
    prev = _retry_target(db, user, retry_of, question)
    if prev is not None:
        session = prev.session
    check_quota(db, user, "voice_evaluation")
    target, level = user.target_band, user.level_cefr
    refs = find_references(db, question) + teacher_examples(db, question)
    db.commit()

    out = await run_voice_evaluation(provider, question=question, audio=data, mime=mime, target_band=target,
                                     feedback_language=lang, references=refs, level=level,
                                     measured=measured_note(duration_seconds, pauses, long_pauses))
    return save_answer(db, user=user, question=question, session=session, group_id=group_id, story_id=story_id,
                       text="", out=out, feedback_language=lang, provider=provider,
                       prompt_version=prompts.EVALUATION_PROMPT_VERSION + "-voice3", references=refs, retry_of=prev,
                       metrics=speaking_metrics(out.transcript, duration_seconds, pauses, long_pauses))


@router.get("/answers/{answer_id}", response_model=AnswerOut)
def get_answer(answer_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    a = db.get(Answer, answer_id)
    if not a or a.session.user_id != user.id:
        raise _not_found("Answer")
    return a


@router.post("/answers/{answer_id}/model-answer", response_model=AnswerOut)
async def model_answer_at_band(answer_id: int, data: ModelAnswerIn, user: User = Depends(ai_rate_limit),
                               db: Session = Depends(get_db), provider: LLMProvider = Depends(get_provider)):
    """Rewrite this answer's model answer at the band the learner picks, checked by a separate examiner pass.
    Highlights on the old model answer no longer line up with the new text, so they are cleared."""
    a = db.get(Answer, answer_id)
    if not a or a.session.user_id != user.id:
        raise _not_found("Answer")
    check_quota(db, user, "sample_answer")
    q = a.question
    part, qtext, cue, learner, level = q.part, q.text, list(q.cue_points or []), a.text, user.level_cefr
    refs = find_references(db, q)
    db.commit()

    async def write(note: str):
        return await provider.generate(
            system=prompts.MODEL_ANSWER_SYSTEM, schema=ModelAnswerOutput, temperature=0.5,
            prompt=prompts.model_answer_prompt(part=part, question=qtext, cue_points=cue, band=data.band,
                                               feedback_language=data.feedback_language, learner_answer=learner,
                                               references=refs, retry_note=note) + prompts.level_note(level))

    out, check = await write_checked(provider, data.band, write, part=part, question=qtext,
                                     text_of=lambda o: o.model_answer)
    record_usage(db, user, "sample_answer")
    a.feedback = {**a.feedback, "model_answer": out.model_answer, "model_band": data.band,
                  "model_criteria": [c.model_dump() for c in out.criteria], "model_check": check}
    a.highlights = []
    db.commit()
    db.refresh(a)
    return a


@router.put("/answers/{answer_id}/helpful", status_code=status.HTTP_204_NO_CONTENT)
def rate_feedback(answer_id: int, data: HelpfulIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    a = db.get(Answer, answer_id)
    if not a or a.session.user_id != user.id:
        raise _not_found("Answer")
    a.helpful = data.helpful
    db.commit()


@router.put("/answers/{answer_id}/highlights", response_model=list)
def save_highlights(answer_id: int, data: HighlightsIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Replace the learner's highlights on this answer's model answer. Ranges are clipped to the text,
    sorted, and overlaps resolved in favour of the later range."""
    a = db.get(Answer, answer_id)
    if not a or a.session.user_id != user.id:
        raise _not_found("Answer")
    a.highlights = clean_highlights(data.highlights, len((a.feedback or {}).get("model_answer") or ""))
    db.commit()
    return a.highlights


@router.get("/practice/highlights", response_model=list[HighlightedAnswer])
def list_highlights(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Every model answer the learner has highlighted, newest first, for review."""
    rows = db.scalars(select(Answer).join(PracticeSession).where(PracticeSession.user_id == user.id)
                      .order_by(Answer.created_at.desc()).limit(300))
    return [_model_answer_row(a) for a in rows if a.highlights]


def _model_answer_row(a: Answer) -> dict:
    return {"answer_id": a.id, "session_id": a.session_id, "question_text": a.question.text,
            "part": a.question.part, "model_answer": (a.feedback or {}).get("model_answer", ""),
            "target_band": a.target_band, "highlights": a.highlights or [], "created_at": a.created_at}


@router.get("/practice/model-answers", response_model=list[HighlightedAnswer])
def list_model_answers(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The learner's latest answers that have a model answer, newest first, to pick one for shadowing."""
    rows = db.scalars(select(Answer).join(PracticeSession).where(PracticeSession.user_id == user.id)
                      .order_by(Answer.created_at.desc(), Answer.id.desc()).limit(20))
    return [_model_answer_row(a) for a in rows if (a.feedback or {}).get("model_answer")]


@router.get("/sessions", response_model=SessionPage)
def list_sessions(
    part: int | None = Query(None, ge=1, le=3),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(PracticeSession).where(PracticeSession.user_id == user.id)
    if part:
        stmt = stmt.where(PracticeSession.part == part)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.order_by(PracticeSession.created_at.desc(), PracticeSession.id.desc())
                      .limit(limit).offset(offset))
    return {"items": [insight_svc.session_summary(s) for s in rows], "total": total}


@router.get("/sessions/{session_id}", response_model=SessionDetail)
def get_session(session_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = _owned_session(db, user, session_id)
    return {**insight_svc.session_summary(s), "answers": s.answers}


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_session(session_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.delete(_owned_session(db, user, session_id))
    drop_notes(db, user, f"/app/history/{session_id}")
    db.commit()


@router.get("/dashboard")
def get_dashboard(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return insight_svc.dashboard(db, user)


@router.get("/insights")
def get_insights(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return insight_svc.insights(db, user)


COACH_EVERY = timedelta(days=7)


def _coach_out(r: CoachReport | None) -> dict:
    if not r:
        return {"report": None, "next_at": None}
    created = r.created_at if r.created_at.tzinfo else r.created_at.replace(tzinfo=timezone.utc)
    return {"report": {**r.content, "language": r.language, "created_at": created}, "next_at": created + COACH_EVERY}


@router.get("/insights/coach")
def get_coach(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The latest AI coach report, when the next one can be made, and whether there is enough history yet."""
    r = db.scalars(select(CoachReport).where(CoachReport.user_id == user.id).order_by(CoachReport.created_at.desc()).limit(1)).first()
    return {**_coach_out(r), "ready": insight_svc.coach_ready(insight_svc.coach_data(db, user))}


class CoachIn(BaseModel):
    feedback_language: Literal["en", "fa"] = "en"


@router.post("/insights/coach", status_code=status.HTTP_201_CREATED)
async def make_coach(body: CoachIn, user: User = Depends(ai_rate_limit), db: Session = Depends(get_db),
                     provider: LLMProvider = Depends(get_provider)):
    """Asks the AI coach to read the learner's own aggregated mistakes and results. Once a week at most."""
    last = db.scalars(select(CoachReport).where(CoachReport.user_id == user.id).order_by(CoachReport.created_at.desc()).limit(1)).first()
    if last:
        nxt = _coach_out(last)["next_at"]
        if datetime.now(timezone.utc) < nxt:
            raise HTTPException(429, detail={"code": "coach_recent", "message": "Your coach report updates once a week.", "next_at": nxt.isoformat()})
    data = insight_svc.coach_data(db, user)
    if not insight_svc.coach_ready(data):
        raise HTTPException(422, detail={"code": "coach_not_enough", "message": "Practise a little more first: the coach needs a few marked answers or a test."})
    db.commit()  # don't hold the connection while the AI works
    out = await provider.generate(system=prompts.COACH_SYSTEM,
                                  prompt=prompts.coach_prompt(data=json.dumps(data, default=str, ensure_ascii=False),
                                                              feedback_language=body.feedback_language),
                                  schema=CoachOutput, temperature=0.3, timeout_seconds=60)
    content = {"summary": out.summary.strip(), "prompt_version": prompts.COACH_PROMPT_VERSION,
               "focus": [f.model_dump() for f in out.focus[:3]],
               "plan": [{**d.model_dump(), "day": i + 1, "minutes": min(90, max(5, d.minutes)), "focus": min(3, max(1, d.focus))}
                        for i, d in enumerate(sorted(out.plan, key=lambda d: d.day)[:7])]}
    r = CoachReport(user_id=user.id, content=content, language=body.feedback_language)
    db.add(r)
    db.commit()
    db.refresh(r)
    return {**_coach_out(r), "ready": True}


@router.get("/insights/drill")
def get_drill(category: str | None = Query(None, max_length=40), user: User = Depends(get_current_user),
              db: Session = Depends(get_db)):
    """Practice items built from the learner's own corrected mistakes."""
    return {"category": category, "items": insight_svc.drill_items(db, user, category)}


@router.post("/insights/drill/done", status_code=status.HTTP_204_NO_CONTENT)
def drill_done(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Marks today's drill as done (for the daily plan)."""
    from app.models import UsageEvent
    db.add(UsageEvent(user_id=user.id, kind="drill_done"))
    db.commit()


@router.post("/insights/shadow/done", status_code=status.HTTP_204_NO_CONTENT)
def shadow_done(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Marks today's shadowing as done (for the daily plan)."""
    from app.models import UsageEvent
    db.add(UsageEvent(user_id=user.id, kind="shadow_done"))
    db.commit()
