"""Full mock speaking test: question picking, one holistic grade, metrics, and the weekly free allowance."""
import json

from tests.conftest import register
from tests.test_features import wav


def _submit(client, test, **extra):
    n = len(test["questions"])
    files = {f"audio_{i}": (f"a{i}.wav", wav(), "audio/wav") for i in range(n)}
    stats = json.dumps([{"duration_seconds": 30, "pauses": 2, "long_pauses": 0}] * n)
    return client.post(f"/api/mock-tests/{test['id']}/submit", data={"stats": stats, **extra}, files=files)


def test_mock_test_flow_and_report(authed, provider):
    lst = authed.get("/api/mock-tests").json()
    assert lst["items"] == [] and lst["allowance"]["remaining"] == 1
    t = authed.post("/api/mock-tests")
    assert t.status_code == 201
    t = t.json()
    parts = [q["part"] for q in t["questions"]]
    assert parts == [1, 1, 1, 1, 2, 3, 3, 3]
    assert t["questions"][4]["cue_points"]  # the cue card comes with its points

    r = _submit(authed, t)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["status"] == "done" and d["overall_band"] == 6.0   # whole criteria (6+6+6+7)/4 = 6.25, rounded down
    assert d["feedback"]["part_comments"] == {"1": "p1", "2": "p2", "3": "p3"}
    assert len(d["feedback"]["transcripts"]) == 8
    assert d["metrics"]["total"]["fillers"] == 16          # "um" + "you know" in each of 8 answers
    assert d["metrics"]["total"]["duration_seconds"] == 240
    call = provider.calls[-1]
    assert call["schema"] == "MockTestOutput" and len(call["audio_parts"]) == 8
    assert call["audio_parts"][4][0].startswith("Answer 5 — Part 2")

    # graded once only, and listed
    assert _submit(authed, t).status_code == 409
    lst = authed.get("/api/mock-tests").json()
    assert [x["id"] for x in lst["items"]] == [t["id"]] and lst["allowance"]["remaining"] == 0

    # free plan: one finished test per 7 days
    again = authed.post("/api/mock-tests")
    assert again.status_code == 402 and again.json()["detail"]["kind"] == "mock_test"


def test_mock_submit_validates_audio_and_owner(client):
    register(client, email="a@example.com")
    t = client.post("/api/mock-tests").json()
    r = client.post(f"/api/mock-tests/{t['id']}/submit", data={"stats": "[]"},
                    files={"audio_0": ("a.wav", wav(), "audio/wav")})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "missing_answer"
    client.post("/api/auth/logout")
    register(client, email="b@example.com")
    assert client.get(f"/api/mock-tests/{t['id']}").status_code == 404


def test_starting_again_replaces_unfinished_test(authed):
    from app.db import get_db
    from app.main import app
    from app.models import MockTest
    authed.post("/api/mock-tests")
    b = authed.post("/api/mock-tests").json()
    db = next(app.dependency_overrides[get_db]())
    try:
        rows = db.query(MockTest).all()
        assert [r.id for r in rows] == [b["id"]] and rows[0].status == "in_progress"
    finally:
        db.close()  # an open transaction would block the next test's table reset on Postgres
