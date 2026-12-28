"""Learner highlights on the model answer: saved per answer, cleaned server-side, private, listed for review."""
from tests.conftest import register
from tests.test_api import ANSWER, first_question


def _answer(client):
    q = first_question(client)
    return client.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER}).json()


def test_highlights_are_clipped_sorted_and_overlaps_resolved(authed):
    a = _answer(authed)
    n = len(a["feedback"]["model_answer"])          # fake provider: "Model answer." (13 chars)
    assert a["highlights"] == []
    saved = authed.put(f"/api/answers/{a['id']}/highlights", json={"highlights": [
        {"start": 6, "end": 99, "kind": "collocation"},  # clipped to the text length
        {"start": 0, "end": 5, "kind": "grammar"},
        {"start": 3, "end": 8, "kind": "linking"},       # later range wins the overlap
    ]}).json()
    assert saved == [
        {"start": 0, "end": 3, "kind": "grammar"},
        {"start": 3, "end": 8, "kind": "linking"},
        {"start": 8, "end": n, "kind": "collocation"},
    ]
    assert authed.get(f"/api/answers/{a['id']}").json()["highlights"] == saved
    bad = authed.put(f"/api/answers/{a['id']}/highlights", json={"highlights": [{"start": 0, "end": 2, "kind": "pink"}]})
    assert bad.status_code == 422


def test_highlight_review_list_is_private(client):
    register(client, email="a@example.com")
    a = _answer(client)
    assert client.get("/api/practice/highlights").json() == []
    client.put(f"/api/answers/{a['id']}/highlights", json={"highlights": [{"start": 0, "end": 5, "kind": "idiom"}]})
    items = client.get("/api/practice/highlights").json()
    assert len(items) == 1 and items[0]["answer_id"] == a["id"] and items[0]["model_answer"] == "Model answer."

    client.post("/api/auth/logout")
    register(client, email="b@example.com")
    assert client.get("/api/practice/highlights").json() == []
    assert client.put(f"/api/answers/{a['id']}/highlights", json={"highlights": []}).status_code == 404


def test_model_answers_to_shadow_are_private(client):
    register(client, email="a@example.com")
    a = _answer(client)
    items = client.get("/api/practice/model-answers").json()
    assert [(i["answer_id"], i["model_answer"]) for i in items] == [(a["id"], "Model answer.")]

    client.post("/api/auth/logout")
    register(client, email="b@example.com")
    assert client.get("/api/practice/model-answers").json() == []
