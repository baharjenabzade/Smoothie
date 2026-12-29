"""A teacher (admin) follows a student's progress and comments on their work; the student reads the comments."""
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.routes import mock, simulator, writing
from app.api.routes.studio import _404, _member, require_admin
from app.core.deps import get_current_user
from app.db import get_db
from app.models import Answer, MockTest, PracticeSession, SimAttempt, TeacherNote, User, WritingAnswer
from app.schemas import SessionDetail
from app.seed.simulator import BY_SLUG
from app.seed.writing import BY_ID
from app.services import insights as svc
from app.services.notifications import notify

router = APIRouter(tags=["teacher"])
A = Depends(require_admin)

Kind = Literal["general", "speaking", "writing", "mock", "test"]
COLUMN = {"speaking": "answer_id", "writing": "writing_answer_id", "mock": "mock_test_id", "test": "sim_attempt_id"}
MODEL = {"speaking": Answer, "writing": WritingAnswer, "mock": MockTest, "test": SimAttempt}


def _utc(d: datetime) -> datetime:
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)  # SQLite hands back naive datetimes; they are UTC


def _student(db: Session, uid: int) -> User:
    u = db.get(User, uid)
    if not u:
        raise _404("No such user.")
    return u


def _owner_id(work) -> int:
    return work.session.user_id if isinstance(work, Answer) else work.user_id


def _notes(db: Session, uid: int) -> list[dict]:
    """Newest first, each with what it is about and where the student can open that."""
    teachers = dict(db.execute(select(User.id, User.name).where(User.id.in_(
        select(TeacherNote.teacher_id).where(TeacherNote.user_id == uid)))).all())
    out = []
    for n in db.scalars(select(TeacherNote).where(TeacherNote.user_id == uid)
                        .order_by(TeacherNote.created_at.desc(), TeacherNote.id.desc())):
        kind = next((k for k, c in COLUMN.items() if getattr(n, c)), "general")
        item_id = getattr(n, COLUMN[kind]) if kind in COLUMN else None
        work = db.get(MODEL[kind], item_id) if item_id else None
        title, link, page_id = "", "", item_id
        if kind == "speaking":
            title, page_id = work.question.text, work.session_id
            link = f"/app/history/{work.session_id}#answer-{work.id}"
        elif kind == "writing":
            title, link = BY_ID.get(work.prompt_id, {}).get("prompt", ""), f"/app/writing/answers/{work.id}"
        elif kind == "mock":
            link = f"/app/mock/{work.id}"
        elif kind == "test":
            title = BY_SLUG.get(work.test_slug, {}).get("title", work.test_slug)
        out.append({"id": n.id, "kind": kind, "item_id": item_id, "page_id": page_id, "title": title, "link": link,
                    "text": n.text, "band": n.band, "teacher": teachers.get(n.teacher_id, ""), "created_at": _utc(n.created_at)})
    return out


@router.get("/teacher-notes")
def my_notes(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _notes(db, user.id)


@router.get("/studio/members/{uid}/profile")
def profile(uid: int, _: User = A, db: Session = Depends(get_db)):
    u = _student(db, uid)
    d, i = svc.dashboard(db, u), svc.insights(db, u)
    mocks = list(db.scalars(select(MockTest).where(MockTest.user_id == uid, MockTest.status == "done")
                            .order_by(MockTest.finished_at)))
    growth = {"speaking": [{"date": p["date"], "band": p["band"]} for p in d["series"]],
              "writing": [], "reading": [], "listening": [],
              "mock": [{"date": m.finished_at, "band": m.overall_band} for m in mocks]}
    for w in db.scalars(select(WritingAnswer).where(WritingAnswer.user_id == uid).order_by(WritingAnswer.created_at)):
        growth["writing"].append({"date": w.created_at, "band": w.overall_band})
    for s in db.scalars(select(SimAttempt).where(SimAttempt.user_id == uid).order_by(SimAttempt.created_at)):
        growth[s.skill].append({"date": s.created_at, "band": s.band})
    # shortcut: the 100 latest pieces of work, add paging when a student outgrows it
    work = [{**w, "kind": "test", "skill": w["kind"]} if w["kind"] in ("reading", "listening") else w
            for w in svc.recent_work(db, u, limit=100)]
    work += [{"kind": "mock", "id": m.id, "title": "", "band": m.overall_band, "created_at": m.finished_at} for m in mocks]
    work.sort(key=lambda w: _utc(w["created_at"]), reverse=True)
    return {"member": _member(u), "target": u.target_band, "exam_date": u.exam_date, "exam_type": u.exam_type,
            "weak_skill": u.weak_skill, "level": u.level_cefr, "stats": d["stats"], "overall": d["overall"], "skills": d["skills"],
            "growth": growth, "patterns": i["patterns"], "criteria": i["criteria_recent"],
            "writing_criteria": i["writing_criteria"], "question_types": i["question_types"],
            "work": work[:100], "notes": _notes(db, uid)}


@router.get("/studio/members/{uid}/work/{kind}/{item_id}")
def work(uid: int, kind: Literal["speaking", "writing", "mock", "test"], item_id: int, _: User = A, db: Session = Depends(get_db)):
    """One piece of the student's work as they see it. For Speaking, item_id is the practice session."""
    u = _student(db, uid)
    x = db.get(PracticeSession if kind == "speaking" else MODEL[kind], item_id)
    if not x or x.user_id != uid or (kind == "mock" and x.status != "done"):
        raise _404()
    out: dict = {"kind": kind, "student": u.name}
    if kind == "speaking":
        out["session"] = SessionDetail.model_validate({**svc.session_summary(x), "answers": x.answers}, from_attributes=True)
    elif kind == "writing":
        out["writing"] = writing._out(x)
    elif kind == "mock":
        out["mock"] = mock._detail(x)
    else:
        t = BY_SLUG.get(x.test_slug)  # None when this server doesn't have the paper
        texts = svc._question_texts(t) if t else {}
        items = simulator.grade(t, x.answers or {})[1] if t else []
        out["test"] = {"title": t["title"] if t else x.test_slug, "skill": x.skill, "score": x.score, "total": x.total,
                       "band": x.band, "created_at": x.created_at,
                       "items": [{**i, "question": texts.get(str(i["n"]), ("", ""))[1]} for i in items]}
    return {**out, "notes": [n for n in _notes(db, uid) if n["kind"] == kind and n["page_id"] == item_id]}


class NoteIn(BaseModel):
    kind: Kind = "general"
    item_id: int | None = None
    text: str = Field("", max_length=4000)
    band: float | None = Field(None, ge=1, le=9, multiple_of=0.5)  # the teacher's own band for this answer

    @model_validator(mode="after")
    def _clean(self):
        self.text = self.text.strip()
        if self.band is not None and self.kind not in ("speaking", "writing"):
            raise ValueError("Only speaking and writing answers take a band.")
        if not self.text and self.band is None:
            raise ValueError("Write a comment first.")
        return self


@router.post("/studio/members/{uid}/notes", status_code=201)
def add_note(uid: int, data: NoteIn, teacher: User = A, db: Session = Depends(get_db)):
    _student(db, uid)
    n = TeacherNote(user_id=uid, teacher_id=teacher.id, text=data.text, band=data.band)
    if data.kind != "general":
        item = db.get(MODEL[data.kind], data.item_id) if data.item_id else None
        if not item or _owner_id(item) != uid:
            raise _404()
        setattr(n, COLUMN[data.kind], item.id)
    db.add(n)
    db.flush()
    out = next(x for x in _notes(db, uid) if x["id"] == n.id)
    # the comment itself stays on the page, so deleting it leaves no copy in the notification
    notify(db, uid, "teacher_note", actor_id=teacher.id, data={"name": teacher.name, "work": data.kind},
           link=out["link"] or "/app/insights#teacher")
    db.commit()
    return out


@router.get("/studio/marking")
def marking(_: User = A, db: Session = Depends(get_db)):
    """How the AI's marks hold up: against the teacher's own bands, and with the learners who read the feedback."""
    out = {}
    for kind, model in (("speaking", Answer), ("writing", WritingAnswer)):
        col = getattr(TeacherNote, COLUMN[kind])
        # the newest band counts when the teacher marked the same answer twice
        rows = db.execute(select(col, TeacherNote.band, model.overall_band).join(model, model.id == col)
                          .where(TeacherNote.band.is_not(None)).order_by(TeacherNote.id)).all()
        gaps = list({item: ai - own for item, own, ai in rows}.values())
        votes = dict(db.execute(select(model.helpful, func.count()).where(model.helpful.is_not(None)).group_by(model.helpful)).all())
        out[kind] = {"compared": len(gaps), "gap": round(sum(gaps) / len(gaps), 2) if gaps else None,
                     "helpful": votes.get(True, 0), "not_helpful": votes.get(False, 0)}
    return out


@router.delete("/studio/notes/{nid}", status_code=204)
def delete_note(nid: int, _: User = A, db: Session = Depends(get_db)):
    n = db.get(TeacherNote, nid)
    if not n:
        raise _404()
    db.delete(n)
    db.commit()
