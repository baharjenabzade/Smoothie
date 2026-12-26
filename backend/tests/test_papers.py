import json

import pytest

from app.core.config import get_settings
from app.seed import papers

READING = {"minutes": 60, "parts": [{"title": "Part 1", "instructions": "Read.", "passage": {"title": "P", "paragraphs": ["Text."]},
                                     "groups": [{"type": "tfng", "instructions": "Do", "questions": [
                                         {"n": 1, "text": "S1", "answer": "TRUE", "explain": "Because."}]}]}]}
LISTENING = {"minutes": 30, "parts": [{"title": "Part 1", "instructions": "Listen.", "audio": "2-1-part1.mp3",
                                       "groups": [{"type": "tfng", "instructions": "Do", "questions": [
                                           {"n": 1, "text": "S1", "answer": "FALSE", "explain": "Because."}]}]}]}
WRITING = {"minutes": 60, "tasks": [{"task": 1, "prompt": "The chart shows cycling.", "image": "2-1-task1.png",
                                     "image_description": "line chart: Northport 18% to 35%"},
                                    {"task": 2, "prompt": "Discuss both views."}]}


@pytest.fixture()
def licensed(tmp_path, monkeypatch):
    """Two Cambridge tests on disk: 1-1 (the free one) and 2-1 (Premium); everything else is 'coming soon'."""
    for name in ("1-1", "2-1"):
        (tmp_path / f"{name}.json").write_text(json.dumps({"reading": READING, "listening": LISTENING, "writing": WRITING}), encoding="utf-8")
    (tmp_path / "2-1-part1.mp3").write_bytes(b"ID3fake")
    (tmp_path / "2-1-task1.png").write_bytes(b"\x89PNGfake")
    (tmp_path.parent / "2-1-secret.txt").write_text("outside")
    s = get_settings()
    monkeypatch.setattr(s, "cambridge_dir", str(tmp_path))
    monkeypatch.setattr(s, "open_beta", False)
    papers.load()
    yield tmp_path
    monkeypatch.undo()
    papers.load()


def test_catalogue_lock_and_licensed_files(authed, licensed, provider):
    d = authed.get("/api/simulator/papers").json()
    assert d["premium"] is False and len(d["items"]) == 1 + 21 * 4
    st = {p["id"]: p["status"] for p in d["items"]}
    assert st["smoothie-1"] == "open" and st["cambridge-1-1"] == "open" and st["cambridge-2-1"] == "locked"
    assert st["cambridge-21-4"] == "soon"

    # the free Cambridge test opens; its key stays on the server and the audio comes through the guarded route
    t = authed.get("/api/simulator/tests/cambridge-1-1-listening").json()
    assert "'answer'" not in str(t) and t["parts"][0]["audio_url"] == "/api/simulator/papers/cambridge-1-1/assets/2-1-part1.mp3"
    # (1-1 points at 2-1's file name: the guard only serves files named after the test itself)
    assert authed.get(t["parts"][0]["audio_url"]).status_code == 404

    # a Premium test: sections, files and writing marking are all refused
    assert authed.get("/api/simulator/tests/cambridge-2-1-reading").json()["detail"]["code"] == "premium_required"
    assert authed.post("/api/simulator/tests/cambridge-2-1-reading/submit", json={"answers": {}}).status_code == 403
    assert authed.get("/api/simulator/papers/cambridge-2-1/assets/2-1-part1.mp3").status_code == 403
    essay = "Cycling rose in Northport and Easton while Westfield stayed flat. " * 5
    assert authed.post("/api/writing/evaluate", json={"prompt_id": "cambridge-2-1-task1", "text": essay}).status_code == 403
    # no path tricks out of the content folder, and logged-out visitors get nothing
    assert authed.get("/api/simulator/papers/cambridge-2-1/assets/..%2F2-1-secret.txt").status_code == 404
    authed.post("/api/auth/logout")
    assert authed.get("/api/simulator/papers/cambridge-1-1/assets/2-1-part1.mp3").status_code == 401


def test_premium_opens_everything(authed, licensed, provider, monkeypatch):
    monkeypatch.setattr(get_settings(), "open_beta", True)
    assert authed.get("/api/simulator/papers/cambridge-2-1").json()["status"] == "open"
    r = authed.get("/api/simulator/papers/cambridge-2-1/assets/2-1-part1.mp3")
    assert r.status_code == 200 and r.content == b"ID3fake"
    w = authed.get("/api/simulator/tests/cambridge-2-1-writing").json()
    assert w["tasks"][0]["image_url"].endswith("/cambridge-2-1/assets/2-1-task1.png") and "image_description" not in str(w)
    essay = "Cycling rose in Northport and Easton while Westfield stayed flat. " * 5
    assert authed.post("/api/writing/evaluate", json={"prompt_id": "cambridge-2-1-task1", "text": essay}).status_code == 201
    assert "Northport 18% to 35%" in provider.calls[-1]["prompt"]


def test_book_key_notation_accepts_short_forms():
    from app.api.routes.simulator import grade
    t = {"parts": [{"groups": [{"type": "gap", "answers": {"1": ["(triangular) graph"], "2": ["Friday/Sunday"],
                                                          "3": ["(the) 13(th) (of) January"], "4": ["20 / twenty percent"]},
                                "explain": {"1": "a", "2": "b", "3": "c", "4": "d"}}]}]}
    right = {"1": "Graph", "2": "sunday", "3": "13th January", "4": "twenty percent"}
    assert grade(t, right)[0] == 4
    assert grade(t, {"1": "triangular graph", "2": "Friday", "3": "the 13 of January", "4": "20 percent"})[0] == 4
    assert grade(t, {"1": "triangular", "2": "Monday", "3": "January", "4": "percent"})[0] == 0
    t["parts"][0]["groups"][0]["answers"]["1"] = ["half way"]
    assert grade(t, {"1": "halfway"})[0] == grade(t, {"1": "half-way"})[0] == 1


def test_first_uploaded_test_is_free_when_the_chosen_one_is_missing(licensed):
    (licensed / "1-1.json").unlink()
    papers.load()
    assert [p["id"] for p in papers.PAPERS if p["free"]] == ["smoothie-1", "cambridge-2-1"]
