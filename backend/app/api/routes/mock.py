"""Speaking mock tests with a teacher: booking and paying (learner), times, link and evaluation (teacher).
Reports of the older AI-marked mock tests stay readable under /mock-tests."""
import uuid
from datetime import datetime, timedelta
from typing import Annotated
from urllib.parse import quote
from xml.etree.ElementTree import ParseError

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile, status
from pydantic import AwareDatetime, BaseModel, Field, StringConstraints
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.ai import prompts
from app.ai.provider import LLMProvider, get_provider
from app.ai.schemas import EvaluationNotes
from app.api.routes.rewards import start_payment
from app.api.routes.sticky import drop_notes
from app.api.routes.studio import require_admin
from app.core.config import get_settings
from app.core.deps import ai_rate_limit, get_current_user
from app.db import get_db
from app.models import KnowledgeDoc, MockSlot, MockTest, Payment, User
from app.services import knowledge
from app.services import mock as svc
from app.services.payments import get_gateway

router = APIRouter(tags=["mock tests"])
A = Depends(require_admin)


def _404(message: str = "Mock test not found."):
    return HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "not_found", "message": message})


def _409(code: str, message: str):
    return HTTPException(409, detail={"code": code, "message": message, "retryable": False})


# ---- older AI reports
def _owned(db: Session, user: User, test_id: int) -> MockTest:
    t = db.get(MockTest, test_id)
    if not t or t.user_id != user.id:
        raise _404()
    return t


def _detail(t: MockTest) -> dict:
    return {**svc.summary(t), "questions": t.questions, "feedback": t.feedback, "metrics": t.metrics, "model": t.model}


@router.get("/mock-tests")
def list_tests(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return [svc.summary(t) for t in db.scalars(select(MockTest).where(
        MockTest.user_id == user.id, MockTest.status == "done").order_by(MockTest.finished_at.desc()).limit(50))]


@router.get("/mock-tests/{test_id}")
def get_test(test_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _detail(_owned(db, user, test_id))


@router.delete("/mock-tests/{test_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_test(test_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.delete(_owned(db, user, test_id))
    drop_notes(db, user, f"/app/mock/{test_id}")
    db.commit()


# ---- the learner books a time
def _mine(db: Session, user: User, slot_id: int, *states: str) -> MockSlot:
    s = db.get(MockSlot, slot_id)
    if not s or s.user_id != user.id or s.status not in states:
        raise _404()
    return s


@router.get("/mock-slots")
def slots(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = get_settings()
    free = db.scalars(select(MockSlot).where(svc.free_now()).order_by(MockSlot.starts_at).limit(100))
    mine = [m for m in db.scalars(select(MockSlot).where(MockSlot.user_id == user.id).order_by(MockSlot.starts_at.desc()))
            if m.status != "held" or svc.utc(m.held_until) > svc.now()]
    return {"price": s.mock_test_price, "currency": s.price_currency, "minutes": s.mock_test_minutes,
            "payments_connected": get_gateway() is not None, "credits": svc.credits(db, user.id),
            "open": [{"id": x.id, "starts_at": svc.utc(x.starts_at), "minutes": x.minutes} for x in free],
            "mine": [svc.slot_out(m) for m in mine]}


@router.post("/mock-slots/{slot_id}/book")
def book(slot_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db), gateway=Depends(get_gateway)):
    """Holds the time while the learner pays. A learner with a paid test left over gets it at once."""
    if db.scalar(select(MockSlot.id).where(MockSlot.user_id == user.id, MockSlot.status == "held", MockSlot.held_until > svc.now())):
        raise _409("hold_exists", "You already have a time waiting for payment.")
    if not svc.hold(db, user, slot_id, svc.PAY_HOLD if gateway else svc.MANUAL_HOLD):
        db.rollback()
        raise _409("slot_taken", "This time was just taken. Pick another one.")
    s = db.get(MockSlot, slot_id)
    db.refresh(s)
    s.held_until = min(svc.utc(s.held_until), svc.utc(s.starts_at))
    if svc.use_credit(db, s):
        svc.confirm(db, s)
    elif not gateway:
        svc.tell_teacher(db, s, "asked")
    db.commit()
    return svc.slot_out(s)


@router.delete("/mock-slots/{slot_id}/book", status_code=204)
def give_back(slot_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Before paying, the learner can let the time go."""
    s = _mine(db, user, slot_id, "held")
    s.status, s.user_id, s.held_until = "open", None, None
    db.commit()


@router.post("/mock-slots/{slot_id}/pay")
async def pay(slot_id: int, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db),
              gateway=Depends(get_gateway)):
    s = _mine(db, user, slot_id, "held")
    if gateway:
        s.held_until = max(svc.utc(s.held_until), svc.now() + svc.PAY_HOLD)  # don't lose the time on the payment page
    return {"redirect_url": await start_payment(
        db, user, gateway, request, amount=int(get_settings().mock_test_price), interval="mock", slot_id=s.id,
        description="Smoothie speaking mock test with a teacher")}


@router.get("/mock-slots/{slot_id}/evaluation")
def download(slot_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = db.get(MockSlot, slot_id)
    if not s or not s.file_name or (s.user_id != user.id and not user.is_admin):
        raise _404("File not found.")
    return Response(s.file_data, media_type=s.file_mime, headers={
        "Content-Disposition": f"attachment; filename*=UTF-8''{quote(s.file_name)}"})


# ---- the teacher
def _slot(db: Session, slot_id: int, *states: str) -> MockSlot:
    s = db.get(MockSlot, slot_id)
    if not s:
        raise _404()
    if states and s.status not in states:
        raise _409("wrong_state", "This time has changed. Reload the page.")
    return s


def _row(db: Session, s: MockSlot) -> dict:
    u = db.get(User, s.user_id) if s.user_id else None
    return {**svc.slot_out(s), "student": {"id": u.id, "name": u.name, "email": u.email} if u else None,
            "learned": s.doc_id is not None}


@router.get("/studio/mock-slots")
def all_slots(_: User = A, db: Session = Depends(get_db)):
    # shortcut: the 200 latest times, add paging when a teacher outgrows it
    rows = db.scalars(select(MockSlot).order_by(MockSlot.starts_at.desc()).limit(200))
    # an open time that passed without a learner is of no more use
    return [_row(db, s) for s in rows if s.user_id or svc.utc(s.starts_at) > svc.now()]


class SlotIn(BaseModel):
    starts_at: AwareDatetime


@router.post("/studio/mock-slots", status_code=201)
def open_slot(data: SlotIn, teacher: User = A, db: Session = Depends(get_db)):
    start = data.starts_at.astimezone(svc.timezone.utc)
    length = get_settings().mock_test_minutes
    if start <= svc.now():
        raise HTTPException(422, detail={"code": "slot_past", "message": "Pick a time in the future."})
    near = db.scalars(select(MockSlot).where(MockSlot.teacher_id == teacher.id, MockSlot.starts_at < start + timedelta(minutes=length),
                                             MockSlot.starts_at > start - timedelta(hours=12)))
    if any(svc.utc(x.starts_at) + timedelta(minutes=x.minutes) > start for x in near):
        raise _409("slot_overlap", "You already have a time then.")
    s = MockSlot(teacher_id=teacher.id, starts_at=start, minutes=length)
    db.add(s)
    db.commit()
    return _row(db, s)


@router.delete("/studio/mock-slots/{slot_id}", status_code=204)
def cancel_slot(slot_id: int, _: User = A, db: Session = Depends(get_db)):
    """Removes a time. If it was paid, the learner is told and can book another one without paying again."""
    s = _slot(db, slot_id, "open", "held", "booked")
    if s.user_id:
        svc.tell_student(db, s, "cancelled_paid" if s.status == "booked" else "cancelled")
    db.execute(update(Payment).where(Payment.slot_id == s.id).values(slot_id=None))
    db.delete(s)
    db.commit()


class PaidIn(BaseModel):
    user_id: int  # who paid: a page left open may show a learner whose hold ran out and went to someone else


@router.post("/studio/mock-slots/{slot_id}/paid")
def mark_paid(slot_id: int, data: PaidIn, _: User = A, db: Session = Depends(get_db)):
    """The learner paid the teacher directly (card to card)."""
    s = _slot(db, slot_id, "held")
    if s.user_id != data.user_id:
        raise _409("wrong_state", "This time has changed. Reload the page.")
    st = get_settings()
    db.add(Payment(user_id=s.user_id, provider="manual", interval="mock", amount=int(st.mock_test_price), currency=st.price_currency,
                   authority=f"manual-{uuid.uuid4().hex}", status="paid", paid_at=svc.now(), slot_id=s.id))
    svc.confirm(db, s)
    db.commit()
    return _row(db, s)


class LinkIn(BaseModel):
    link: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500, pattern=r"^https://[^\s/]+\S*$")]


@router.put("/studio/mock-slots/{slot_id}/link")
def set_link(slot_id: int, data: LinkIn, _: User = A, db: Session = Depends(get_db)):
    s = _slot(db, slot_id, "booked")
    if s.link != data.link:
        s.link = data.link
        svc.tell_student(db, s, "link")
        db.commit()
    return _row(db, s)


Score = Annotated[float, Form(ge=0, le=9, multiple_of=0.5)]


@router.post("/studio/mock-slots/{slot_id}/evaluation")
def evaluate(slot_id: int, overall: Score, fluency_coherence: Score, lexical_resource: Score, grammar: Score, pronunciation: Score,
             file: UploadFile | None = File(None), _: User = A, db: Session = Depends(get_db)):
    """The band scores and the file. Later the scores can be corrected without sending the file again."""
    s = _slot(db, slot_id, "booked", "done")
    if file:
        _keep_file(s, file)
    elif not s.file_name:
        raise HTTPException(422, detail={"code": "bad_file", "message": "Upload a PDF or Word (.docx) file."})
    s.bands = {"overall": overall, "fluency_coherence": fluency_coherence, "lexical_resource": lexical_resource,
               "grammar": grammar, "pronunciation": pronunciation}
    s.status, s.evaluated_at = "done", svc.now()
    svc.tell_student(db, s, "evaluation")
    db.commit()
    return _row(db, s)


def _keep_file(s: MockSlot, file: UploadFile) -> None:
    data = file.file.read(svc.MAX_FILE_BYTES + 1)
    if len(data) > svc.MAX_FILE_BYTES:
        raise HTTPException(413, detail={"code": "file_too_large", "message": "The file can be up to 5 MB."})
    mime = svc.file_type(data)
    if not mime:
        raise HTTPException(415, detail={"code": "bad_file", "message": "Upload a PDF or Word (.docx) file."})
    stem = "".join(c for c in (file.filename or "").replace("\\", "/").rsplit("/", 1)[-1].rsplit(".", 1)[0] if c.isprintable())
    s.file_name = (stem.strip()[:120] or "evaluation") + (".pdf" if mime == svc.PDF else ".docx")
    s.file_mime, s.file_data = mime, data


@router.post("/studio/mock-slots/{slot_id}/notes")
async def draft_notes(slot_id: int, _: User = A, __: User = Depends(ai_rate_limit), db: Session = Depends(get_db),
                      provider: LLMProvider = Depends(get_provider)):
    """Turns the evaluation file into marking notes without the learner's name, for the teacher to check. Saves nothing."""
    s = _slot(db, slot_id, "done")
    data, mime, name = s.file_data, s.file_mime, db.get(User, s.user_id).name
    db.commit()  # don't hold the connection while the AI reads
    text = ""
    if mime == svc.DOCX:
        try:
            text = svc.docx_text(data)
        except (ParseError, KeyError):
            pass
        if not text:
            raise HTTPException(422, detail={"code": "file_unreadable", "message": "There is no text in this file."})
    out = await provider.generate(
        system=prompts.EVALUATION_NOTES_SYSTEM, prompt=prompts.evaluation_notes_prompt(text), schema=EvaluationNotes, temperature=0.1,
        audio_parts=None if text else [("The teacher's evaluation file:", data, svc.PDF)], timeout_seconds=120)
    return {"text": svc.without_name(out.notes, name)}


class NotesIn(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True)] = Field(min_length=20, max_length=20_000)


@router.put("/studio/mock-slots/{slot_id}/notes")
def save_notes(slot_id: int, data: NotesIn, _: User = A, db: Session = Depends(get_db)):
    """The notes the teacher approved join the reference library, where the AI reads them when it marks Speaking."""
    s = _slot(db, slot_id, "done")
    d = db.get(KnowledgeDoc, s.doc_id) if s.doc_id else None
    if not d:
        d = KnowledgeDoc(title=f"Teacher evaluation {svc.utc(s.starts_at):%Y-%m-%d} #{s.id}", kind=knowledge.TEACHER_KIND)
        db.add(d)
    d.text = data.text
    db.flush()
    knowledge.rechunk(db, d)
    s.doc_id = d.id
    db.commit()
    return _row(db, s)
