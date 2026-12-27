"""The learner's own sticky notes: private, only on real pages, gone with the work they are on."""
import pytest

from app.api.routes import sticky
from tests.conftest import register
from tests.test_api import ANSWER, first_question

PAGE = "/app/listen/the-new-cafe"


def _add(client, page=PAGE, text=" remember this ", **kw):
    return client.post("/api/notes", json={"page": page, "title": "The New Café", "text": text, **kw})


def test_add_edit_list_delete(authed):
    r = _add(authed, color="violet")
    assert r.status_code == 201
    n = r.json()
    assert (n["text"], n["color"], n["title"]) == ("remember this", "violet", "The New Café")
    _add(authed, page="/app/stories/3", text="other page")
    assert [x["id"] for x in authed.get("/api/notes", params={"page": PAGE}).json()] == [n["id"]]
    assert [x["text"] for x in authed.get("/api/notes").json()] == ["other page", "remember this"]  # newest first
    e = authed.put(f"/api/notes/{n['id']}", json={"text": "changed", "color": "coral"}).json()
    assert (e["text"], e["color"], e["page"]) == ("changed", "coral", PAGE)
    assert authed.delete(f"/api/notes/{n['id']}").status_code == 204
    assert authed.get("/api/notes", params={"page": PAGE}).json() == []


@pytest.mark.parametrize("page", ["https://evil.example", "//evil.example", "/app/account", "/app/stories/x", "/app/listen/../account",
                                  "/app/stories/3\n", ""])
def test_only_pages_that_take_notes(authed, page):
    assert _add(authed, page=page).status_code == 422


def test_bad_notes_are_refused_and_long_titles_cut(authed, monkeypatch):
    assert _add(authed, text="   ").status_code == 422
    assert _add(authed, text="x" * 2001).status_code == 422
    assert _add(authed, color="green").status_code == 422
    r = authed.post("/api/notes", json={"page": PAGE, "title": "t" * 500, "text": "x"})
    assert len(r.json()["title"]) == 200
    monkeypatch.setattr(sticky, "MAX_NOTES", 1)
    assert _add(authed).json()["detail"]["code"] == "notes_full"


def test_a_note_can_point_to_a_passage(authed):
    n = _add(authed, quote=" halting and occasionally comical ", nth=1).json()
    assert (n["quote"], n["nth"]) == ("halting and occasionally comical", 1)
    e = authed.put(f"/api/notes/{n['id']}", json={"text": "changed"}).json()
    assert (e["text"], e["quote"], e["nth"]) == ("changed", n["quote"], 1)  # editing keeps where it points
    assert _add(authed).json()["quote"] == ""
    assert _add(authed, quote="x" * 301).status_code == 422
    assert _add(authed, quote="x", nth=-1).status_code == 422


def test_notes_are_private(client):
    assert client.get("/api/notes").status_code == 401
    register(client, email="a@example.com")
    nid = _add(client).json()["id"]
    client.post("/api/auth/logout")
    register(client, email="b@example.com")
    assert client.get("/api/notes").json() == []
    assert client.put(f"/api/notes/{nid}", json={"text": "mine"}).status_code == 404
    assert client.delete(f"/api/notes/{nid}").status_code == 404


def test_deleting_the_work_deletes_its_notes(authed):
    q = first_question(authed)
    sid = authed.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER}).json()["session_id"]
    story = authed.post("/api/stories", json={"title": "Sea", "body": "I grew up near the sea. " * 5, "topic_ids": []}).json()["id"]
    _add(authed, page=f"/app/history/{sid}")
    _add(authed, page=f"/app/stories/{story}")
    keep = _add(authed).json()["id"]
    assert authed.delete(f"/api/sessions/{sid}").status_code == 204
    assert authed.delete(f"/api/stories/{story}").status_code == 204
    assert [n["id"] for n in authed.get("/api/notes").json()] == [keep]
