from datetime import datetime, timedelta, timezone

from app.services.exam_review import is_misspelling


def _set_exam(client, days):
    d = (datetime.now(timezone.utc).date() + timedelta(days=days)).isoformat()
    assert client.patch("/api/account", json={"exam_date": d}).status_code == 200


def _reminders(client):
    client.get("/api/notifications/unread")
    return [n for n in client.get("/api/notifications").json()["items"] if n["kind"] == "exam_reminder"]


def test_misspelling_is_a_near_miss_not_another_word():
    assert is_misspelling("acommodation", ["accommodation"]) and is_misspelling("librarys", ["library", "libraries"])
    assert not is_misspelling("impossible", ["possible"]) and not is_misspelling("museum", ["library"])
    assert not is_misspelling("1985", ["1986"]) and not is_misspelling("", ["library"])


def test_reminder_lists_own_mistakes_once_per_step(authed):
    from app.api.routes.simulator import key
    from app.seed.simulator import BY_SLUG
    from app.services.insights import _question_texts
    test = BY_SLUG["academic-listening-1"]
    n, word = next((n, k["shown"]) for n, k in key(test).items()
                   if _question_texts(test)[n][0] == "gap" and k["shown"].isalpha() and len(k["shown"]) >= 6)
    typo = word[:3] + word[2:]
    authed.post("/api/simulator/tests/academic-listening-1/submit", json={"answers": {n: typo}, "mode": "exam"})

    _set_exam(authed, 40)
    assert _reminders(authed) == [] and authed.get("/api/dashboard").json()["exam_review"] is None

    _set_exam(authed, 6)
    first = _reminders(authed)
    assert len(first) == 1 and first[0]["data"]["step"] == 7
    assert {"kind": "spelling", "skill": "listening", "words": [{"given": typo, "answer": word}]} in first[0]["data"]["items"]
    assert any(i["kind"] == "question_type" for i in first[0]["data"]["items"])
    assert len(_reminders(authed)) == 1  # asking again sends nothing new
    review = authed.get("/api/dashboard").json()["exam_review"]
    assert review["days_left"] == 6 and review["items"] == first[0]["data"]["items"]

    _set_exam(authed, 2)  # a new date replaces the reminder about the old one
    assert [r["data"]["step"] for r in _reminders(authed)] == [3]
    authed.patch("/api/account", json={"clear_exam_date": True})
    assert _reminders(authed) == []
