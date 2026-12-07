from app.core.config import get_settings


def _answer(authed):
    q = authed.get("/api/questions", params={"part": 2}).json()["items"][0]
    return authed.post("/api/practice/answers", json={"question_id": q["id"], "text": "I went to the old bazaar with my grandmother every Friday."}).json()


def test_model_answer_at_chosen_band_is_checked_and_clears_highlights(authed, provider):
    a = _answer(authed)
    authed.put(f"/api/answers/{a['id']}/highlights", json={"highlights": [{"start": 0, "end": 5, "kind": "vocab"}]})
    provider.checked = [7.0]
    r = authed.post(f"/api/answers/{a['id']}/model-answer", json={"band": 7.0})
    assert r.status_code == 200, r.text
    f = r.json()["feedback"]
    assert f["model_band"] == 7.0 and f["model_check"]["overall"] == 7.0 and f["model_criteria"]
    assert r.json()["highlights"] == []
    prompt = next(c["prompt"] for c in provider.calls if c["schema"] == "ModelAnswerOutput")
    assert "Aim every criterion at band 7.0" in prompt and "grandmother" in prompt


def test_off_band_draft_is_rewritten_once(authed, provider):
    a = _answer(authed)
    provider.checked = [8.5, 6.0]  # first draft too high, second on target
    f = authed.post(f"/api/answers/{a['id']}/model-answer", json={"band": 6.0}).json()["feedback"]
    writes = [c for c in provider.calls if c["schema"] == "ModelAnswerOutput"]
    assert len(writes) == 2 and "scored 8.5" in writes[1]["prompt"] and "Aim lower" in writes[1]["prompt"]
    assert f["model_check"]["overall"] == 6.0


def test_model_answer_validation(authed):
    a = _answer(authed)
    assert authed.post(f"/api/answers/{a['id']}/model-answer", json={"band": 7.25}).status_code == 422
    assert authed.post(f"/api/answers/{a['id']}/model-answer", json={"band": 4.5}).status_code == 422
    assert authed.post("/api/answers/99999/model-answer", json={"band": 7}).status_code == 404


def test_memorable_band_and_added_marks(authed, provider):
    q = authed.get("/api/questions", params={"part": 2}).json()["items"][0]
    s = authed.post("/api/stories", json={"title": "Printer", "body": "During my internship I helped a shy colleague print her papers.", "topic_ids": []}).json()
    out = authed.post("/api/stories/memorable", json={"question_id": q["id"], "story_id": s["id"], "band": 6.5}).json()
    assert out["band"] == 6.5 and "[[like a statue]]" in out["answer"] and out["check"]["overall"] == 7.0
    invented = authed.post("/api/stories/memorable", json={"question_id": q["id"]}).json()
    assert "[[" not in invented["answer"] and invented["invented"]


def test_open_beta_unlocks_everything(authed, monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "free_sample_answers_per_day", 0)
    a = _answer(authed)
    assert authed.post(f"/api/answers/{a['id']}/model-answer", json={"band": 7}).status_code == 402
    monkeypatch.setattr(s, "open_beta", True)
    assert authed.post(f"/api/answers/{a['id']}/model-answer", json={"band": 7}).status_code == 200
    assert authed.get("/api/auth/me").json()["open_beta"] is True
    assert authed.get("/api/billing").json()["plan"] == "premium"


def test_admin_emails_promote_only_a_proven_inbox(client, monkeypatch):
    from tests.conftest import register
    monkeypatch.setattr(get_settings(), "admin_emails", "Boss@Example.com, x@example.com")
    # registering with a password proves nothing about the inbox, so no admin yet
    assert register(client, email="boss@example.com")["is_admin"] is False
    from app.api.routes import auth
    monkeypatch.setattr(get_settings(), "google_client_id", "cid")
    monkeypatch.setattr(auth, "_verify_google", lambda c: {"sub": "g-boss", "email": "boss@example.com",
                                                           "email_verified": True, "name": "Boss"})
    client.cookies.clear()
    assert client.post("/api/auth/google", json={"credential": "x" * 20}).json()["is_admin"] is True
