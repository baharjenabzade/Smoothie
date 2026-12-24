"""A teacher follows a student and comments; only the student reads the comments."""
from app.db import get_db
from app.main import app
from app.models import MockTest, SimAttempt, User, WritingAnswer, utcnow
from tests.conftest import register
from tests.test_studio import make_admin


def login(client, email):
    client.post("/api/auth/logout")
    assert client.post("/api/auth/login", json={"email": email, "password": "password123"}).status_code == 200


def test_teacher_sees_progress_and_student_gets_the_comment(client):
    s = register(client, email="s@example.com", name="Sara")
    q = client.get("/api/questions", params={"part": 1, "limit": 1}).json()["items"][0]
    a = client.post("/api/practice/answers", json={"question_id": q["id"], "text": "I go there yesterday with my family and it was very nice."}).json()
    db = next(app.dependency_overrides[get_db]())
    w = WritingAnswer(user_id=s["id"], prompt_id="gone", task=2, text="My essay.", overall_band=6.0)
    m = MockTest(user_id=s["id"], status="done", overall_band=6.5, finished_at=utcnow())
    t = SimAttempt(user_id=s["id"], test_slug="gone", skill="reading", score=20, band=5.5)
    db.add_all([w, m, t]); db.commit()
    base = f"/api/studio/members/{s['id']}"
    assert client.get(f"{base}/profile").status_code == 403
    assert client.post(f"{base}/notes", json={"text": "hi"}).status_code == 403

    client.post("/api/auth/logout")
    make_admin(client)
    p = client.get(f"{base}/profile").json()
    assert p["member"]["name"] == "Sara" and {k: len(v) for k, v in p["growth"].items()} == {
        "speaking": 1, "writing": 1, "reading": 1, "listening": 0, "mock": 1}
    assert {x["kind"] for x in p["work"]} == {"speaking", "writing", "mock", "test"}
    for x in p["work"]:
        assert client.get(f"{base}/work/{x['kind']}/{x['id']}").status_code == 200
    waiting = lambda: client.get("/api/studio/members", params={"q": "s@example.com"}).json()[0]["waiting"]
    assert waiting() == 4
    for body in ({"text": "Great week!"}, {"text": "Use the past tense.", "kind": "speaking", "item_id": a["id"]},
                 {"text": "Good essay.", "kind": "writing", "item_id": w.id}, {"text": "Speak up.", "kind": "mock", "item_id": m.id},
                 {"text": "Read faster.", "kind": "test", "item_id": t.id}):
        assert client.post(f"{base}/notes", json=body).status_code == 201, body
    assert client.post(f"{base}/notes", json={"text": "  "}).status_code == 422
    assert waiting() == 0
    note = client.get(f"{base}/work/speaking/{a['session_id']}").json()["notes"]
    assert [n["text"] for n in note] == ["Use the past tense."]
    # another student's work can't be reached or commented on through this student's address
    me = client.get("/api/auth/me").json()["id"]
    assert client.get(f"/api/studio/members/{me}/work/writing/{w.id}").status_code == 404
    assert client.post(f"/api/studio/members/{me}/notes", json={"text": "x", "kind": "speaking", "item_id": a["id"]}).status_code == 404

    login(client, "s@example.com")
    mine = client.get("/api/teacher-notes").json()
    assert len(mine) == 5 and mine[0]["teacher"] == "Ada Admin"
    links = {n["link"] for n in client.get("/api/notifications").json()["items"] if n["kind"] == "teacher_note"}
    assert f"/app/history/{a['session_id']}#answer-{a['id']}" in links and "/app/insights#teacher" in links
    client.delete(f"/api/sessions/{a['session_id']}")  # the comment goes with the work
    assert len(client.get("/api/teacher-notes").json()) == 4

    client.post("/api/auth/logout")
    register(client, email="other@example.com")
    assert client.get("/api/teacher-notes").json() == []
    login(client, "admin@example.com")
    assert client.delete(f"/api/studio/notes/{mine[0]['id']}").status_code == 204
    # the teacher's own account can go without taking the comments with it
    db.delete(db.get(User, me)); db.commit()
    login(client, "s@example.com")
    left = client.get("/api/teacher-notes").json()
    assert len(left) == 3 and left[0]["teacher"] == ""
