import re
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.core.ratelimit import limiter
from app.db import get_db
from app.models import SimAttempt, User
from app.seed import simulator as content
from app.seed import writing as writing_content

router = APIRouter(prefix="/simulator", tags=["simulator"])


class AnswersIn(BaseModel):
    answers: dict[Annotated[str, Field(max_length=8)], Annotated[str, Field(max_length=200)]] = Field(default_factory=dict, max_length=60)
    mode: str = Field("exam", pattern="^(practice|exam)$")


def _test(slug: str) -> dict:
    t = content.BY_SLUG.get(slug)
    if not t:
        raise HTTPException(404, detail={"code": "not_found", "message": "Test not found."})
    return t


def _norm(s: str) -> str:
    return " ".join(re.sub(r"[^\w\s'-]", " ", (s or "").lower()).split())


def key(t: dict) -> dict[str, dict]:
    """Question number -> accepted answers, explanation and the answer as shown."""
    k: dict[str, dict] = {}
    for part in t["parts"]:
        for g in part["groups"]:
            if g["type"] == "gap":
                for n, accepted in g["answers"].items():
                    k[n] = {"accepted": [_norm(a) for a in accepted], "shown": accepted[0], "explain": g["explain"][n]}
            else:
                for q in g["questions"]:
                    k[str(q["n"])] = {"accepted": [_norm(q["answer"])], "shown": q["answer"], "explain": q["explain"]}
    return k


def public(t: dict) -> dict:
    """The test without its answer key. Listening scripts stay: the browser reads them aloud."""
    if t["skill"] == "writing":
        return {**t, "tasks": [writing_content.public(writing_content.BY_ID[i]) for i in t["tasks"]]}
    parts = []
    for part in t["parts"]:
        groups = []
        for g in part["groups"]:
            g2 = {k: v for k, v in g.items() if k not in ("answers", "explain")}
            if "questions" in g2:
                g2["questions"] = [{k: v for k, v in q.items() if k not in ("answer", "explain")} for q in g2["questions"]]
            groups.append(g2)
        p2 = {**part, "groups": groups}
        if "script" in part:
            p2["script"] = [{"voice": v, "text": s} for v, s in part["script"]]
        parts.append(p2)
    return {**t, "parts": parts, "total": len(key(t))}


def grade(t: dict, answers: dict[str, str]) -> tuple[int, list[dict]]:
    items, score = [], 0
    for n, k in sorted(key(t).items(), key=lambda x: int(x[0])):
        given = (answers.get(n) or "").strip()
        ok = bool(given) and _norm(given) in k["accepted"]
        score += ok
        items.append({"n": int(n), "given": given, "correct": ok, "answer": k["shown"], "explain": k["explain"]})
    return score, items


@router.get("/tests")
def list_tests(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    best = {}
    for a in db.scalars(select(SimAttempt).where(SimAttempt.user_id == user.id)):
        if a.test_slug not in best or a.band > best[a.test_slug]:
            best[a.test_slug] = a.band
    return {"items": [{"slug": t["slug"], "skill": t["skill"], "title": t["title"], "minutes": t["minutes"],
                       "best_band": best.get(t["slug"])} for t in content.TESTS]}


@router.get("/tests/{slug}")
def get_test(slug: str, user: User = Depends(get_current_user)):
    return public(_test(slug))


@router.post("/tests/{slug}/check")
def check(slug: str, body: AnswersIn, user: User = Depends(get_current_user)):
    """Practice mode: mark the questions answered so far, without saving an attempt."""
    t = _test(slug)
    if t["skill"] == "writing":
        raise HTTPException(400, detail={"code": "not_gradable", "message": "Writing is marked by the AI examiner."})
    _, items = grade(t, body.answers)
    return {"items": [i for i in items if str(i["n"]) in body.answers]}


@router.post("/tests/{slug}/submit", status_code=status.HTTP_201_CREATED)
def submit(slug: str, body: AnswersIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    limiter.check(f"sim-submit:{user.id}", 30, 3600)  # each submit stores a row
    t = _test(slug)
    if t["skill"] == "writing":
        raise HTTPException(400, detail={"code": "not_gradable", "message": "Writing is marked by the AI examiner."})
    score, items = grade(t, body.answers)
    band = content.band_for(t["skill"], score)
    a = SimAttempt(user_id=user.id, test_slug=slug, skill=t["skill"], mode=body.mode,
                   answers={k: v[:200] for k, v in body.answers.items()}, score=score, total=len(items), band=band)
    db.add(a)
    db.commit()
    return {"id": a.id, "score": score, "total": len(items), "band": band, "items": items}
