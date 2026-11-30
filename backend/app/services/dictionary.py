"""Word lookup: Free Dictionary API (meanings, IPA, recorded audio, synonyms/antonyms) + AI estimates
(CEFR level, collocations). Results are cached in the database and shared, since they aren't personal."""
import asyncio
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
    r = await client.get(get_settings().dictionary_api_url + quote(word), timeout=3.0)
    if r.status_code == 404:
        return None
    if r.status_code != 200:
        exc = DictionaryUnavailable()
        exc.status = r.status_code  # type: ignore[attr-defined]
        raise exc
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
    try:  # synonyms and antonyms in parallel
        rs, ra = await asyncio.gather(client.get(dm, params={"rel_syn": word, "max": "8"}),
                                      client.get(dm, params={"rel_ant": word, "max": "8"}))
        syn, ant = [x["word"] for x in rs.json()], [x["word"] for x in ra.json()]
    except (httpx.HTTPError, ValueError, KeyError):
        syn, ant = [], []
    meanings = list(by_pos.values())
    meanings[0]["synonyms"], meanings[0]["antonyms"] = syn, ant
    return {"phonetics": [{"text": f"/{ipa}/", "audio": "", "accent": ""}] if ipa else [], "meanings": meanings,
            "source_url": "", "license": "Definitions, IPA, synonyms and antonyms: Datamuse (WordNet and Wiktionary data)."}


async def fetch_free_dictionary(word: str) -> dict | None:
    """Returns normalised data, None if the word isn't found. Raises DictionaryUnavailable if every source fails.

    Tries the Free Dictionary API first (it includes recorded pronunciations); if it's unreachable or refuses
    the request, falls back to Datamuse. A refusal (403) skips the primary source for a day, other failures for
    10 minutes, so lookups don't keep paying for a source that isn't answering."""
    global _primary_down_until
    client = _http()
    if time.monotonic() >= _primary_down_until:
        try:
            return await _free_dictionary(client, word)
        except DictionaryUnavailable as exc:
            _primary_down_until = time.monotonic() + (86400 if getattr(exc, "status", 0) == 403 else 600)
        except (httpx.HTTPError, ValueError, TypeError, AttributeError):
            _primary_down_until = time.monotonic() + 600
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


# ---------- instant suggestions while typing ----------

def level_from_frequency(per_million: float) -> str:
    """Rough CEFR estimate from word frequency (occurrences per million words). Only used until a better
    source (curated entry or AI estimate) exists; the UI labels it as an estimate."""
    for limit, lvl in ((100, "A1"), (30, "A2"), (10, "B1"), (3, "B2"), (0.8, "C1")):
        if per_million >= limit:
            return lvl
    return "C2"


_suggest_cache: dict[str, tuple[float, list[dict]]] = {}
_client: httpx.AsyncClient | None = None
_client_loop: object = None


def _http() -> httpx.AsyncClient:
    """One pooled client per event loop: keeps connections warm, so each keystroke costs one round trip."""
    global _client, _client_loop
    loop = asyncio.get_running_loop()
    if _client is None or _client_loop is not loop:
        _client_loop = loop
        _client = httpx.AsyncClient(timeout=httpx.Timeout(6.0, connect=3.0), headers=UA, follow_redirects=True,
                                    limits=httpx.Limits(max_keepalive_connections=8, keepalive_expiry=120))
    return _client


async def datamuse_suggest(prefix: str, limit: int = 8) -> list[dict]:
    """Words starting with `prefix`, most frequent first, each with a short definition and an estimated level.
    Cached in memory for an hour; returns [] quickly if Datamuse is slow or down."""
    key = prefix.lower()
    hit = _suggest_cache.get(key)
    if hit and time.monotonic() - hit[0] < 3600:
        return hit[1]
    try:
        r = await _http().get("https://api.datamuse.com/words", params={"sp": f"{key}*", "md": "dfp", "max": str(limit * 2)}, timeout=2.5)
        rows = r.json() if r.status_code == 200 else []
    except (httpx.HTTPError, ValueError):
        return []
    out = []
    for row in rows:
        w = str(row.get("word", "")).lower()
        if not normalise_word(w):
            continue
        tags = row.get("tags", [])
        freq = next((float(t[2:]) for t in tags if t.startswith("f:")), 0.0)
        pos = next((POS.get(t, "") for t in tags if t in POS), "")
        defs = row.get("defs") or []
        meaning = defs[0].partition("\t")[2].strip() if defs else ""
        out.append({"word": w, "meaning": meaning, "pos": pos, "level": level_from_frequency(freq), "level_estimated": True,
                    "freq": freq, "source": "dictionary"})
    out.sort(key=lambda x: (-(x["meaning"] != ""), -x["freq"]))
    out = out[:limit]
    if len(_suggest_cache) > 3000:
        _suggest_cache.clear()
    _suggest_cache[key] = (time.monotonic(), out)
    return out


def get_suggester():
    """FastAPI dependency so tests can swap the network call."""
    return datamuse_suggest


async def warm_up() -> None:
    """Open the pooled connection to Datamuse at startup so the first search doesn't pay for the handshake."""
    import sys
    if "pytest" in sys.modules:  # tests never touch the network
        return
    try:
        await _http().get("https://api.datamuse.com/words", params={"sp": "a", "max": "1"}, timeout=3.0)
    except httpx.HTTPError:
        pass
