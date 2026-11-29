from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai import prompts
from app.ai.provider import LLMProvider, get_provider
from app.ai.schemas import StoryAdaptationOutput
from app.core.deps import ai_rate_limit, get_current_user
from app.db import get_db
from app.models import Answer, PracticeSession, Question, Story, Topic, User
from app.services.plans import check_quota, record_usage
from app.schemas import AdaptIn, AdaptOut, QuestionOut, StoryDetail, StoryIn, StoryOut, TopicOut

router = APIRouter(prefix="/stories", tags=["stories"])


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
    title, body, target = s.title, s.body, user.target_band
    db.commit()
    out = await provider.generate(
        system=prompts.STORY_SYSTEM,
        prompt=prompts.story_prompt(story_title=title, story_body=body, cue_card=q.text,
                                    cue_points=q.cue_points or [], target_band=target,
                                    feedback_language=data.feedback_language),
        schema=StoryAdaptationOutput, temperature=0.4,
    )
    record_usage(db, user, "story_adapt")
    db.commit()
    return out.model_dump()
