"""Answering the same question again (compared with the first attempt) and measured speaking numbers."""
from app.services.metrics import count_fillers, measured_note, speaking_metrics
from tests.conftest import register
from tests.test_api import ANSWER, first_question
from tests.test_features import wav

FIXED = "I grew up in a small town near the sea and I went there yesterday with my family."


def test_retry_compares_with_the_first_attempt(authed, provider):
    q = first_question(authed)
    first = authed.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER}).json()
    assert first["retry_of_id"] is None and "compare" not in first["feedback"]

    provider.bands = (7.0, 6.5, 6.5)
    second = authed.post("/api/practice/answers", json={"question_id": q["id"], "text": FIXED, "retry_of": first["id"]})
    assert second.status_code == 201
    s = second.json()
    assert s["retry_of_id"] == first["id"] and s["session_id"] == first["session_id"]
    cmp = s["feedback"]["compare"]
    assert cmp["previous_id"] == first["id"]
    assert cmp["before"]["grammar"] == 5.0 and cmp["after"]["grammar"] == 6.0
    assert cmp["corrections"] == [{"original": "I go there yesterday", "corrected": "I went there yesterday", "status": "fixed"}]
    assert cmp["fixed"] == 1 and cmp["repeated"] == 0

    # same mistake again is reported as repeated
    third = authed.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER, "retry_of": first["id"]}).json()
    assert third["feedback"]["compare"]["corrections"][0]["status"] == "repeated"


def test_retry_must_be_same_question_and_own_answer(client):
    register(client, email="a@example.com")
    qs = client.get("/api/questions", params={"part": 1, "limit": 2}).json()["items"]
    first = client.post("/api/practice/answers", json={"question_id": qs[0]["id"], "text": ANSWER}).json()
    r = client.post("/api/practice/answers", json={"question_id": qs[1]["id"], "text": ANSWER, "retry_of": first["id"]})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "retry_mismatch"
    client.post("/api/auth/logout")
    register(client, email="b@example.com")
    r = client.post("/api/practice/answers", json={"question_id": qs[0]["id"], "text": ANSWER, "retry_of": first["id"]})
    assert r.status_code == 404


def test_voice_answer_stores_speaking_metrics(authed, provider):
    q = first_question(authed)
    r = authed.post("/api/practice/voice-answers",
                    data={"question_id": q["id"], "duration_seconds": "12", "pauses": "3", "long_pauses": "1"},
                    files={"audio": ("a.wav", wav(), "audio/wav")})
    assert r.status_code == 201
    m = r.json()["metrics"]  # fake transcript: "Um I grew up near the sea" -> 6 words, 1 filler
    assert m == {"words": 6, "fillers": 1, "duration_seconds": 12.0, "wpm": 30, "pauses": 3, "long_pauses": 1}
    assert "12 seconds long; 3 silences" in provider.calls[-1]["prompt"]  # the examiner gets the measured facts


def test_filler_counting():
    assert count_fillers("Um, I like it, like, a lot. Uh, you know, it's sort of big.") == 5
    assert count_fillers("I like my hometown.") == 0
    assert speaking_metrics("", 10, 0, 0) is None
    assert "wpm" not in speaking_metrics("one two three", 1, None, None)  # nonsense duration ignored


def test_measured_note_leaves_out_nonsense():
    assert measured_note(None, 3, 1) == "" and measured_note(9999, 3, 1) == ""
    assert "silences" not in measured_note(20, 1, 5)  # more long pauses than pauses


def test_drill_uses_own_mistakes(authed):
    q = first_question(authed)
    authed.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER})
    authed.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER})
    d = authed.get("/api/insights/drill", params={"category": "verb_tense"}).json()
    assert [i["original"] for i in d["items"]] == ["I go there yesterday"]  # same sentence twice -> once
    assert d["items"][0]["correction"] == "I went there yesterday"
    assert authed.get("/api/insights/drill", params={"category": "articles"}).json()["items"] == []


def test_today_plan_fills_in(authed):
    plan = authed.get("/api/dashboard").json()["today"]
    kinds = [i["kind"] for i in plan["items"]]
    assert kinds == ["practice"] and plan["items"][0] == {"kind": "practice", "part": 1, "minutes": 4, "done": False}

    q = first_question(authed)
    authed.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER})
    plan = authed.get("/api/dashboard").json()["today"]
    by = {i["kind"]: i for i in plan["items"]}
    assert by["practice"]["done"] is True and by["practice"]["part"] == 2   # Part 2 has no answers yet
    assert by["drill"] == {"kind": "drill", "category": "verb_tense", "minutes": 3, "done": False}
    assert by["shadow"]["done"] is False and by["shadow"]["answer_id"] > 0
    assert authed.post("/api/insights/shadow/done").status_code == 204
    assert authed.post("/api/insights/drill/done").status_code == 204
    by = {i["kind"]: i for i in authed.get("/api/dashboard").json()["today"]["items"]}
    assert by["drill"]["done"] is True and by["shadow"]["done"] is True

    from datetime import datetime, timezone
    authed.patch("/api/account", json={"exam_date": datetime.now(timezone.utc).date().isoformat()})  # the plan counts days in UTC
    plan = authed.get("/api/dashboard").json()["today"]
    assert plan["phase"] == "exam_day"


def test_feedback_becomes_flashcards_once(authed):
    q = first_question(authed)
    a = authed.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER}).json()
    assert a["feedback"]["auto_cards"] == 2
    items = {v["term"]: v for v in authed.get("/api/vocabulary").json()["items"]}
    assert items["I went there yesterday"]["source"] == "correction"
    assert items["I went there yesterday"]["common_mistakes"] == "I go there yesterday"
    assert items["really welcoming"]["source"] == "upgrade"
    decks = authed.get("/api/vocabulary/decks").json()
    assert [d["name"] for d in decks] == ["From my answers"] and len(decks[0]["item_ids"]) == 2
    # the same feedback again adds nothing new
    b = authed.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER}).json()
    assert b["feedback"]["auto_cards"] == 0
    assert len(authed.get("/api/vocabulary/decks").json()[0]["item_ids"]) == 2


def test_host_postgres_urls_get_the_psycopg_driver():
    from app.core.config import Settings
    assert Settings(database_url="postgres://u:p@h:5432/db").database_url == "postgresql+psycopg://u:p@h:5432/db"
    assert Settings(database_url="postgresql://u:p@h/db").database_url == "postgresql+psycopg://u:p@h/db"
    assert Settings(database_url="sqlite:///x.db").database_url == "sqlite:///x.db"


def test_drill_uses_the_whole_sentence_for_one_word_issues(authed, provider):
    from app.ai.schemas import GrammarIssueOut
    q = first_question(authed)
    real = provider.generate

    async def one_word(**kw):
        out = await real(**kw)
        if hasattr(out, "grammar_issues"):
            out.grammar_issues = [GrammarIssueOut(category="verb_tense", original="go", correction="went", explanation="Past.")]
        return out
    provider.generate = one_word
    authed.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER})
    items = authed.get("/api/insights/drill", params={"category": "verb_tense"}).json()["items"]
    assert items[0]["original"] == "I go there yesterday" and items[0]["correction"] == "I went there yesterday"
