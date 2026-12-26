"""Speaking mock tests with a teacher: opening times, booking, paying, the link, the evaluation file and the AI's notes."""
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import update

from app.db import get_db
from app.main import app
from app.models import MockSlot, MockTest, User
from app.seed.demo import _docx
from app.services import mock as svc
from tests.conftest import register
from tests.test_payments import gw  # noqa: F401  (a pretend Zarinpal)
from tests.test_retry_metrics import ANSWER, first_question

BANDS = {"overall": 6.5, "fluency_coherence": 6, "lexical_resource": 7, "grammar": 6, "pronunciation": 6.5}


@pytest.fixture()
def db(client):
    s = next(app.dependency_overrides[get_db]())
    yield s
    s.close()


@pytest.fixture()
def as_(client, db):
    """as_("teacher") signs that person in; the teacher is an admin."""
    def go(who):
        client.post("/api/auth/logout")
        email = f"{who}@example.com"
        if client.post("/api/auth/login", json={"email": email, "password": "password123"}).status_code != 200:
            client.post("/api/auth/logout")
            register(client, email=email, name=f"{who.title()} Person")
            if who == "teacher":
                db.execute(update(User).where(User.email == email).values(is_admin=True))
                db.commit()
        return client
    return go


def _open(c, days=2, hours=0):
    at = datetime.now(timezone.utc) + timedelta(days=days, hours=hours)
    return c.post("/api/studio/mock-slots", json={"starts_at": at.isoformat()})


def _kinds(c):
    return [n["data"]["event"] for n in c.get("/api/notifications").json()["items"] if n["kind"] == "mock_booking"]


def _paid(t, slot):
    who = next(s["student"]["id"] for s in t.get("/api/studio/mock-slots").json() if s["id"] == slot)
    return t.post(f"/api/studio/mock-slots/{slot}/paid", json={"user_id": who}).json()


def _pay(c, slot, ok="OK"):
    authority = c.post(f"/api/mock-slots/{slot}/pay").json()["redirect_url"].rsplit("/", 1)[-1]
    return c.get(f"/api/billing/zarinpal/callback?Authority={authority}&Status={ok}", follow_redirects=False).headers["location"]


def test_from_open_time_to_evaluation_and_ai_notes(as_, provider):
    t = as_("teacher")
    slot = _open(t).json()["id"]
    assert _open(t, hours=0.25).json()["detail"]["code"] == "slot_overlap"
    assert _open(t, days=-1).status_code == 422
    assert t.get("/api/mock-slots").json()["price"] == 500000

    sara = as_("sara")
    assert _open(sara).status_code == 403
    assert sara.post(f"/api/mock-slots/{slot}/book").json()["status"] == "held"
    assert sara.post(f"/api/mock-slots/{slot}/pay").json()["detail"]["code"] == "payments_not_connected"

    amir = as_("amir")   # held: nobody else can see or take it
    assert amir.get("/api/mock-slots").json()["open"] == []
    assert amir.post(f"/api/mock-slots/{slot}/book").json()["detail"]["code"] == "slot_taken"

    t = as_("teacher")   # paid directly to the teacher
    assert _kinds(t) == ["asked"]
    assert t.put(f"/api/studio/mock-slots/{slot}/link", json={"link": "https://meet.example/x"}).status_code == 409
    assert t.post(f"/api/studio/mock-slots/{slot}/paid", json={"user_id": 999}).status_code == 409   # not who holds it
    assert _paid(t, slot)["status"] == "booked"
    for bad in ("http://meet.example/x", "javascript:alert(1)", "https://"):
        assert t.put(f"/api/studio/mock-slots/{slot}/link", json={"link": bad}).status_code == 422
    assert t.put(f"/api/studio/mock-slots/{slot}/link", json={"link": " https://meet.example/x "}).json()["link"] == "https://meet.example/x"
    assert t.post(f"/api/studio/mock-slots/{slot}/evaluation", data=BANDS, files={"file": ("a.pdf", b"MZ not a pdf")}).status_code == 415
    assert t.post(f"/api/studio/mock-slots/{slot}/evaluation", data=BANDS).status_code == 422   # the first time needs the file
    big = b"%PDF-" + b"0" * svc.MAX_FILE_BYTES
    assert t.post(f"/api/studio/mock-slots/{slot}/evaluation", data=BANDS, files={"file": ("a.pdf", big)}).status_code == 413
    word = _docx("Grammar: 6 & rising")
    r = t.post(f"/api/studio/mock-slots/{slot}/evaluation", data=BANDS, files={"file": ("../ارزیابی.docx", word)}).json()
    url = f"/api/studio/mock-slots/{slot}/evaluation"
    assert t.post(url, data={**BANDS, "grammar": 6.3}).status_code == 422 and t.post(url, data={**BANDS, "overall": 9.5}).status_code == 422
    assert t.post(url, data={**BANDS, "grammar": 5.5}).json()["file_name"] == "ارزیابی.docx"   # scores corrected, file kept
    assert r["status"] == "done" and r["file_name"] == "ارزیابی.docx" and r["learned"] is False

    # the draft reads the file's text and drops the learner's name; only what the teacher saves reaches the AI
    draft = t.post(f"/api/studio/mock-slots/{slot}/notes").json()["text"]
    assert "Grammar: 6 & rising" in provider.calls[-1]["prompt"]
    assert t.put(f"/api/studio/mock-slots/{slot}/notes", json={"text": draft}).json()["learned"] is True
    t.put(f"/api/studio/mock-slots/{slot}/notes", json={"text": draft + " Edited once."})
    docs = [d for d in t.get("/api/studio/docs").json() if d["kind"] == "teacher_evaluation"]
    assert len(docs) == 1 and "Sara" not in docs[0]["title"]

    amir = as_("amir")
    assert amir.get(f"/api/mock-slots/{slot}/evaluation").status_code == 404
    a = amir.post("/api/practice/answers", json={"question_id": first_question(amir)["id"], "text": ANSWER}).json()
    marking = next(c for c in reversed(provider.calls) if c["schema"] == "EvaluationOutput")
    assert "Edited once." in marking["prompt"]
    assert "Teacher evaluation" not in str(a["feedback"].get("references"))

    sara = as_("sara")
    assert _kinds(sara) == ["evaluation", "evaluation", "link", "confirmed"]
    assert sara.get("/api/mock-slots").json()["mine"][0]["bands"] == {**BANDS, "grammar": 5.5}
    f = sara.get(f"/api/mock-slots/{slot}/evaluation")
    assert f.content == word and f.headers["content-disposition"].startswith("attachment")


def test_a_pdf_goes_to_the_ai_as_a_file(as_, provider):
    t = as_("teacher")
    slot = _open(t).json()["id"]
    as_("sara").post(f"/api/mock-slots/{slot}/book")
    t = as_("teacher")
    _paid(t, slot)
    t.post(f"/api/studio/mock-slots/{slot}/evaluation", data=BANDS, files={"file": ("a.pdf", b"%PDF-1.7 x")})
    assert t.post(f"/api/studio/mock-slots/{slot}/notes").status_code == 200
    assert provider.calls[-1]["audio_parts"][0][1:] == (b"%PDF-1.7 x", "application/pdf")


def test_names_are_removed_from_notes():
    assert svc.without_name("Ali Rezaei has quality. ALI said so.", "Ali Rezaei") == "the student has quality. the student said so."


def test_online_payment_books_the_time(as_, gw):  # noqa: F811
    t = as_("teacher")
    a, b = _open(t).json()["id"], _open(t, days=3).json()["id"]
    sara = as_("sara")
    sara.post(f"/api/mock-slots/{a}/book")
    assert sara.post(f"/api/mock-slots/{b}/book").json()["detail"]["code"] == "hold_exists"
    assert _pay(sara, a, "NOK") == "/app/mock?payment=cancelled"
    assert sara.get("/api/mock-slots").json()["mine"][0]["status"] == "held"
    assert _pay(sara, a) == "/app/mock?payment=success"
    assert gw.requests[-1]["amount"] == 500000
    assert sara.get("/api/mock-slots").json()["mine"][0]["status"] == "booked"
    assert sara.get("/api/billing").json()["plan"] == "free" and sara.get("/api/billing/payments").json() == []
    assert sara.delete(f"/api/mock-slots/{a}/book").status_code == 404   # paid: only the teacher can cancel

    # the teacher cancels: the paid test is kept, and the next booking needs no payment
    as_("teacher").delete(f"/api/studio/mock-slots/{a}")
    sara = as_("sara")
    assert sara.get("/api/mock-slots").json()["credits"] == 1
    assert sara.post(f"/api/mock-slots/{b}/book").json()["status"] == "booked"
    assert sara.get("/api/mock-slots").json()["credits"] == 0


def test_money_is_never_lost_when_the_time_is_gone(as_, gw, db):  # noqa: F811
    slot = _open(as_("teacher")).json()["id"]
    sara = as_("sara")
    sara.post(f"/api/mock-slots/{slot}/book")
    late = sara.post(f"/api/mock-slots/{slot}/pay").json()["redirect_url"].rsplit("/", 1)[-1]
    db.execute(update(MockSlot).values(held_until=datetime.now(timezone.utc) - timedelta(minutes=1)))
    db.commit()
    amir = as_("amir")
    amir.post(f"/api/mock-slots/{slot}/book")
    assert _pay(amir, slot) == "/app/mock?payment=success"
    amir.get(f"/api/billing/zarinpal/callback?Authority={late}&Status=OK", follow_redirects=False)  # Sara's payment lands late
    assert amir.get("/api/mock-slots").json()["mine"][0]["status"] == "booked"
    sara = as_("sara")
    assert sara.get("/api/mock-slots").json()["credits"] == 1 and _kinds(sara) == ["credit"]


def test_a_hold_never_outlasts_the_start(as_):
    slot = _open(as_("teacher"), days=0, hours=3).json()
    assert as_("sara").post(f"/api/mock-slots/{slot['id']}/book").json()["held_until"] == slot["starts_at"]


def test_letting_a_time_go_opens_it_again(as_):
    slot = _open(as_("teacher")).json()["id"]
    sara = as_("sara")
    sara.post(f"/api/mock-slots/{slot}/book")
    assert sara.delete(f"/api/mock-slots/{slot}/book").status_code == 204
    assert [x["id"] for x in as_("amir").get("/api/mock-slots").json()["open"]] == [slot]


def test_old_ai_reports_stay_readable_by_their_owner(as_, db):
    sara = as_("sara")
    m = MockTest(user_id=sara.get("/api/auth/me").json()["id"], status="done", questions=[], overall_band=6.0,
                 bands={}, feedback={"examiner_summary": "s"}, finished_at=datetime.now(timezone.utc))
    db.add(m)
    db.commit()
    assert [x["id"] for x in sara.get("/api/mock-tests").json()] == [m.id]
    assert sara.get(f"/api/mock-tests/{m.id}").json()["feedback"]["examiner_summary"] == "s"
    assert as_("amir").get(f"/api/mock-tests/{m.id}").status_code == 404
