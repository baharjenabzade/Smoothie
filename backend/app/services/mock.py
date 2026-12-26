"""Speaking mock tests with a teacher.

The teacher opens times. A learner picks one, which holds it, and the booking is final once it is paid: online through
the gateway, or marked as paid by the teacher. The teacher then adds the meeting link, and after the test the evaluation
file. A paid test that loses its time (the teacher cancels, or the time went to someone else while the learner was still
paying) stays as a credit: a paid "mock" payment with no time attached, used by the next booking.
"""
import io
import re
import zipfile
from datetime import datetime, timedelta, timezone
from xml.etree import ElementTree

from sqlalchemy import and_, or_, select, update
from sqlalchemy.orm import Session

from app.models import MockSlot, MockTest, Payment, User
from app.services.notifications import notify

PAY_HOLD = timedelta(minutes=30)     # time to finish paying at the gateway
MANUAL_HOLD = timedelta(hours=24)    # no gateway: time for the teacher to confirm the payment
PDF = "application/pdf"
DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
MAX_FILE_BYTES = 5 * 1024 * 1024     # files live in the database, so they survive a redeploy; keep them small
STUDENT_PAGE, TEACHER_PAGE = "/app/mock", "/app/studio?tab=bookings"


def now() -> datetime:
    return datetime.now(timezone.utc)


def utc(d: datetime | None) -> datetime | None:
    return d.replace(tzinfo=timezone.utc) if d and d.tzinfo is None else d  # SQLite hands back naive datetimes


def summary(t: MockTest) -> dict:
    """An AI report from before tests moved to a teacher."""
    return {"id": t.id, "status": t.status, "overall_band": t.overall_band, "bands": t.bands,
            "created_at": t.created_at, "finished_at": t.finished_at}


def slot_out(s: MockSlot) -> dict:
    return {"id": s.id, "starts_at": utc(s.starts_at), "minutes": s.minutes, "status": s.status,
            "held_until": utc(s.held_until), "link": s.link, "bands": s.bands, "file_name": s.file_name, "evaluated_at": utc(s.evaluated_at)}


def free_now():
    """A time nobody holds. A hold that ran out counts as free."""
    return and_(MockSlot.starts_at > now(), or_(MockSlot.status == "open",
                                                and_(MockSlot.status == "held", MockSlot.held_until < now())))


def hold(db: Session, user: User, slot_id: int, length: timedelta) -> bool:
    """One UPDATE, so two learners can never both get the same time."""
    return bool(db.execute(update(MockSlot).where(MockSlot.id == slot_id, free_now())
                           .values(status="held", user_id=user.id, held_until=now() + length)
                           .execution_options(synchronize_session=False)).rowcount)


def _credits(user_id: int):
    return select(Payment.id).where(Payment.user_id == user_id, Payment.interval == "mock", Payment.status == "paid",
                                    Payment.slot_id.is_(None))


def credits(db: Session, user_id: int) -> int:
    return len(db.scalars(_credits(user_id)).all())


def use_credit(db: Session, slot: MockSlot) -> bool:
    pid = db.scalar(_credits(slot.user_id).limit(1))
    return bool(pid and db.execute(update(Payment).where(Payment.id == pid, Payment.slot_id.is_(None))
                                   .values(slot_id=slot.id)).rowcount)


def tell_student(db: Session, slot: MockSlot, event: str) -> None:
    notify(db, slot.user_id, "mock_booking", data={"event": event, "starts_at": utc(slot.starts_at).isoformat()}, link=STUDENT_PAGE)


def tell_teacher(db: Session, slot: MockSlot, event: str) -> None:
    ids = [slot.teacher_id] if slot.teacher_id else list(db.scalars(select(User.id).where(User.is_admin.is_(True))))
    name = db.get(User, slot.user_id).name
    for uid in ids:
        notify(db, uid, "mock_booking", actor_id=slot.user_id, link=TEACHER_PAGE,
               data={"event": event, "name": name, "starts_at": utc(slot.starts_at).isoformat()})


def confirm(db: Session, slot: MockSlot) -> None:
    """Paid: the time is the learner's."""
    slot.status, slot.held_until = "booked", None
    tell_student(db, slot, "confirmed")
    tell_teacher(db, slot, "booked")


def settle(db: Session, p: Payment) -> None:
    """A payment for a time went through. If the time is no longer this learner's, the payment stays as a credit."""
    got = p.slot_id and db.execute(update(MockSlot).where(MockSlot.id == p.slot_id, or_(
        and_(MockSlot.status == "held", MockSlot.user_id == p.user_id), free_now()))
        .values(status="booked", user_id=p.user_id, held_until=None).execution_options(synchronize_session=False)).rowcount
    if got:
        slot = db.get(MockSlot, p.slot_id)
        db.refresh(slot)
        confirm(db, slot)
    else:
        p.slot_id = None
        notify(db, p.user_id, "mock_booking", data={"event": "credit"}, link=STUDENT_PAGE)


# ---- the evaluation file
def file_type(data: bytes) -> str | None:
    """By content, not by name: a PDF or a Word (.docx) file."""
    if data.startswith(b"%PDF-"):
        return PDF
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            return DOCX if "word/document.xml" in z.namelist() else None
    except zipfile.BadZipFile:
        return None


def docx_text(data: bytes) -> str:
    w = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        if z.getinfo("word/document.xml").file_size > 20 * 1024 * 1024:
            return ""
        root = ElementTree.fromstring(z.read("word/document.xml"))
    return "\n".join(filter(None, ("".join(t.text or "" for t in p.iter(w + "t")).strip() for p in root.iter(w + "p"))))


def without_name(text: str, name: str) -> str:
    for word in sorted({n for n in name.split() if len(n) > 1}, key=len, reverse=True):
        text = re.sub(rf"\b{re.escape(word)}\b", "the student", text, flags=re.IGNORECASE)
    return re.sub(r"\bthe student(\s+the student)+\b", "the student", text)
