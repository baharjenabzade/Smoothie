from app.services import level_test
from tests.conftest import register


def _all(right: int) -> dict:
    """Answers for the whole test, the first `right` of them correct."""
    out = {}
    for i, q in enumerate(level_test.bank()):
        out[q["id"]] = q["answer"] if i < right else next(o for o in q["options"] if o != q["answer"])
    return out


def test_level_test_open_to_visitors_and_saved_when_signed_in(client):
    qs = client.get("/api/level-test").json()["questions"]
    assert len(qs) == 20 and all("answer" not in q for q in qs)
    r = client.post("/api/level-test/grade", json={"answers": _all(10)}).json()
    assert r["correct"] == 10 and r["level"] == "B1" and not r["saved"]
    assert r["skills"]["grammar"]["total"] == 8
    assert client.post("/api/level-test/grade", json={"answers": _all(20)}).json()["level"] == "C1"
    assert client.post("/api/level-test/grade", json={"answers": {}}).json()["level"] == "A1"

    register(client)
    assert client.get("/api/auth/me").json()["level_cefr"] is None
    r = client.post("/api/level-test/grade", json={"answers": _all(14)}).json()
    assert r["level"] == "B2" and r["saved"]
    assert client.get("/api/auth/me").json()["level_cefr"] == "B2"


def test_onboarding_saves_answers_once(client):
    register(client)
    me = client.get("/api/auth/me").json()
    assert me["onboarded_at"] is None
    r = client.post("/api/account/onboarding", json={
        "target_band": 7.5, "exam_date": "2027-03-01", "exam_type": "academic",
        "weak_skill": "writing", "heard_from": "other", "heard_other": "  a podcast "})
    assert r.status_code == 200, r.text
    me = r.json()
    assert me["onboarded_at"] and me["target_band"] == 7.5 and me["exam_type"] == "academic" and me["weak_skill"] == "writing"
    assert client.post("/api/account/onboarding", json={"heard_from": "tiktok"}).status_code == 422
    assert client.post("/api/account/onboarding", json={"target_band": 7.3}).status_code == 422


def test_skip_marks_done_without_changes(client):
    register(client)
    me = client.post("/api/account/onboarding", json={"skip": True, "target_band": 5.0}).json()
    assert me["onboarded_at"] and me["target_band"] == 7.0


def test_admin_sees_where_people_heard_about_us(client):
    from app.db import get_db
    from app.main import app
    from app.models import User
    register(client, email="a@example.com")
    client.post("/api/account/onboarding", json={"heard_from": "instagram"})
    db = next(app.dependency_overrides.get(get_db, get_db)())
    try:
        db.query(User).filter_by(email="a@example.com").update({"is_admin": True})
        db.commit()
    finally:
        db.close()
    assert {"source": "instagram", "count": 1} in client.get("/api/studio/overview").json()["heard_from"]
