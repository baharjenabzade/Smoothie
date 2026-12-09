"""Weekly vocabulary quiz: the same ten quick two-option questions for everyone in an ISO week.

Questions come from a fixed word bank (app/seed/vocab_quiz.json) and are picked with the week as the random
seed, so every player gets the same set without storing it. Answers and timing are checked on the server:
the browser never receives the correct option until it has answered.
"""
import json
import random
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path

QUESTIONS_PER_WEEK = 10
POINTS_CORRECT = 100
SPEED_BONUS_MAX = 50       # for an answer within FAST_SECONDS
FAST_SECONDS = 2.0
SLOW_SECONDS = 12.0        # no speed bonus from here on
SMOOTHIE_POINTS_PER_CORRECT = 3  # added to the Missions balance when the run is finished


@lru_cache
def bank() -> list[dict]:
    return json.loads((Path(__file__).resolve().parent.parent / "seed" / "vocab_quiz.json").read_text(encoding="utf-8"))


def week_key(now: datetime | None = None) -> str:
    y, w, _ = (now or datetime.now(timezone.utc)).isocalendar()
    return f"{y}-W{w:02d}"


def week_bounds(now: datetime | None = None) -> tuple[datetime, datetime]:
    now = now or datetime.now(timezone.utc)
    start = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    return start, start + timedelta(days=7)


def questions(week: str) -> list[dict]:
    """The week's questions, each with `answer` (the correct option) and `options` in a fixed shuffled order."""
    words = bank()
    rng = random.Random(f"vocab-quiz:{week}")
    picks = rng.sample(words, QUESTIONS_PER_WEEK)
    out = []
    for w in picks:
        kinds = ["synonym", "meaning"] + (["antonym"] if w.get("antonym") else [])
        kind = rng.choice(kinds)
        if kind == "synonym":
            # the opposite is the tempting wrong answer; without one, another word's synonym
            wrong = w.get("antonym") or rng.choice([o for o in words if o is not w])["synonym"]
            answer = w["synonym"]
        elif kind == "antonym":
            wrong, answer = w["synonym"], w["antonym"]
        else:
            wrong = rng.choice([o for o in words if o is not w and o["meaning"] != w["meaning"]])["meaning"]
            answer = w["meaning"]
        options = [answer, wrong]
        rng.shuffle(options)
        out.append({"word": w["word"], "level": w["level"], "kind": kind, "options": options, "answer": answer,
                    "meaning": w["meaning"]})
    return out


def public_question(q: dict, index: int) -> dict:
    return {"index": index, "word": q["word"], "level": q["level"], "kind": q["kind"], "options": q["options"]}


def points_for(correct: bool, seconds: float) -> int:
    if not correct:
        return 0
    if seconds <= FAST_SECONDS:
        bonus = SPEED_BONUS_MAX
    elif seconds >= SLOW_SECONDS:
        bonus = 0
    else:
        bonus = round(SPEED_BONUS_MAX * (SLOW_SECONDS - seconds) / (SLOW_SECONDS - FAST_SECONDS))
    return POINTS_CORRECT + bonus
