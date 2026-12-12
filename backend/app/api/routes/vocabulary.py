from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.ai import prompts
from app.ai.provider import AIError, LLMProvider, NotConfiguredProvider, get_provider
from app.ai.schemas import TermLevelsOutput, VocabularyGenerationOutput
from app.core.deps import ai_rate_limit, get_current_user
from app.db import get_db
from app.models import CuratedWord, DictionaryEntry, FlashcardDeck, User, VocabularyItem
from app.services.plans import check_quota, record_usage
from app.schemas import DeckIn, DeckOut, GenerateIn, GenerateOut, ReviewIn, VocabIn, VocabOut, VocabPage

CEFR_LEVELS = ("A1", "A2", "B1", "B2", "C1", "C2")

router = APIRouter(prefix="/vocabulary", tags=["vocabulary"])


def _key(term: str) -> str:
    return " ".join(term.lower().split())[:200]


@router.get("", response_model=VocabPage)
def list_vocab(
    q: str | None = Query(None, max_length=100),
    topic: str | None = Query(None, max_length=120),
    type: str | None = Query(None, max_length=30),
    source: str | None = Query(None, max_length=30),
    level: str | None = Query(None, max_length=2),
    group: Literal["words", "grammar"] | None = Query(None),  # grammar = saved corrections, words = everything else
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
    if level:
        stmt = stmt.where(VocabularyItem.level == level)
    if group == "grammar":
        stmt = stmt.where(VocabularyItem.source == "correction")
    elif group == "words":
        stmt = stmt.where(VocabularyItem.source != "correction")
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
    target, lv = user.target_band, user.level_cefr
    from app.services import knowledge
    refs = knowledge.search(db, data.topic, k=2)
    db.commit()
    out = await provider.generate(
        system=prompts.VOCAB_SYSTEM,
        prompt=prompts.vocab_prompt(topic=data.topic, count=data.count, target_band=target,
                                    feedback_language=data.feedback_language, exclude=list(existing),
                                    references=refs, level=data.level) + ("" if data.level else prompts.level_note(lv)),  # a level picked here wins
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
                                 synonyms=it.synonyms[:8], common_mistakes=it.common_mistakes, source="topic",
                                 level=it.level)
            db.add(row)
            db.flush()
            saved_id = row.id
        result.append({**it.model_dump(), "saved_id": saved_id if (data.save or dup) else None, "duplicate": dup})
    record_usage(db, user, "vocab_generate")
    db.commit()
    return {"items": result}


# ---------- CEFR levels for saved terms ----------

@router.post("/levels")
async def fill_levels(user: User = Depends(ai_rate_limit), db: Session = Depends(get_db),
                      provider: LLMProvider = Depends(get_provider)):
    """Give a CEFR estimate to saved terms that have none: dictionary/curated data first, then one batched AI call."""
    missing = list(db.scalars(select(VocabularyItem).where(VocabularyItem.user_id == user.id,
                                                            VocabularyItem.level == "").limit(60)))
    updated: dict[int, str] = {}
    for it in missing:
        cw = db.scalar(select(CuratedWord.level).where(CuratedWord.word == it.term_key))
        enr = db.scalar(select(DictionaryEntry.enrichment).where(DictionaryEntry.word == it.term_key))
        lvl = cw or (enr or {}).get("level", "")
        if lvl in CEFR_LEVELS:
            it.level = lvl
            updated[it.id] = lvl
    rest = [it for it in missing if it.id not in updated]
    db.commit()
    if rest and not isinstance(provider, NotConfiguredProvider):
        try:
            out = await provider.generate(system=prompts.LEVELS_SYSTEM, prompt=prompts.levels_prompt([i.term for i in rest]),
                                          schema=TermLevelsOutput, temperature=0.1)
            by_key = {_key(x.term): x.level for x in out.items}
            for it in rest:
                lvl = by_key.get(it.term_key)
                if lvl in CEFR_LEVELS:
                    it.level = lvl
                    updated[it.id] = lvl
            db.commit()
        except AIError:
            pass  # levels stay empty; the UI simply shows no badge
    return {"items": [{"id": k, "level": v} for k, v in updated.items()]}


# ---------- flashcard decks ----------

def _own_ids(db: Session, user: User, ids: list[int]) -> list[int]:
    owned = set(db.scalars(select(VocabularyItem.id).where(VocabularyItem.user_id == user.id, VocabularyItem.id.in_(ids))))
    seen: set[int] = set()
    return [i for i in ids if i in owned and not (i in seen or seen.add(i))]


@router.get("/decks", response_model=list[DeckOut])
def list_decks(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    decks = list(db.scalars(select(FlashcardDeck).where(FlashcardDeck.user_id == user.id)
                            .order_by(FlashcardDeck.created_at.desc())))
    valid = set(db.scalars(select(VocabularyItem.id).where(VocabularyItem.user_id == user.id)))
    for d in decks:  # terms deleted since the deck was made simply drop out
        d.item_ids = [i for i in d.item_ids if i in valid]
    return decks


@router.post("/decks", response_model=DeckOut, status_code=status.HTTP_201_CREATED)
def create_deck(data: DeckIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ids = _own_ids(db, user, data.item_ids)
    if not ids:
        raise HTTPException(422, detail={"code": "empty_deck", "message": "Choose at least one of your saved terms.",
                                         "fields": {"item_ids": "empty_deck"}})
    if db.scalar(select(func.count()).select_from(FlashcardDeck).where(FlashcardDeck.user_id == user.id)) >= 50:
        raise HTTPException(409, detail={"code": "too_many_decks", "message": "You can keep up to 50 decks. Delete one first."})
    deck = FlashcardDeck(user_id=user.id, name=data.name.strip(), item_ids=ids)
    db.add(deck)
    db.commit()
    db.refresh(deck)
    return deck


@router.delete("/decks/{deck_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_deck(deck_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    deck = db.get(FlashcardDeck, deck_id)
    if not deck or deck.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "not_found", "message": "Deck not found."})
    db.delete(deck)
    db.commit()


@router.post("/review")
def review(data: ReviewIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Record a flashcard or quiz round: known terms move up one mastery step (max 5), missed ones drop two."""
    now = datetime.now(timezone.utc)
    rows = {r.id: r for r in db.scalars(select(VocabularyItem).where(
        VocabularyItem.user_id == user.id, VocabularyItem.id.in_([x.id for x in data.results])))}
    out = []
    for res in data.results:
        it = rows.get(res.id)
        if not it:
            continue
        it.mastery = min(5, it.mastery + 1) if res.known else max(0, it.mastery - 2)
        it.last_reviewed = now
        out.append({"id": it.id, "mastery": it.mastery})
    if data.deck_id:
        deck = db.get(FlashcardDeck, data.deck_id)
        if deck and deck.user_id == user.id:
            deck.last_studied = now
    db.commit()
    return {"items": out}
