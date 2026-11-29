from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.ai import prompts
from app.ai.provider import LLMProvider, get_provider
from app.ai.schemas import VocabularyGenerationOutput
from app.core.deps import ai_rate_limit, get_current_user
from app.db import get_db
from app.models import User, VocabularyItem
from app.services.plans import check_quota, record_usage
from app.schemas import GenerateIn, GenerateOut, VocabIn, VocabOut, VocabPage

router = APIRouter(prefix="/vocabulary", tags=["vocabulary"])


def _key(term: str) -> str:
    return " ".join(term.lower().split())[:200]


@router.get("", response_model=VocabPage)
def list_vocab(
    q: str | None = Query(None, max_length=100),
    topic: str | None = Query(None, max_length=120),
    type: str | None = Query(None, max_length=30),
    source: str | None = Query(None, max_length=30),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(VocabularyItem).where(VocabularyItem.user_id == user.id)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(VocabularyItem.term.ilike(like), VocabularyItem.meaning.ilike(like),
                              VocabularyItem.example.ilike(like)))
    if topic:
        stmt = stmt.where(VocabularyItem.topic == topic)
    if type:
        stmt = stmt.where(VocabularyItem.type == type)
    if source:
        stmt = stmt.where(VocabularyItem.source == source)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    items = list(db.scalars(stmt.order_by(VocabularyItem.created_at.desc(), VocabularyItem.id.desc())
                            .limit(limit).offset(offset)))
    topics = sorted(t for t in db.scalars(select(VocabularyItem.topic).where(
        VocabularyItem.user_id == user.id, VocabularyItem.topic != "").distinct()))
    return {"items": items, "total": total, "topics": topics}


@router.post("", response_model=VocabOut, status_code=status.HTTP_201_CREATED)
def add_vocab(data: VocabIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    key = _key(data.term)
    if db.scalar(select(VocabularyItem).where(VocabularyItem.user_id == user.id, VocabularyItem.term_key == key)):
        raise HTTPException(status.HTTP_409_CONFLICT, detail={
            "code": "duplicate_term", "message": "This term is already in your vocabulary.",
            "fields": {"term": "duplicate_term"}})
    item = VocabularyItem(user_id=user.id, term_key=key, **{**data.model_dump(), "term": data.term.strip()})
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_vocab(item_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = db.get(VocabularyItem, item_id)
    if not item or item.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "not_found", "message": "Term not found."})
    db.delete(item)
    db.commit()


@router.post("/generate", response_model=GenerateOut)
async def generate_vocab(data: GenerateIn, user: User = Depends(ai_rate_limit), db: Session = Depends(get_db),
                         provider: LLMProvider = Depends(get_provider)):
    existing = {k: i for k, i in db.execute(select(VocabularyItem.term_key, VocabularyItem.id)
                                             .where(VocabularyItem.user_id == user.id)).all()}
    check_quota(db, user, "vocab_generate")
    target = user.target_band
    from app.services import knowledge
    refs = knowledge.search(db, data.topic, k=2)
    db.commit()
    out = await provider.generate(
        system=prompts.VOCAB_SYSTEM,
        prompt=prompts.vocab_prompt(topic=data.topic, count=data.count, target_band=target,
                                    feedback_language=data.feedback_language, exclude=list(existing),
                                    references=refs),
        schema=VocabularyGenerationOutput, temperature=0.5,
    )
    result = []
    seen: set[str] = set()
    topic = data.topic.strip()
    for it in out.items[: data.count]:
        key = _key(it.term)
        if not key or key in seen:
            continue
        seen.add(key)
        dup = key in existing
        saved_id = existing.get(key)
        if data.save and not dup:
            row = VocabularyItem(user_id=user.id, term=it.term.strip(), term_key=key, type=it.type, topic=topic,
                                 meaning=it.meaning, example=it.example, usage_note=it.usage_note,
                                 synonyms=it.synonyms[:8], common_mistakes=it.common_mistakes, source="topic")
            db.add(row)
            db.flush()
            saved_id = row.id
        result.append({**it.model_dump(), "saved_id": saved_id if (data.save or dup) else None, "duplicate": dup})
    record_usage(db, user, "vocab_generate")
    db.commit()
    return {"items": result}
