from collections import Counter

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db import get_db
from app.models import Question, Topic, TopicGroup, User
from app.schemas import GroupIn, GroupOut, TopicOut

router = APIRouter(prefix="/groups", tags=["groups"])


def group_out(db: Session, g: TopicGroup) -> dict:
    topic_ids = [t.id for t in g.topics]
    q_ids = [q.id for q in g.questions]
    conds = []
    if topic_ids:
        conds.append(Question.topics.any(Topic.id.in_(topic_ids)))
    if q_ids:
        conds.append(Question.id.in_(q_ids))
    parts = Counter(db.scalars(select(Question.part).where(Question.is_active.is_(True), or_(*conds)))) if conds else Counter()
    return {"id": g.id, "name": g.name, "topics": [TopicOut.model_validate(t) for t in g.topics],
            "question_ids": q_ids, "counts": {"p1": parts[1], "p2": parts[2], "p3": parts[3]},
            "updated_at": g.updated_at}


def _owned(db: Session, user: User, group_id: int) -> TopicGroup:
    g = db.get(TopicGroup, group_id)
    if not g or g.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "not_found", "message": "Group not found."})
    return g


def _apply(db: Session, g: TopicGroup, data: GroupIn) -> None:
    if not data.topic_ids and not data.question_ids:
        raise HTTPException(422, detail={
            "code": "empty_group", "message": "Choose at least one topic or question.",
            "fields": {"topic_ids": "empty_group"}})
    g.name = data.name.strip()
    g.topics = list(db.scalars(select(Topic).where(Topic.id.in_(set(data.topic_ids))))) if data.topic_ids else []
    g.questions = list(db.scalars(select(Question).where(Question.id.in_(set(data.question_ids))))) if data.question_ids else []


@router.get("", response_model=list[GroupOut])
def list_groups(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    groups = db.scalars(select(TopicGroup).where(TopicGroup.user_id == user.id).order_by(TopicGroup.updated_at.desc()))
    return [group_out(db, g) for g in groups]


@router.post("", response_model=GroupOut, status_code=status.HTTP_201_CREATED)
def create_group(data: GroupIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    g = TopicGroup(user_id=user.id, name=data.name)
    _apply(db, g, data)
    db.add(g)
    db.commit()
    db.refresh(g)
    return group_out(db, g)


@router.get("/{group_id}", response_model=GroupOut)
def get_group(group_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return group_out(db, _owned(db, user, group_id))


@router.put("/{group_id}", response_model=GroupOut)
def update_group(group_id: int, data: GroupIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    g = _owned(db, user, group_id)
    _apply(db, g, data)
    db.commit()
    db.refresh(g)
    return group_out(db, g)


@router.delete("/{group_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_group(group_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.delete(_owned(db, user, group_id))
    db.commit()
