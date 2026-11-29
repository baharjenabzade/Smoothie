"""Word lookup: Free Dictionary API (meanings, IPA, recorded audio, synonyms/antonyms) + AI estimates
(CEFR level, collocations). Results are cached in the database and shared, since they aren't personal."""
import re
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

import httpx

from app.core.config import get_settings

WORD_RE = re.compile(r"^[A-Za-z][A-Za-z' -]{0,58}[A-Za-z]$|^[A-Za-z]$")


def normalise_word(raw: str) -> str | None:
    w = " ".join(raw.strip().lower().split())
    return w if WORD_RE.match(w) else None


def _accent(url: str) -> str:
    u = url.lower()
    return "uk" if "-uk" in u else "us" if "-us" in u else "au" if "-au" in u else ""


def normalise(entries: list[dict]) -> dict:
    """Merge the API's entries into one compact structure."""
    phonetics, seen_audio = [], set()
    text_fallback = ""
    meanings: dict[str, dict] = {}
    source = ""
    for e in entries:
        text_fallback = text_fallback or e.get("phonetic") or ""
        source = source or (e.get("sourceUrls") or [""])[0]
        for p in e.get("phonetics", []):
            audio = p.get("audio") or ""
            if audio and audio not in seen_audio:
                seen_audio.add(audio)
                phonetics.append({"text": p.get("text") or "", "audio": audio, "accent": _accent(audio)})
            elif p.get("text") and not any(x["text"] == p["text"] for x in phonetics):
                phonetics.append({"text": p["text"], "audio": "", "accent": ""})
        for m in e.get("meanings", []):
            pos = m.get("partOfSpeech") or "other"
            slot = meanings.setdefault(pos, {"part_of_speech": pos, "definitions": [], "synonyms": [], "antonyms": []})
            for d in m.get("definitions", []):
                if len(slot["definitions"]) < 4:
                    slot["definitions"].append({"definition": d.get("definition", ""), "example": d.get("example", "")})
                for k in ("synonyms", "antonyms"):
                    slot[k].extend(x for x in d.get(k, []) if x not in slot[k])
            for k in ("synonyms", "antonyms"):
                slot[k].extend(x for x in m.get(k, []) if x not in slot[k])
    for slot in meanings.values():
        slot["synonyms"] = slot["synonyms"][:8]
        slot["antonyms"] = slot["antonyms"][:8]
    phonetics.sort(key=lambda p: (not p["audio"], {"uk": 0, "us": 1}.get(p["accent"], 2)))
    if not phonetics and text_fallback:
        phonetics.append({"text": text_fallback, "audio": "", "accent": ""})
    return {"phonetics": phonetics[:4], "meanings": list(meanings.values()), "source_url": source,
            "license": "CC BY-SA 3.0 (Wiktionary, via dictionaryapi.dev)"}


class DictionaryUnavailable(Exception):
    pass


_primary_down_until = 0.0


UA = {"User-Agent": "Smoothie/1.0 (IELTS speaking practice app)"}
async def _free_dictionary(client: httpx.AsyncClient, word: str) -> dict | None:
    r = await client.get(get_settings().dictionary_api_url + quote(word))
    if r.status_code == 404:
        return None
    if r.status_code != 200:
        raise DictionaryUnavailable()
    return normalise(r.json())


POS = {"n": "noun", "v": "verb", "adj": "adjective", "adv": "adverb", "u": "other"}


async def _datamuse(client: httpx.AsyncClient, word: str) -> dict | None:
    """Fallback: Datamuse (no key, no contact details needed): definitions by part of speech, IPA,
    synonyms and antonyms. It has no recorded audio, so the app uses the device voice instead."""
    dm = "https://api.datamuse.com/words"
    r = await client.get(dm, params={"sp": word, "md": "dr", "ipa": "1", "max": "1"})
    if r.status_code != 200:
        raise DictionaryUnavailable()
    info = r.json()
    if not info or info[0].get("word", "").lower() != word or not info[0].get("defs"):
        return None
    by_pos: dict[str, dict] = {}
    for raw in info[0]["defs"]:
        tag, _, text = raw.partition("	")
        pos = POS.get(tag, "other")
        slot = by_pos.setdefault(pos, {"part_of_speech": pos, "definitions": [], "synonyms": [], "antonyms": []})
        if len(slot["definitions"]) < 4 and text.strip():
            slot["definitions"].append({"definition": text.strip(), "example": ""})
    ipa = next((t.split(":", 1)[1] for t in info[0].get("tags", []) if t.startswith("ipa_pron:")), "")
    try:
        syn = [x["word"] for x in (await client.get(dm, params={"rel_syn": word, "max": "8"})).json()]
        ant = [x["word"] for x in (await client.get(dm, params={"rel_ant": word, "max": "8"})).json()]
    except (httpx.HTTPError, ValueError, KeyError):
        syn, ant = [], []
    meanings = list(by_pos.values())
    meanings[0]["synonyms"], meanings[0]["antonyms"] = syn, ant
    return {"phonetics": [{"text": f"/{ipa}/", "audio": "", "accent": ""}] if ipa else [], "meanings": meanings,
            "source_url": "", "license": "Definitions, IPA, synonyms and antonyms: Datamuse (WordNet and Wiktionary data)."}


async def fetch_free_dictionary(word: str) -> dict | None:
    """Returns normalised data, None if the word isn't found. Raises DictionaryUnavailable if every source fails.

    Tries the Free Dictionary API first (it includes recorded pronunciations); if it's unreachable or refuses
    the request, falls back to Datamuse."""
    global _primary_down_until
    async with httpx.AsyncClient(timeout=8.0, headers=UA, follow_redirects=True) as client:
        if time.monotonic() >= _primary_down_until:
            try:
                return await _free_dictionary(client, word)
            except (httpx.HTTPError, DictionaryUnavailable, ValueError, TypeError, AttributeError):
                _primary_down_until = time.monotonic() + 600  # skip the primary source for 10 minutes
        try:
            return await _datamuse(client, word)
        except (httpx.HTTPError, ValueError, TypeError, AttributeError) as exc:
            raise DictionaryUnavailable() from exc


def get_fetcher():
    """FastAPI dependency so tests can swap the network call."""
    return fetch_free_dictionary


def is_fresh(fetched_at: datetime) -> bool:
    ts = fetched_at if fetched_at.tzinfo else fetched_at.replace(tzinfo=timezone.utc)
    return datetime.now(timezone.utc) - ts < timedelta(days=get_settings().dictionary_cache_days)
