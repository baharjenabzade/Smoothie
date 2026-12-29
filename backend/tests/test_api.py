from fastapi.testclient import TestClient

from app.ai.provider import AIError
from app.main import app
from app.services.bands import clean_band, round_half
from app.services.insights import streak_days
from tests.conftest import register

ANSWER = "I grew up in a small town near the sea and I go there yesterday with my family."


def first_question(client, part=1):
    return client.get("/api/questions", params={"part": part, "limit": 1}).json()["items"][0]


# ---- auth ---------------------------------------------------------------------

def test_register_login_logout(client):
    user = register(client)
    assert user["email"] == "learner@example.com" and "password" not in user and "hash" not in str(user)
    assert client.get("/api/auth/me").status_code == 200
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401
    r = client.post("/api/auth/login", json={"email": "LEARNER@example.com", "password": "password123"})
    assert r.status_code == 200


def test_invalid_credentials_and_duplicate_email(client):
    register(client)
    r = client.post("/api/auth/login", json={"email": "learner@example.com", "password": "wrong-pass"})
    assert r.status_code == 401 and r.json()["detail"]["code"] == "invalid_credentials"
    r = client.post("/api/auth/register", json={"name": "X", "email": "learner@example.com", "password": "password123"})
    assert r.status_code == 409 and r.json()["detail"]["fields"]["email"] == "email_taken"


def test_validation_errors_are_per_field(client):
    r = client.post("/api/auth/register", json={"name": "", "email": "nope", "password": "short"})
    assert r.status_code == 422
    assert set(r.json()["detail"]["fields"]) == {"name", "email", "password"}


def test_requires_auth(client):
    assert client.get("/api/questions").status_code == 401
    assert client.get("/api/dashboard").status_code == 401


def test_auth_rate_limit(client):
    codes = [client.post("/api/auth/login", json={"email": "a@b.co", "password": "x"}).status_code for _ in range(12)]
    assert 429 in codes


# ---- content --------------------------------------------------------------------

def test_topics_and_questions(authed):
    clusters = authed.get("/api/topics").json()
    assert len(clusters) == 10
    topic = clusters[0]["topics"][0]
    assert {"p1", "p2", "p3"} <= set(topic["counts"]) and topic["name_fa"]
    page = authed.get("/api/questions", params={"part": 2}).json()
    assert page["total"] >= 10 and all(q["cue_points"] for q in page["items"])
    q = authed.get("/api/questions", params={"q": "hometown"}).json()
    assert q["total"] >= 1
    rnd = authed.get("/api/questions/random", params={"part": 3}).json()
    assert rnd["part"] == 3
    detail = authed.get(f"/api/questions/{page['items'][0]['id']}").json()
    assert detail["related"] and detail["related"][0]["part"] == 3  # Part 2 -> Part 3 first


# ---- practice + evaluation ---------------------------------------------------------

def test_submit_answer_persists_evaluation(authed, provider):
    q = first_question(authed)
    r = authed.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER, "feedback_language": "fa"})
    assert r.status_code == 201, r.text
    a = r.json()
    assert a["overall_band"] == 5.5  # criteria are whole bands (6.5->6, 6, 5.5->5); mean 5.67 rounds down
    assert a["feedback"]["criteria"]["pronunciation"] == {"assessed": False}
    assert a["prompt_version"] and a["model"] == "fake-1"
    assert "Persian" in provider.calls[-1]["prompt"]
    # specific vocabulary feedback: CEFR profile of the learner's own words
    assert a["feedback"]["lexical_profile"]["level"] == "B1" and a["feedback"]["lexical_profile"]["next_level"] == "C1"
    assert "45 seconds" in provider.calls[-1]["system"] and "Never tell the learner to speak longer" in provider.calls[-1]["system"]
    # same part reuses the session
    q2 = authed.get("/api/questions", params={"part": 1, "limit": 2}).json()["items"][1]
    r2 = authed.post("/api/practice/answers", json={"question_id": q2["id"], "text": ANSWER, "session_id": a["session_id"]})
    assert r2.json()["session_id"] == a["session_id"]
    detail = authed.get(f"/api/sessions/{a['session_id']}").json()
    assert detail["answer_count"] == 2 and len(detail["answers"]) == 2


def test_answer_too_short(authed):
    q = first_question(authed)
    r = authed.post("/api/practice/answers", json={"question_id": q["id"], "text": "too short"})
    assert r.status_code == 422 and "text" in r.json()["detail"]["fields"]


def test_provider_failure_saves_nothing(authed, provider):
    provider.fail = AIError("ai_timeout", "slow")
    q = first_question(authed)
    r = authed.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER})
    assert r.status_code == 504 and r.json()["detail"]["code"] == "ai_timeout"
    assert authed.get("/api/sessions").json()["total"] == 0


def test_invalid_model_band_rejected(authed, provider):
    provider.bands = (12, 6, 6)
    q = first_question(authed)
    r = authed.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER})
    assert r.status_code == 502 and r.json()["detail"]["code"] == "ai_malformed"


def test_not_configured_provider(client):
    from app.ai.provider import NotConfiguredProvider, get_provider
    app.dependency_overrides[get_provider] = lambda: NotConfiguredProvider()
    register(client)
    q = first_question(client)
    r = client.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER})
    assert r.status_code == 503 and r.json()["detail"]["code"] == "ai_not_configured"


def test_ownership_isolation(client):
    register(client, email="a@example.com")
    q = first_question(client)
    a = client.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER}).json()
    story = client.post("/api/stories", json={"title": "Café", "body": "A long enough story about a café I love."}).json()
    client.post("/api/auth/logout")
    register(client, email="b@example.com")
    assert client.get(f"/api/sessions/{a['session_id']}").status_code == 404
    assert client.get(f"/api/answers/{a['id']}").status_code == 404
    assert client.delete(f"/api/sessions/{a['session_id']}").status_code == 404
    assert client.get(f"/api/stories/{story['id']}").status_code == 404
    assert client.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER,
                                                      "session_id": a["session_id"]}).status_code == 404


def test_delete_session(authed):
    q = first_question(authed)
    a = authed.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER}).json()
    assert authed.delete(f"/api/sessions/{a['session_id']}").status_code == 204
    assert authed.get("/api/sessions").json()["total"] == 0


# ---- dashboard / insights ---------------------------------------------------------

def test_dashboard_empty_state_has_no_fake_score(authed):
    d = authed.get("/api/dashboard").json()
    assert d["estimate"]["current"] is None and d["series"] == []
    assert d["recommendations"] == [{"kind": "first_answer"}]


def test_dashboard_and_insights_after_practice(authed):
    q = first_question(authed)
    for _ in range(2):
        authed.post("/api/practice/answers", json={"question_id": q["id"], "text": ANSWER})
    d = authed.get("/api/dashboard").json()
    assert d["estimate"]["current"] == 5.5 and d["stats"]["answers"] == 2 and d["stats"]["streak_days"] == 1
    assert len(d["series"]) == 2
    kinds = [r["kind"] for r in d["recommendations"]]
    assert kinds[0] == "grammar" and "part_untried" in kinds
    ins = authed.get("/api/insights").json()
    assert ins["patterns"][0]["category"] == "verb_tense" and ins["patterns"][0]["count"] == 2


# ---- groups --------------------------------------------------------------------------

def test_group_crud_and_practice_filter(authed):
    topics = [t for c in authed.get("/api/topics").json() for t in c["topics"]]
    ids = [t["id"] for t in topics if t["slug"] in ("social_media", "communication")]
    r = authed.post("/api/groups", json={"name": "Tech & talk", "topic_ids": ids})
    assert r.status_code == 201
    g = r.json()
    assert g["counts"]["p1"] > 0
    qs = authed.get("/api/questions", params={"group": g["id"]}).json()
    assert qs["total"] == g["counts"]["p1"] + g["counts"]["p2"] + g["counts"]["p3"]
    r = authed.put(f"/api/groups/{g['id']}", json={"name": "Renamed", "topic_ids": ids[:1]})
    assert r.json()["name"] == "Renamed"
    assert authed.post("/api/groups", json={"name": "Empty"}).status_code == 422
    assert authed.delete(f"/api/groups/{g['id']}").status_code == 204
    assert authed.get("/api/groups").json() == []


# ---- stories -------------------------------------------------------------------------

def test_story_crud_matches_and_adaptation(authed, provider):
    topics = [t for c in authed.get("/api/topics").json() for t in c["topics"]]
    cafes = next(t for t in topics if t["slug"] == "cafes")
    s = authed.post("/api/stories", json={"title": "My café", "body": "Every Friday I study at a small café near my house.",
                                          "topic_ids": [cafes["id"]]}).json()
    assert s["matching_count"] >= 1
    detail = authed.get(f"/api/stories/{s['id']}").json()
    cue = detail["matches"][0]["question"]
    r = authed.post(f"/api/stories/{s['id']}/adapt", json={"question_id": cue["id"]})
    assert r.status_code == 200 and r.json()["missing_information_questions"]
    assert authed.get(f"/api/stories/{s['id']}").json()["body"].startswith("Every Friday")  # unchanged
    r = authed.put(f"/api/stories/{s['id']}", json={"title": "Edited", "body": s["body"], "topic_ids": []})
    assert r.json()["matching_count"] == 0
    assert authed.delete(f"/api/stories/{s['id']}").status_code == 204


# ---- vocabulary ----------------------------------------------------------------------

def test_vocabulary_crud_filters_and_generation(authed):
    r = authed.post("/api/vocabulary", json={"term": "Make the most of", "type": "expression", "topic": "Travel"})
    assert r.status_code == 201
    assert authed.post("/api/vocabulary", json={"term": "make the  most of"}).status_code == 409
    assert authed.get("/api/vocabulary", params={"q": "most"}).json()["total"] == 1
    assert authed.get("/api/vocabulary", params={"type": "idiom"}).json()["total"] == 0
    gen = authed.post("/api/vocabulary/generate", json={"topic": "Technology", "count": 10, "save": True}).json()
    assert len(gen["items"]) == 6  # duplicate "Term 0" collapsed
    page = authed.get("/api/vocabulary", params={"source": "topic"}).json()
    assert page["total"] == 6 and "Technology" in page["topics"]
    assert authed.delete(f"/api/vocabulary/{r.json()['id']}").status_code == 204


def test_vocabulary_keeps_grammar_fixes_apart_from_words(authed):
    from app.db import get_db
    from sqlalchemy import select
    from app.models import User, VocabularyItem
    db = next(app.dependency_overrides[get_db]())  # corrections are only saved from feedback, so add them directly
    uid = db.scalar(select(User.id).where(User.email == "learner@example.com"))
    db.add_all([VocabularyItem(user_id=uid, term="it's much easier for me", term_key="it's much easier for me", type="expression", source="correction"),
                VocabularyItem(user_id=uid, term="chat constantly", term_key="chat constantly", type="collocation", source="upgrade")])
    db.commit()
    grammar = authed.get("/api/vocabulary", params={"group": "grammar"}).json()
    words = authed.get("/api/vocabulary", params={"group": "words"}).json()
    assert [v["term"] for v in grammar["items"]] == ["it's much easier for me"]
    assert [v["term"] for v in words["items"]] == ["chat constantly"]
    assert authed.get("/api/vocabulary").json()["total"] == 2


# ---- account ------------------------------------------------------------------------

def test_account_update_password_and_delete(authed):
    r = authed.patch("/api/account", json={"target_band": 7.5, "exam_date": "2027-03-01"})
    assert r.json()["target_band"] == 7.5 and r.json()["exam_date"] == "2027-03-01"
    assert authed.patch("/api/account", json={"target_band": 7.3}).status_code == 422
    assert authed.post("/api/account/password", json={"current_password": "nope", "new_password": "newpassword1"}).status_code == 400
    assert authed.post("/api/account/password", json={"current_password": "password123", "new_password": "newpassword1"}).status_code == 204
    assert authed.post("/api/account/delete", json={"password": "newpassword1"}).status_code == 204
    assert authed.get("/api/auth/me").status_code == 401


# ---- pure helpers -------------------------------------------------------------------

def test_band_helpers():
    assert round_half(6.25) == 6.5 and round_half(6.2) == 6.0 and round_half(5.75) == 6.0
    assert clean_band(9.5) is None and clean_band(-1) is None and clean_band(6.3) == 6.5
    from app.services.bands import clean_criterion, floor_half
    # criteria are whole bands (rounded down); a skill band rounds down; the 4-skill overall rounds to nearest half, up
    assert clean_criterion(7.5) == 7.0 and clean_criterion(8) == 8.0 and clean_criterion(10) is None
    assert floor_half(6.75) == 6.5 and floor_half(6.5) == 6.5 and floor_half(20 / 3) == 6.5
    assert round_half(7.75) == 8.0 and round_half(7.25) == 7.5 and round_half(7.125) == 7.0


def test_streak():
    from datetime import date
    today = date(2026, 11, 29)
    assert streak_days({date(2026, 11, 28), date(2026, 11, 27)}, today) == 2
    assert streak_days({today, date(2026, 11, 28)}, today) == 2
    assert streak_days({date(2026, 11, 26)}, today) == 0


def test_vocab_generate_at_chosen_level(authed, provider):
    r = authed.post("/api/vocabulary/generate", json={"topic": "Technology", "count": 5, "level": "C1", "save": False})
    assert r.status_code == 200, r.text
    assert "every term must be CEFR C1" in provider.calls[-1]["prompt"]
    authed.post("/api/vocabulary/generate", json={"topic": "Technology", "count": 5, "save": False})
    assert "target band" in provider.calls[-1]["prompt"] and "CEFR C1" not in provider.calls[-1]["prompt"]
    assert authed.post("/api/vocabulary/generate", json={"topic": "Technology", "count": 5, "level": "D1"}).status_code == 422


def test_speaking_vocab_priority():
    from app.ai import prompts
    from app.ai.schemas import VocabularyUpgrade
    from app.services.evaluation import speaking_upgrades
    for system in (prompts.EVALUATION_SYSTEM, prompts.VOICE_EVALUATION_SYSTEM):
        assert "topic-specific vocabulary and natural collocations, 2) phrasal verbs" in system
        assert "Idioms are not necessary" in system
    up = lambda t: VocabularyUpgrade(original="o", original_level="B1", upgrade=t, level="B2", type=t, meaning="m", example="e")
    got = [u["type"] for u in speaking_upgrades([up("idiom"), up("collocation"), up("phrasal_verb"), up("word")])]
    assert got == ["collocation", "phrasal_verb", "word", "idiom"]


def test_copied_sentences_are_not_corrections():
    from app.ai import prompts
    from app.ai.schemas import Correction, GrammarIssueOut, VoiceEvaluationOutput
    from app.services.evaluation import real_corrections, real_issues
    cs = [Correction(original="I live in Shiraz.", corrected="I live in Shiraz", explanation="", natural_alternative="I'm from Shiraz."),
          Correction(original="I go there yesterday", corrected="I went there yesterday", explanation="tense", natural_alternative="")]
    said = "I live in Shiraz. It is nice. Um, I go, uh, there yesterday, but I didn’t like it."
    assert [c["corrected"] for c in real_corrections(cs, 10, said)] == ["I went there yesterday"]
    assert real_corrections(cs, 10, "I went there yesterday.") == []  # a mistake the learner never made
    typed = Correction(original="I didn't like it", corrected="I did not like it", explanation="", natural_alternative="")
    assert len(real_corrections([typed], 10, said)) == 1  # phones type a curly apostrophe
    gi = [GrammarIssueOut(category="verb_tense", original="It is nice", correction="it is nice.", explanation="")]
    assert real_issues(gi, said) == []
    assert next(iter(VoiceEvaluationOutput.model_fields)) == "transcript"  # written down before it is judged
    for system in (prompts.EVALUATION_SYSTEM, prompts.VOICE_EVALUATION_SYSTEM, prompts.WRITING_SYSTEM):
        assert 'Never list a sentence that is already correct' in system
    for system in (prompts.EVALUATION_SYSTEM, prompts.VOICE_EVALUATION_SYSTEM):
        assert "a little stricter than the real test" in system and "give the lower one" in system
    # Writing was tested against examiner-marked scripts and already marks about 1.4 bands low: no extra strictness
    assert "stricter than the real test" not in prompts.WRITING_SYSTEM and "best fit" in prompts.WRITING_SYSTEM


def test_lexical_resource_capped_by_cefr_profile():
    from app.ai import prompts
    from app.ai.schemas import LexicalProfile, WordLevel
    from app.services.evaluation import lexical_cap
    w = lambda *lv: [WordLevel(word=f"w{i}", level=l) for i, l in enumerate(lv)]
    assert lexical_cap(LexicalProfile(level="B2", next_level="C1", summary="", words=w("C1", "C1", "B2", "B2"))) == 7.0
    assert lexical_cap(LexicalProfile(level="C1", next_level="C2", summary="", words=w("C1", "C1", "C2", "C1"))) == 8.0
    assert lexical_cap(LexicalProfile(level="B1", next_level="B2", summary="", words=w("B1"))) == 6.0
    assert "Two or\n  three C1 words among otherwise B1-B2 vocabulary is Band 7 at most" in prompts.EVALUATION_SYSTEM


def test_ai_suggestions_are_pitched_at_the_learners_level(authed, provider, monkeypatch):
    from app.core.config import get_settings
    monkeypatch.setattr(get_settings(), "open_beta", True)   # no daily free limit, as on the live beta
    gen = {"topic": "Technology", "count": 5, "save": False}
    authed.post("/api/vocabulary/generate", json=gen)
    assert "Smoothie's level test" not in provider.calls[-1]["prompt"]   # no level yet: nothing added
    # take the level test while signed in: the level is saved on the account
    test = authed.get("/api/level-test").json()
    authed.post("/api/level-test/grade", json={"answers": {str(q["id"]): q["options"][0] for q in test["questions"]}})
    level = authed.get("/api/auth/me").json()["level_cefr"]
    assert level
    authed.post("/api/vocabulary/generate", json=gen)
    assert f"(from Smoothie's level test): {level}" in provider.calls[-1]["prompt"]
    # a level chosen for the list itself wins over the account level
    authed.post("/api/vocabulary/generate", json={**gen, "level": "C1"})
    assert "Smoothie's level test" not in provider.calls[-1]["prompt"]
