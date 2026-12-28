import re
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.core.ratelimit import limiter
from app.db import get_db
from app.models import SimAttempt, User
from app.services.plans import is_premium
from app.seed import papers
from app.seed import simulator as content
from app.seed import writing as writing_content

router = APIRouter(prefix="/simulator", tags=["simulator"])


class AnswersIn(BaseModel):
    answers: dict[Annotated[str, Field(max_length=8)], Annotated[str, Field(max_length=200)]] = Field(default_factory=dict, max_length=60)
    mode: str = Field("exam", pattern="^(practice|exam)$")


def can_open(user: User, paper: dict | None) -> bool:
    return paper is None or paper["free"] or is_premium(user)


def _locked() -> HTTPException:
    return HTTPException(403, detail={"code": "premium_required", "message": "This test is part of Premium."})


def _test(slug: str, user: User) -> dict:
    t = content.BY_SLUG.get(slug)
    if not t:
        raise HTTPException(404, detail={"code": "not_found", "message": "Test not found."})
    if not can_open(user, papers.PAPER_OF_SLUG.get(slug)):
        raise _locked()
    return t


def _asset_url(slug: str, name: str | None) -> str | None:
    p = papers.PAPER_OF_SLUG.get(slug)
    return f"/api/simulator/papers/{p['id']}/assets/{name}" if p and name else None


def _norm(s: str) -> str:
    return " ".join(re.sub(r"[^\w\s'-]", " ", (s or "").lower()).split())


def _variants(answer: str) -> list[str]:
    """Book-key notation as typed answers: "(triangular) graph" also accepts "graph", "rock(s)" "rock",
    "Friday/Sunday" either day. Without this a right answer written the short way was marked wrong."""
    out = [""]
    for tok in re.sub(r"\s*/\s*", "/", answer.replace(",", " ")).split():
        opts = []
        for alt in tok.split("/"):
            if m := re.fullmatch(r"\((.+)\)", alt):  # a whole optional word
                opts += [m.group(1), ""]
            else:  # an optional ending such as 13(th), answer(ing)
                opts += [re.sub(r"\(([^)]*)\)", r"\1", alt), re.sub(r"\([^)]*\)", "", alt)]
        out = [f"{o} {x}" for o in out for x in dict.fromkeys(opts)][:64]  # shortcut: caps odd keys at 64 forms
    return [v for v in (_norm(v) for v in out) if v]


def key(t: dict) -> dict[str, dict]:
    """Question number -> accepted answers, explanation and the answer as shown."""
    k: dict[str, dict] = {}
    for part in t["parts"]:
        for g in part["groups"]:
            if g["type"] == "gap":
                for n, accepted in g["answers"].items():
                    k[n] = {"accepted": list(dict.fromkeys(v for a in accepted for v in [_norm(a), *_variants(a)])),
                            "shown": accepted[0], "explain": g["explain"][n]}
            elif g.get("any_order"):  # "choose TWO letters": each answer may go in either box, once
                pool = [_norm(q["answer"]) for q in g["questions"]]
                for q in g["questions"]:
                    k[str(q["n"])] = {"accepted": pool, "shown": q["answer"], "explain": q["explain"], "pool": g["questions"][0]["n"]}
            else:
                for q in g["questions"]:
                    k[str(q["n"])] = {"accepted": [_norm(q["answer"])], "shown": q["answer"], "explain": q["explain"]}
    return k


def public(t: dict) -> dict:
    """The test without its answer key. Listening scripts stay: the page shows them as transcripts."""
    if t["skill"] == "writing":
        return {**t, "tasks": [writing_content.public(writing_content.BY_ID[i]) for i in t["tasks"]]}
    parts = []
    for part in t["parts"]:
        groups = []
        for g in part["groups"]:
            g2 = {k: v for k, v in g.items() if k not in ("answers", "explain", "image")}
            if g.get("image"):  # a diagram, map or plan the questions label
                g2["image_url"] = _asset_url(t["slug"], g["image"])
            if "questions" in g2:
                g2["questions"] = [{k: v for k, v in q.items() if k not in ("answer", "explain")} for q in g2["questions"]]
            groups.append(g2)
        p2 = {**part, "groups": groups}
        if "script" in part:
            p2["script"] = [{"voice": v, "text": s} for v, s in part["script"]]
        if part.get("audio"):
            p2 = {k: v for k, v in p2.items() if k != "audio"} | {"audio_url": _asset_url(t["slug"], part["audio"])}
        parts.append(p2)
    return {**t, "parts": parts, "total": len(key(t))}


def grade(t: dict, answers: dict[str, str]) -> tuple[int, list[dict]]:
    items, score, used = [], 0, set()
    for n, k in sorted(key(t).items(), key=lambda x: int(x[0])):
        given = (answers.get(n) or "").strip()
        squash = lambda s: re.sub(r"[\s-]", "", s)  # "halfway" = "half way", "dry land" = "dry-land"
        ok = bool(given) and squash(_norm(given)) in {squash(a) for a in k["accepted"]}
        if ok and "pool" in k:  # the same letter twice scores once
            ok = (k["pool"], _norm(given)) not in used
            used.add((k["pool"], _norm(given)))
        score += ok
        items.append({"n": int(n), "given": given, "correct": ok, "answer": k["shown"], "explain": k["explain"]})
    return score, items


def _paper_out(p: dict, user: User, best: dict[str, float]) -> dict:
    status_ = "soon" if not p["sections"] else "open" if can_open(user, p) else "locked"
    return {"id": p["id"], "series": p["series"], "book": p["book"], "number": p["number"], "title": p["title"],
            "free": p["free"], "status": status_,
            "sections": {sk: {"slug": slug, "minutes": content.BY_SLUG[slug]["minutes"], "best_band": best.get(slug)}
                         for sk, slug in p["sections"].items()}}


def _best(db: Session, user: User) -> dict[str, float]:
    best: dict[str, float] = {}
    for a in db.scalars(select(SimAttempt).where(SimAttempt.user_id == user.id)):
        if a.test_slug not in best or a.band > best[a.test_slug]:
            best[a.test_slug] = a.band
    return best


@router.get("/papers")
def list_papers(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Every paper (complete test) with what this learner may open and their best band per section."""
    best = _best(db, user)
    return {"premium": is_premium(user), "items": [_paper_out(p, user, best) for p in papers.PAPERS]}


@router.get("/papers/{paper_id}")
def get_paper(paper_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = papers.BY_ID.get(paper_id)
    if not p:
        raise HTTPException(404, detail={"code": "not_found", "message": "Test not found."})
    return {"premium": is_premium(user), **_paper_out(p, user, _best(db, user))}


@router.get("/papers/{paper_id}/assets/{name}")
def paper_asset(paper_id: str, name: str, user: User = Depends(get_current_user)):
    """Licensed audio and chart images: only for learners who may open the test, never as public static files."""
    f = papers.asset_path(paper_id, name)
    if not f:
        raise HTTPException(404, detail={"code": "not_found", "message": "File not found."})
    if not can_open(user, papers.BY_ID[paper_id]):
        raise _locked()
    return FileResponse(f)


@router.get("/tests/{slug}")
def get_test(slug: str, user: User = Depends(get_current_user)):
    return public(_test(slug, user))


@router.post("/tests/{slug}/check")
def check(slug: str, body: AnswersIn, user: User = Depends(get_current_user)):
    """Practice mode: mark the questions answered so far, without saving an attempt."""
    t = _test(slug, user)
    if t["skill"] == "writing":
        raise HTTPException(400, detail={"code": "not_gradable", "message": "Writing is marked by the AI examiner."})
    _, items = grade(t, body.answers)
    return {"items": [i for i in items if str(i["n"]) in body.answers]}


@router.post("/tests/{slug}/submit", status_code=status.HTTP_201_CREATED)
def submit(slug: str, body: AnswersIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    limiter.check(f"sim-submit:{user.id}", 30, 3600)  # each submit stores a row
    t = _test(slug, user)
    if t["skill"] == "writing":
        raise HTTPException(400, detail={"code": "not_gradable", "message": "Writing is marked by the AI examiner."})
    score, items = grade(t, body.answers)
    band = content.band_for(t["skill"], score)
    a = SimAttempt(user_id=user.id, test_slug=slug, skill=t["skill"], mode=body.mode,
                   answers={k: v[:200] for k, v in body.answers.items()}, score=score, total=len(items), band=band)
    db.add(a)
    db.commit()
    return {"id": a.id, "score": score, "total": len(items), "band": band, "items": items}
