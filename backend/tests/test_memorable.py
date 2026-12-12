from app.seed.seed import SAMPLES_SOURCE
from tests.conftest import register


def _cue(authed):
    return next(q for q in authed.get("/api/questions", params={"part": 2}).json()["items"])


def test_memorable_uses_samples_story_and_real_cue_cards(authed, provider):
    cue = _cue(authed)
    s = authed.post("/api/stories", json={"title": "Office printer", "body": "During my internship a shy colleague "
                                          "could not print her papers, so I helped her.", "topic_ids": []}).json()
    r = authed.post("/api/stories/memorable", json={"question_id": cue["id"], "story_id": s["id"], "level": "wild"})
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["key_phrases"][0]["phrase"] == "kept my composure"
    assert len(out["also_fits"]) == 2 and "Describe an invented cue card" not in out["also_fits"]  # bank cues only
    assert cue["text"] not in out["also_fits"]
    prompt = next(c["prompt"] for c in provider.calls if c["schema"] == "MemorableSampleOutput")
    assert "shy colleague" in prompt and "Exaggeration: wild" in prompt
    assert SAMPLES_SOURCE in prompt  # the course's sample answers were retrieved as references
    assert out["references"] and out["invented"] is False


def test_memorable_rejects_others_answers_and_part1(client, authed):
    cue = _cue(authed)
    p1 = authed.get("/api/questions", params={"part": 1}).json()["items"][0]
    assert authed.post("/api/stories/memorable", json={"question_id": p1["id"]}).status_code == 404
    assert authed.post("/api/stories/memorable", json={"question_id": cue["id"], "level": "extreme"}).status_code == 422
    story = authed.post("/api/stories", json={"title": "Mine", "body": "A long enough private story about my weekend trip to the mountains.", "topic_ids": []}).json()
    client.cookies.clear()
    register(client, email="other@example.com")
    assert client.post("/api/stories/memorable", json={"question_id": cue["id"], "story_id": story["id"]}).status_code == 404


def test_bold_phrases():
    from app.api.routes.stories import bold_phrases
    out = bold_phrases("I **kept calm** in the Bustling stalls, then the bustling stalls again.", ["kept calm", "bustling stalls", "missing"])
    assert out == "I **kept calm** in the **Bustling stalls**, then the bustling stalls again."


def test_story_polish_highlights_real_phrases_and_keeps_story_private(authed, client):
    s = authed.post("/api/stories", json={"title": "Seaside", "body": "I grew up near the sea and I was very happy there.", "topic_ids": []}).json()
    r = authed.post(f"/api/stories/{s['id']}/polish", json={"level": "wild"})
    assert r.status_code == 200, r.text
    out = r.json()
    # only phrases that really are in the story are highlighted, at their real position
    assert [(h["start"], h["end"], h["kind"]) for h in out["highlights"]] == [(2, 9, "collocation")]
    assert [x["original"] for x in out["suggestions"]] == ["was very happy"]
    assert out["improved"] and out["level"] == "wild"
    assert authed.get(f"/api/stories/{s['id']}").json()["body"] == s["body"]   # nothing changed until the learner saves
    # another learner can't read or check it
    client.cookies.clear()
    from tests.conftest import register
    register(client, email="other@example.com")
    assert client.post(f"/api/stories/{s['id']}/polish", json={}).status_code == 404
    assert client.get(f"/api/stories/{s['id']}").status_code == 404
