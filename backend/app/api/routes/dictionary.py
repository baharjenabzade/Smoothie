from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.ai import prompts
from app.ai.provider import AIError, LLMProvider, NotConfiguredProvider, get_provider
from app.ai.schemas import DictionaryEnrichment
from app.core.deps import get_current_user
from app.core.ratelimit import limiter
from app.db import get_db
from app.models import CuratedWord, DictionaryEntry, User
from app.services.dictionary import DictionaryUnavailable, get_fetcher, is_fresh, normalise_word
from app.services.plans import is_premium, limits, record_usage, usage_today

router = APIRouter(prefix="/dictionary", tags=["dictionary"])


@router.get("/{raw_word}")
async def lookup(raw_word: str, user: User = Depends(get_current_user), db: Session = Depends(get_db),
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
    enrichment = entry.enrichment if entry else None
    enrichment_status = "ok" if enrichment else "unavailable"
    curated_complete = bool(curated and curated.level and curated.collocations)
    if enrichment is None and not curated_complete and not isinstance(provider, NotConfiguredProvider):
        if not is_premium(user) and usage_today(db, user, "dictionary_ai") >= limits()["dictionary_ai"]:
            enrichment_status = "quota_reached"
        else:
            db.commit()
            try:
                out = await provider.generate(system=prompts.DICTIONARY_SYSTEM, prompt=prompts.dictionary_prompt(word),
                                              schema=DictionaryEnrichment, temperature=0.1)
                enrichment = {**out.model_dump(), "collocations": out.collocations[:6],
                              "prompt_version": prompts.DICTIONARY_PROMPT_VERSION}
                enrichment_status = "ok"
                if entry is None:
                    entry = DictionaryEntry(word=word, found=False, data={})
                    db.add(entry)
                entry.enrichment = enrichment
                record_usage(db, user, "dictionary_ai")
            except AIError:
                enrichment_status = "unavailable"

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
