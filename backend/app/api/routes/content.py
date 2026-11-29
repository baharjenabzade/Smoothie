"""Topics, clusters and the shared question bank (read-only, but requires login)."""
import random
from collections import Counter, defaultdict

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db import get_db
from app.models import Question, Topic, TopicGroup, User, question_topics
from app.schemas import ClusterOut, QuestionDetail, QuestionOut, QuestionPage
from app.seed.content import CLUSTERS

router = APIRouter(tags=["content"], dependencies=[Depends(get_current_user)])


def topic_stats(db: Session) -> tuple[dict[int, Counter], dict[int, Counter]]:
    """Per-topic counts by part, and topic co-occurrence (shared questions)."""
    rows = db.execute(select(question_topics.c.topic_id, question_topics.c.question_id, Question.part)
                      .join(Question, Question.id == question_topics.c.question_id)
                      .where(Question.is_active.is_(True))).all()
    counts: dict[int, Counter] = defaultdict(Counter)
    by_question: dict[int, list[int]] = defaultdict(list)
    for tid, qid, part in rows:
        counts[tid][part] += 1
        by_question[qid].append(tid)
    co: dict[int, Counter] = defaultdict(Counter)
    for tids in by_question.values():
        for a in tids:
            for b in tids:
                if a != b:
                    co[a][b] += 1
    return counts, co


@router.get("/topics", response_model=list[ClusterOut])
def list_topics(db: Session = Depends(get_db)):
    topics = list(db.scalars(select(Topic).order_by(Topic.id)))
    counts, co = topic_stats(db)
    by_id = {t.id: t for t in topics}
    clusters = {k: {"key": k, "name_en": en, "name_fa": fa, "topics": []} for k, (en, fa) in CLUSTERS.items()}
    for t in topics:
        c = counts.get(t.id, Counter())
        related = [by_id[tid].slug for tid, _ in co.get(t.id, Counter()).most_common(4)]
        clusters.setdefault(t.cluster, {"key": t.cluster, "name_en": t.cluster, "name_fa": t.cluster, "topics": []})
        clusters[t.cluster]["topics"].append({
            "id": t.id, "slug": t.slug, "name_en": t.name_en, "name_fa": t.name_fa, "cluster": t.cluster,
            "counts": {"p1": c[1], "p2": c[2], "p3": c[3]}, "related": related,
        })
    return [c for c in clusters.values() if c["topics"]]


def _filtered(db: Session, user: User, part: int | None, topic: list[str] | None, group: int | None,
              q: str | None, exclude: list[int] | None):
    stmt = select(Question).where(Question.is_active.is_(True))
    if part:
        stmt = stmt.where(Question.part == part)
    if topic:
        stmt = stmt.where(Question.topics.any(Topic.slug.in_(topic)))
    if group:
        g = db.get(TopicGroup, group)
        if not g or g.user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "not_found", "message": "Group not found."})
        topic_ids = [t.id for t in g.topics]
        q_ids = [x.id for x in g.questions]
        conds = []
        if topic_ids:
            conds.append(Question.topics.any(Topic.id.in_(topic_ids)))
        if q_ids:
            conds.append(Question.id.in_(q_ids))
        stmt = stmt.where(or_(*conds)) if conds else stmt.where(False)
    if q:
        stmt = stmt.where(Question.text.ilike(f"%{q.strip()[:100]}%"))
    if exclude:
        stmt = stmt.where(Question.id.not_in(exclude[:200]))
    return stmt


@router.get("/questions", response_model=QuestionPage)
def list_questions(
    part: int | None = Query(None, ge=1, le=3),
    topic: list[str] | None = Query(None),
    group: int | None = None,
    q: str | None = Query(None, max_length=100),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = _filtered(db, user, part, topic, group, q, None)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    items = list(db.scalars(stmt.order_by(Question.part, Question.id).limit(limit).offset(offset)))
    return {"items": items, "total": total}


@router.get("/questions/random", response_model=QuestionOut)
def random_question(
    part: int | None = Query(None, ge=1, le=3),
    topic: list[str] | None = Query(None),
    group: int | None = None,
    exclude: list[int] | None = Query(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ids = list(db.scalars(_filtered(db, user, part, topic, group, None, exclude).with_only_columns(Question.id)))
    if not ids and exclude:  # everything seen: start over rather than dead-end
        ids = list(db.scalars(_filtered(db, user, part, topic, group, None, None).with_only_columns(Question.id)))
    if not ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "no_questions", "message": "No questions match these filters."})
    return db.get(Question, random.choice(ids))


@router.get("/questions/{question_id}", response_model=QuestionDetail)
def get_question(question_id: int, db: Session = Depends(get_db)):
    question = db.get(Question, question_id)
    if not question:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "not_found", "message": "Question not found."})
    topic_ids = [t.id for t in question.topics]
    related = []
    if topic_ids:
        candidates = list(db.scalars(select(Question).where(
            Question.id != question.id, Question.is_active.is_(True), Question.topics.any(Topic.id.in_(topic_ids)))))
        # prefer the natural next step: Part 2 -> Part 3, Part 1 -> Part 2, then by topic overlap
        nxt = {1: 2, 2: 3, 3: 3}[question.part]
        candidates.sort(key=lambda c: (c.part != nxt, -len(set(topic_ids) & {t.id for t in c.topics}), c.id))
        related = candidates[:6]
    data = QuestionOut.model_validate(question).model_dump()
    data["related"] = [QuestionOut.model_validate(r) for r in related]
    return data
