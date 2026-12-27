import re

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai import prompts
from app.ai.provider import LLMProvider, get_provider
from app.ai.schemas import MemorableSampleOutput, StoryAdaptationOutput, StoryPolishOutput
from app.api.routes.sticky import drop_notes
from app.core.deps import ai_rate_limit, get_current_user
from app.db import get_db
from app.models import Answer, PracticeSession, Question, Story, Topic, User
from app.services import knowledge
from app.services.bands import round_half
from app.services.plans import check_quota, record_usage
from app.services.sample_answers import write_checked
from app.schemas import AdaptIn, AdaptOut, MemorableIn, PolishIn, MemorableOut, QuestionOut, StoryDetail, StoryIn, StoryOut, TopicOut

router = APIRouter(prefix="/stories", tags=["stories"])


def bold_phrases(text: str, phrases: list[str]) -> str:
    """The model doesn't always bold every key phrase; wrap the first plain occurrence of each one."""
    for p in phrases:
        if not p.strip() or f"**{p.lower()}**" in text.lower():
            continue
        m = re.search(rf"(?<![\w*]){re.escape(p)}(?![\w*])", text, re.I)
        if m:
            text = f"{text[:m.start()]}**{m.group(0)}**{text[m.end():]}"
    return text


def _matching(db: Session, story: Story) -> list[Question]:
    ids = [t.id for t in story.topics]
    if not ids:
        return []
    return list(db.scalars(select(Question).where(Question.part == 2, Question.is_active.is_(True), Question.topics.any(Topic.id.in_(ids)))
                           .order_by(Question.id)))


def story_out(db: Session, s: Story, matches: list[Question] | None = None) -> dict:
    matches = _matching(db, s) if matches is None else matches
    return {"id": s.id, "title": s.title, "body": s.body, "topics": [TopicOut.model_validate(t) for t in s.topics],
            "matching_count": len(matches), "created_at": s.created_at, "updated_at": s.updated_at}


def _owned(db: Session, user: User, story_id: int) -> Story:
    s = db.get(Story, story_id)
    if not s or s.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "not_found", "message": "Story not found."})
    return s


def _apply(db: Session, s: Story, data: StoryIn) -> None:
    s.title = data.title.strip()
    s.body = data.body.strip()
    s.topics = list(db.scalars(select(Topic).where(Topic.id.in_(set(data.topic_ids))))) if data.topic_ids else []


@router.get("", response_model=list[StoryOut])
def list_stories(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Story).where(Story.user_id == user.id).order_by(Story.updated_at.desc()))
    return [story_out(db, s) for s in rows]


@router.post("", response_model=StoryOut, status_code=status.HTTP_201_CREATED)
def create_story(data: StoryIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = Story(user_id=user.id, title=data.title, body=data.body)
    _apply(db, s, data)
    db.add(s)
    db.commit()
    db.refresh(s)
    return story_out(db, s)


@router.get("/{story_id}", response_model=StoryDetail)
def get_story(story_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = _owned(db, user, story_id)
    matches = _matching(db, s)
    practised = set(db.scalars(
        select(Answer.question_id).join(PracticeSession)
        .where(PracticeSession.user_id == user.id, Answer.question_id.in_([q.id for q in matches]))
    )) if matches else set()
    return {**story_out(db, s, matches),
            "matches": [{"question": QuestionOut.model_validate(q), "practised": q.id in practised} for q in matches]}


@router.put("/{story_id}", response_model=StoryOut)
def update_story(story_id: int, data: StoryIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = _owned(db, user, story_id)
    _apply(db, s, data)
    db.commit()
    db.refresh(s)
    return story_out(db, s)


@router.delete("/{story_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_story(story_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.delete(_owned(db, user, story_id))
    drop_notes(db, user, f"/app/stories/{story_id}")
    db.commit()


@router.post("/{story_id}/adapt", response_model=AdaptOut)
async def adapt_story(story_id: int, data: AdaptIn, user: User = Depends(ai_rate_limit),
                      db: Session = Depends(get_db), provider: LLMProvider = Depends(get_provider)):
    """Returns an adaptation. The original story is never modified."""
    s = _owned(db, user, story_id)
    q = db.get(Question, data.question_id)
    if not q or q.part != 2:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "not_found", "message": "Cue card not found."})
    check_quota(db, user, "story_adapt")
    title, body, target, lv = s.title, s.body, user.target_band, user.level_cefr
    db.commit()
    out = await provider.generate(
        system=prompts.STORY_SYSTEM,
        prompt=prompts.story_prompt(story_title=title, story_body=body, cue_card=q.text,
                                    cue_points=q.cue_points or [], target_band=target,
                                    feedback_language=data.feedback_language) + prompts.level_note(lv),
        schema=StoryAdaptationOutput, temperature=0.4,
    )
    record_usage(db, user, "story_adapt")
    db.commit()
    return out.model_dump()


def locate(body: str, phrases: list[tuple[str, str, str]]) -> list[dict]:
    """Character ranges of quoted phrases in the story (first free occurrence; quotes not in the story are dropped)."""
    out: list[dict] = []
    low = body.lower()
    for phrase, kind, note in phrases:
        p = phrase.strip().lower()
        if not p:
            continue
        i = low.find(p)
        while i != -1 and any(i < h["end"] and i + len(p) > h["start"] for h in out):
            i = low.find(p, i + 1)
        if i != -1:
            out.append({"start": i, "end": i + len(p), "kind": kind, "note": note})
    return sorted(out, key=lambda h: h["start"])


@router.post("/{story_id}/polish")
async def polish_story(story_id: int, data: PolishIn, user: User = Depends(ai_rate_limit),
                       db: Session = Depends(get_db), provider: LLMProvider = Depends(get_provider)):
    """AI check of the learner's own story. Nothing is changed: the learner picks which edits to keep."""
    s = _owned(db, user, story_id)
    check_quota(db, user, "story_adapt")
    title, body, target, lv = s.title, s.body, user.target_band, user.level_cefr
    db.commit()
    out = await provider.generate(
        system=prompts.STORY_POLISH_SYSTEM, schema=StoryPolishOutput, temperature=0.8 if data.level == "wild" else 0.5,
        prompt=prompts.story_polish_prompt(title=title, body=body, level=data.level, target_band=target,
                                           feedback_language=data.feedback_language) + prompts.level_note(lv))
    record_usage(db, user, "story_adapt")
    db.commit()
    return {
        "body": body,
        "highlights": locate(body, [(u.phrase, u.kind, u.note) for u in out.used_language[:8]]),
        # only edits whose original text really is in the story, so "accept" always has something to replace
        "suggestions": [x.model_dump() for x in out.suggestions[:8] if x.original.strip() and x.original.strip().lower() in body.lower()],
        "improved": out.improved.strip(),
        "tips": out.tips[:3],
        "level": data.level,
    }


@router.post("/memorable", response_model=MemorableOut)
async def memorable_sample(data: MemorableIn, user: User = Depends(ai_rate_limit),
                           db: Session = Depends(get_db), provider: LLMProvider = Depends(get_provider)):
    """A Part 2 sample answer built as one memorable story, from the learner's own story or answer when given."""
    q = db.get(Question, data.question_id)
    if not q or q.part != 2:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "not_found", "message": "Cue card not found."})
    facts = []
    if data.story_id:
        s = _owned(db, user, data.story_id)
        facts.append(f"{s.title}\n{s.body}")
    if data.answer_id:
        a = db.get(Answer, data.answer_id)
        if not a or a.session.user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "not_found", "message": "Answer not found."})
        facts.append(a.text)
    check_quota(db, user, "sample_answer")
    # the course's own sample answers come first, so the style and vocabulary lists follow them
    found = knowledge.search(db, q.text + " " + " ".join(q.cue_points or []), k=6, part=2)
    refs = sorted(found, key=lambda r: r["kind"] != "sample_answer")[:2]
    others = [x for x in db.scalars(select(Question.text).where(Question.part == 2, Question.is_active.is_(True),
                                                                 Question.id != q.id).order_by(Question.id))][:60]
    cue_text, cue_points = q.text, q.cue_points or []
    target = data.band or min(9.0, max(5.0, round_half(user.target_band)))
    lv = user.level_cefr
    db.commit()

    async def write(note: str):
        return await provider.generate(
            system=prompts.MEMORABLE_SYSTEM, schema=MemorableSampleOutput,
            temperature=0.8 if data.level == "wild" else 0.6,
            prompt=prompts.memorable_prompt(cue_card=cue_text, cue_points=cue_points, target_band=target,
                                            feedback_language=data.feedback_language, level=data.level,
                                            facts="\n\n".join(facts), other_cues=others, references=refs,
                                            retry_note=note) + prompts.level_note(lv))

    out, check = await write_checked(provider, target, write, part=2, question=cue_text, text_of=lambda o: o.answer)
    record_usage(db, user, "sample_answer")
    db.commit()
    result = out.model_dump()
    result["answer"] = bold_phrases(out.answer, [k.phrase for k in out.key_phrases])
    allowed = set(others)
    result["also_fits"] = [c for c in out.also_fits if c in allowed][:3]  # only real cue cards from the bank
    result["references"] = [r["title"] for r in refs]
    result["invented"] = not facts
    result["band"], result["check"] = target, check
    if not facts:  # nothing to compare against, so nothing counts as "added"
        result["answer"] = result["answer"].replace("[[", "").replace("]]", "")
    return result
