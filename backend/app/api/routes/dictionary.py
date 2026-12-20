from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.ai import prompts
from app.ai.provider import AIError, LLMProvider, NotConfiguredProvider, get_provider
from app.ai.schemas import DictionaryEnrichment
from app.core.deps import get_current_user
from app.core.ratelimit import limiter
from app.db import get_db
from app.models import CuratedWord, DictionaryEntry, User, VocabularyItem
from app.services.dictionary import DictionaryUnavailable, get_fetcher, get_suggester, is_fresh, normalise_word
from app.services.plans import is_premium, limits, record_usage, usage_today

router = APIRouter(prefix="/dictionary", tags=["dictionary"])


def _first_def(data: dict | None) -> tuple[str, str]:
    for m in (data or {}).get("meanings", []):
        for d in m.get("definitions", []):
            if d.get("definition"):
                return d["definition"], m.get("part_of_speech", "")
    return "", ""


@router.get("/suggest")
async def suggest(q: str = Query(min_length=1, max_length=60), remote: bool = Query(True), user: User = Depends(get_current_user),
                  db: Session = Depends(get_db), suggester=Depends(get_suggester)):
    """As-you-type results: the learner's saved words, curated entries and cached lookups first (instant, local),
    then dictionary matches. Each item has a short meaning and a CEFR level (marked when it's only an estimate)."""
    prefix = " ".join(q.strip().lower().split())
    if not prefix or not prefix[0].isalpha():
        return {"q": prefix, "items": []}
    limiter.check(f"dict-suggest:{user.id}", 240, 60)
    like = prefix.replace("%", "").replace("_", "") + "%"
    items: dict[str, dict] = {}

    def add(word: str, **kw):
        if word not in items and len(items) < 8:
            items[word] = {"word": word, **kw}

    for v in db.scalars(select(VocabularyItem).where(VocabularyItem.user_id == user.id, VocabularyItem.term_key.like(like))
                        .order_by(VocabularyItem.term_key).limit(4)):
        add(v.term_key, meaning=v.meaning, pos="", level=v.level, level_estimated=False, source="saved")
    for c in db.scalars(select(CuratedWord).where(CuratedWord.word.like(like)).order_by(CuratedWord.word).limit(4)):
        add(c.word, meaning=c.meaning, pos=c.part_of_speech, level=c.level, level_estimated=False, source="curated")
    for e in db.scalars(select(DictionaryEntry).where(DictionaryEntry.word.like(like), DictionaryEntry.found.is_(True))
                        .order_by(DictionaryEntry.word).limit(4)):
        meaning, pos = _first_def(e.data)
        lvl = (e.enrichment or {}).get("level", "")
        add(e.word, meaning=(e.enrichment or {}).get("meaning") or meaning, pos=pos, level=lvl, level_estimated=bool(lvl), source="cached")
    db.commit()  # release the connection before the network call
    if remote and len(items) < 8:
        for s_ in await suggester(prefix):
            if s_["word"] in items:  # keep local data, but fill gaps from the dictionary
                it = items[s_["word"]]
                it["meaning"] = it["meaning"] or s_["meaning"]
                it["pos"] = it["pos"] or s_["pos"]
                if not it["level"]:
                    it["level"], it["level_estimated"] = s_["level"], True
            else:
                add(s_["word"], meaning=s_["meaning"], pos=s_["pos"], level=s_["level"], level_estimated=True, source="dictionary")
    # exact match first, then shorter words
    ranked = sorted(items.values(), key=lambda x: (x["word"] != prefix, not x["word"].startswith(prefix), len(x["word"])))
    return {"q": prefix, "items": ranked}


async def _enrich(word: str, user: User, db: Session, provider: LLMProvider, entry: DictionaryEntry | None,
                  curated: CuratedWord | None) -> tuple[dict | None, str, DictionaryEntry | None]:
    enrichment = entry.enrichment if entry else None
    status_ = "ok" if enrichment else "unavailable"
    # asked again when missing or made by an older prompt (e.g. before word families); the old answer stays on failure
    if _stale(enrichment) and not isinstance(provider, NotConfiguredProvider):
        if not is_premium(user) and usage_today(db, user, "dictionary_ai") >= limits()["dictionary_ai"]:
            status_ = status_ if enrichment else "quota_reached"
        else:
            db.commit()
            try:
                out = await provider.generate(system=prompts.DICTIONARY_SYSTEM, prompt=prompts.dictionary_prompt(word),
                                              schema=DictionaryEnrichment, temperature=0.1)
                enrichment = {**out.model_dump(), "collocations": out.collocations[:6], "word_family": out.model_dump()["word_family"][:8],
                              "prompt_version": prompts.DICTIONARY_PROMPT_VERSION}
                status_ = "ok"
                if entry is None:
                    entry = DictionaryEntry(word=word, found=False, data={})
                    db.add(entry)
                entry.enrichment = enrichment
                record_usage(db, user, "dictionary_ai")
            except AIError:
                status_ = "ok" if enrichment else "unavailable"
    return enrichment, status_, entry


def _stale(enrichment: dict | None) -> bool:
    return not enrichment or enrichment.get("prompt_version") != prompts.DICTIONARY_PROMPT_VERSION


@router.post("/{raw_word}/enrich")
async def enrich(raw_word: str, user: User = Depends(get_current_user), db: Session = Depends(get_db),
                 provider: LLMProvider = Depends(get_provider)):
    """AI estimates (level, collocations, example) on their own, so the dictionary entry can show first."""
    word = normalise_word(raw_word)
    if not word:
        raise HTTPException(422, detail={"code": "bad_word", "message": "Enter an English word or short phrase.",
                                         "fields": {"word": "bad_word"}})
    limiter.check(f"dict:{user.id}", 60, 60)
    entry = db.scalar(select(DictionaryEntry).where(DictionaryEntry.word == word))
    curated = db.scalar(select(CuratedWord).where(CuratedWord.word == word))
    enrichment, status_, _ = await _enrich(word, user, db, provider, entry, curated)
    db.commit()
    return {"word": word, "enrichment": enrichment, "enrichment_status": status_}


@router.get("/{raw_word}")
async def lookup(raw_word: str, ai: bool = Query(True), user: User = Depends(get_current_user), db: Session = Depends(get_db),
                 fetch=Depends(get_fetcher), provider: LLMProvider = Depends(get_provider)):
    word = normalise_word(raw_word)
    if not word:
        raise HTTPException(422, detail={"code": "bad_word", "message": "Enter an English word or short phrase.",
                                         "fields": {"word": "bad_word"}})
    limiter.check(f"dict:{user.id}", 60, 60)
    curated = db.scalar(select(CuratedWord).where(CuratedWord.word == word))

    entry = db.scalar(select(DictionaryEntry).where(DictionaryEntry.word == word))
    dictionary_error = False
    if entry is None or not is_fresh(entry.fetched_at):
        db.commit()
        try:
            data = await fetch(word)
        except DictionaryUnavailable:
            data, dictionary_error = None, True
        if not dictionary_error:
            if entry is None:
                entry = DictionaryEntry(word=word, found=data is not None, data=data or {})
                db.add(entry)
            else:
                entry.found, entry.data = data is not None, data or {}
                entry.fetched_at = datetime.now(timezone.utc)
            try:
                db.commit()
            except IntegrityError:  # a parallel request cached it first
                db.rollback()
                entry = db.scalar(select(DictionaryEntry).where(DictionaryEntry.word == word))

    # AI estimates (CEFR level, collocations): shared cache; a fresh call counts toward the free daily quota.
    # With ai=false the entry returns straight away and the client asks /enrich separately.
    if ai:
        enrichment, enrichment_status, entry = await _enrich(word, user, db, provider, entry, curated)
    else:
        enrichment = entry.enrichment if entry else None
        if isinstance(provider, NotConfiguredProvider) or not _stale(enrichment):
            enrichment_status = "ok" if enrichment else "unavailable"
        else:
            enrichment_status = "pending"

    record_usage(db, user, "dictionary_lookup")
    db.commit()

    found = bool(entry and entry.found)
    if not found and not enrichment and not curated:
        if dictionary_error:
            raise HTTPException(503, detail={"code": "dictionary_unavailable",
                                             "message": "The dictionary service isn't responding. Try again shortly."})
        raise HTTPException(404, detail={"code": "word_not_found", "message": "No dictionary entry for this word."})
    return {
        "word": word,
        "found": found,
        "dictionary": entry.data if found else None,
        "enrichment": enrichment,
        "enrichment_status": enrichment_status,
        "curated": curated_out(curated) if curated else None,
    }


def curated_out(c: CuratedWord) -> dict:
    return {"id": c.id, "word": c.word, "part_of_speech": c.part_of_speech, "ipa": c.ipa, "level": c.level,
            "entry_type": c.entry_type, "meaning": c.meaning, "meaning_fa": c.meaning_fa, "examples": c.examples,
            "synonyms": c.synonyms, "antonyms": c.antonyms, "collocations": c.collocations, "notes": c.notes,
            "source": c.source, "updated_at": c.updated_at}
