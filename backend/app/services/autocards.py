"""Turns feedback into flashcards automatically: the learner's own corrected sentences and word upgrades go into
a deck called "From my answers", so revision uses their real mistakes instead of generic lists."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import FlashcardDeck, User, VocabularyItem

DECK_NAME = "From my answers"
MAX_CORRECTIONS, MAX_UPGRADES = 2, 2  # per answer, so the deck stays a size people actually review


def _key(term: str) -> str:
    return " ".join(term.lower().split())[:200]


def _deck(db: Session, user: User) -> FlashcardDeck:
    d = db.scalar(select(FlashcardDeck).where(FlashcardDeck.user_id == user.id, FlashcardDeck.name == DECK_NAME))
    if d is None:
        d = FlashcardDeck(user_id=user.id, name=DECK_NAME, item_ids=[])
        db.add(d)
        db.flush()
    return d


def add_from_feedback(db: Session, user: User, feedback: dict, topic: str = "") -> int:
    """Adds the first corrections (as whole better sentences) and vocabulary upgrades as cards. Returns how many
    were new. Terms the learner already has are skipped, never duplicated."""
    new: list[VocabularyItem] = []
    taken = set(db.scalars(select(VocabularyItem.term_key).where(VocabularyItem.user_id == user.id)))

    def add(term: str, **kw) -> None:
        term = (term or "").strip()
        key = _key(term)
        if not term or len(term) > 200 or key in taken:
            return
        taken.add(key)
        item = VocabularyItem(user_id=user.id, term=term, term_key=key, topic=topic[:120], **kw)
        db.add(item)
        new.append(item)

    for c in (feedback.get("corrections") or [])[:MAX_CORRECTIONS]:
        better = c.get("natural_alternative") or c.get("corrected") or ""
        if _key(better) == _key(c.get("original", "")):
            continue
        add(better, type="expression", meaning=c.get("explanation", ""),
            example="", common_mistakes=c.get("original", ""), source="correction")
    for u in (feedback.get("vocabulary_upgrades") or [])[:MAX_UPGRADES]:
        add(u.get("upgrade", ""), type=u.get("type") or "word", meaning=u.get("meaning", ""),
            example=u.get("example", ""), common_mistakes=f"Instead of: {u.get('original', '')}" if u.get("original") else "",
            source="upgrade")
    if not new:
        return 0
    db.flush()
    deck = _deck(db, user)
    deck.item_ids = [*deck.item_ids, *(i.id for i in new)]
    return len(new)
