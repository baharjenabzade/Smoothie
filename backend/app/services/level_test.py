"""Short placement test: 20 fixed questions (5 each at A2, B1, B2 and C1) graded to a CEFR level and a rough IELTS band."""
import json
from functools import lru_cache
from pathlib import Path

# score out of 20 -> level, and the IELTS band range that level usually lines up with
LEVELS = [(4, "A1", 2.5, 3.0), (8, "A2", 3.0, 4.0), (12, "B1", 4.0, 5.0), (16, "B2", 5.5, 6.5), (20, "C1", 7.0, 8.0)]


@lru_cache
def bank() -> list[dict]:
    return json.loads((Path(__file__).parent.parent / "seed" / "level_test.json").read_text(encoding="utf-8"))


def public() -> list[dict]:
    return [{k: v for k, v in q.items() if k != "answer"} for q in bank()]


def grade(answers: dict[str, str]) -> dict:
    by_skill: dict[str, list[int]] = {}
    correct = 0
    for q in bank():
        ok = answers.get(q["id"]) == q["answer"]
        correct += ok
        s = by_skill.setdefault(q["skill"], [0, 0])
        s[0] += ok
        s[1] += 1
    level, low, high = next((lv, lo, hi) for top, lv, lo, hi in LEVELS if correct <= top)
    return {"correct": correct, "total": len(bank()), "level": level, "band_low": low, "band_high": high,
            "skills": {k: {"correct": c, "total": t} for k, (c, t) in by_skill.items()}}
