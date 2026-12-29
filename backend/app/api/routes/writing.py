import math
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai import prompts
from app.services import knowledge
from app.ai.provider import AIError, LLMProvider, get_provider
from app.ai.schemas import WritingEvaluationOutput
from app.core.config import get_settings
from app.core.deps import ai_rate_limit, get_current_user
from app.db import get_db
from app.models import GrammarIssue, User, WritingAnswer
from app.seed import writing as content
from app.schemas import HelpfulIn, HighlightsIn
from app.services.bands import round_half, writing_criterion
from app.services.evaluation import SCORING_SEED, compare_answers, lexical_cap, real_corrections, real_issues
from app.services.highlights import clean_highlights
from app.seed import papers
from app.services.plans import check_quota, is_premium

router = APIRouter(prefix="/writing", tags=["writing"])
CRITERIA = ("task_response", "coherence_cohesion", "lexical_resource", "grammar")


class WritingIn(BaseModel):
    prompt_id: str = Field(max_length=60)
    text: str = Field(max_length=12000)
    mode: Literal["practice", "exam"] = "practice"
    seconds: int = Field(0, ge=0, le=6 * 3600)
    feedback_language: Literal["en", "fa"] = "en"
    retry_of: int | None = None  # the marked answer this one rewrites


def words(text: str) -> int:
    return len(text.split())


def _out(a: WritingAnswer, full: bool = True) -> dict:
    d = {"id": a.id, "prompt_id": a.prompt_id, "task": a.task, "mode": a.mode, "word_count": a.word_count,
         "seconds": a.seconds, "overall_band": a.overall_band, "bands": a.bands, "created_at": a.created_at}
    if full:
        p = content.BY_ID.get(a.prompt_id)
        d |= {"text": a.text, "feedback": a.feedback, "highlights": a.highlights or [], "helpful": a.helpful, "prompt": content.public(p) if p else None}
    return d


# the task's own instruction words; without them the search finds model essays on the same subject
TASK_WORDS = {"discuss", "views", "view", "opinion", "give", "extent", "agree", "disagree", "people", "think", "some",
              "others", "believe", "advantages", "disadvantages", "outweigh", "reasons", "examples", "relevant",
              "include", "knowledge", "experience", "summarise", "information", "selecting", "reporting", "main",
              "features", "make", "comparisons", "where", "shows", "below", "chart", "graph", "table", "diagram"}


def writing_refs(db, prompt: str, task: int) -> list[dict]:
    """Course notes for Writing Task 1/2: guidance for this kind of task, plus model answers on the same subject."""
    kinds = {f"writing_task{task}"}
    topic = " ".join(w for w in knowledge.tokens(prompt) if w not in TASK_WORDS)
    out, seen = [], set()
    for r in knowledge.search(db, prompt, k=2, kinds=kinds) + knowledge.search(db, topic, k=2, kinds=kinds):
        if r["chunk_id"] not in seen:
            seen.add(r["chunk_id"]); out.append(r)
    return out[:4]


@router.get("/prompts")
def list_prompts(user: User = Depends(get_current_user)):
    return {"items": [content.public(p) for p in content.PROMPTS]}


@router.post("/evaluate", status_code=status.HTTP_201_CREATED)
async def evaluate(body: WritingIn, user: User = Depends(ai_rate_limit), db: Session = Depends(get_db),
                   provider: LLMProvider = Depends(get_provider)):
    p = content.BY_ID.get(body.prompt_id)
    if not p:
        raise HTTPException(404, detail={"code": "not_found", "message": "Writing task not found."})
    if p.get("paper") and not (papers.BY_ID[p["paper"]]["free"] or is_premium(user)):
        raise HTTPException(403, detail={"code": "premium_required", "message": "This test is part of Premium."})
    text = body.text.strip()
    n = words(text)
    if n < 20:
        raise HTTPException(422, detail={"code": "writing_too_short", "message": "Write at least 20 words before asking for marking."})
    before = None
    if body.retry_of:
        prev = _mine(db, user, body.retry_of)
        if prev.prompt_id != p["id"]:
            raise HTTPException(422, detail={"code": "retry_mismatch", "message": "That answer is for another task."})
        before = (prev.id, {"overall": prev.overall_band, **prev.bands}, (prev.feedback or {}).get("corrections", []))
    check_quota(db, user, "writing_evaluation")
    target, level = user.target_band, user.level_cefr
    # the course notes for this task (Writing Task 1 or 2) closest to the question
    refs = writing_refs(db, p["prompt"], p["task"])
    db.commit()  # don't hold the connection while the AI marks

    used: list[str] = []
    out = await provider.generate(
        system=prompts.WRITING_SYSTEM,
        prompt=prompts.writing_prompt(task=p["task"], prompt=p["prompt"], visual=content.describe_visual(p.get("visual")) or p.get("image_description", ""),
                                      answer=text, word_count=n, target_band=target,
                                      feedback_language=body.feedback_language, references=refs) + prompts.level_note(level),
        schema=WritingEvaluationOutput, temperature=0, seed=SCORING_SEED, timeout_seconds=60,
        model=get_settings().gemini_writing_model or None, used=used,
    )
    bands: dict[str, float] = {}
    for k in CRITERIA:
        b = writing_criterion(getattr(out, k).band)
        if b is None:
            raise AIError("ai_malformed", "The AI returned an invalid band score. Try again.")
        bands[k] = b
    bands["lexical_resource"] = min(bands["lexical_resource"], lexical_cap(out.lexical_profile))
    overall = round_half(sum(bands.values()) / 4)
    feedback = {
        "is_relevant": out.is_relevant, "feedback_language": body.feedback_language,
        "criteria": {k: {"band": bands[k], "comment": getattr(out, k).comment} for k in CRITERIA},
        "examiner_summary": out.examiner_summary, "strengths": out.strengths[:5], "priorities": out.priorities[:5],
        "corrections": real_corrections(out.corrections, 10, text),
        "paragraph_notes": [x.model_dump() for x in out.paragraph_notes[:12]],
        "vocabulary_upgrades": [v.model_dump() for v in out.vocabulary_upgrades[:6]],
        "lexical_profile": out.lexical_profile.model_dump(),
        "model_answer": out.model_answer, "limitations": out.limitations,
        "prompt_version": prompts.WRITING_PROMPT_VERSION,
    }
    if before:
        feedback["compare"] = compare_answers(*before, text, {"overall": overall, **bands})
    a = WritingAnswer(user_id=user.id, prompt_id=p["id"], task=p["task"], mode=body.mode, text=text, word_count=n,
                      seconds=body.seconds, overall_band=overall, bands=bands, feedback=feedback,
                      provider=provider.name, model=used[0] if used else provider.model)
    db.add(a)
    db.flush()
    for gi in real_issues(out.grammar_issues, text):
        db.add(GrammarIssue(user_id=user.id, writing_answer_id=a.id, source="writing", category=gi.category,
                            original=gi.original, correction=gi.correction, explanation=gi.explanation))
    db.commit()
    db.refresh(a)
    return _out(a)


@router.get("/answers")
def list_answers(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(WritingAnswer).where(WritingAnswer.user_id == user.id)
                      .order_by(WritingAnswer.created_at.desc()).limit(100))
    return {"items": [_out(a, full=False) for a in rows]}


def _mine(db: Session, user: User, answer_id: int) -> WritingAnswer:
    a = db.get(WritingAnswer, answer_id)
    if not a or a.user_id != user.id:
        raise HTTPException(404, detail={"code": "not_found", "message": "Writing answer not found."})
    return a


@router.get("/answers/{answer_id}")
def get_answer(answer_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _out(_mine(db, user, answer_id))


@router.put("/answers/{answer_id}/helpful", status_code=status.HTTP_204_NO_CONTENT)
def rate_feedback(answer_id: int, data: HelpfulIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _mine(db, user, answer_id).helpful = data.helpful
    db.commit()


@router.put("/answers/{answer_id}/highlights", response_model=list)
def save_highlights(answer_id: int, data: HighlightsIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Replace the learner's highlights on this answer's model answer (same rules as speaking answers)."""
    a = _mine(db, user, answer_id)
    a.highlights = clean_highlights(data.highlights, len((a.feedback or {}).get("model_answer") or ""))
    db.commit()
    return a.highlights


@router.get("/highlights")
def list_highlights(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Every writing model answer the learner has highlighted, newest first, for review."""
    rows = db.scalars(select(WritingAnswer).where(WritingAnswer.user_id == user.id)
                      .order_by(WritingAnswer.created_at.desc()).limit(300))
    out = []
    for a in rows:
        if not a.highlights:
            continue
        p = content.BY_ID.get(a.prompt_id)
        out.append({"answer_id": a.id, "task": a.task, "prompt": p["prompt"] if p else a.prompt_id,
                    "model_answer": (a.feedback or {}).get("model_answer", ""), "highlights": a.highlights,
                    "created_at": a.created_at})
    return out
