from pathlib import Path

from app.api.routes import simulator as sim


def test_writing_marking_bands_quota_and_privacy(authed, provider):
    items = authed.get("/api/writing/prompts").json()["items"]
    t2 = next(p for p in items if p["task"] == 2)
    assert t2["min_words"] == 250 and t2["minutes"] == 40
    t1 = next(p for p in items if p["task"] == 1)
    assert t1["visual"]["kind"] in ("line", "bar", "pie", "table")

    assert authed.post("/api/writing/evaluate", json={"prompt_id": t2["id"], "text": "too short"}).status_code == 422
    essay = "Some people think working from home is better. " * 30
    r = authed.post("/api/writing/evaluate", json={"prompt_id": t2["id"], "text": essay, "mode": "exam", "seconds": 1800})
    assert r.status_code == 201, r.text
    a = r.json()
    # a half goes up (6.5->7, 6, 6, 5.5->6): (7 + 6 + 6 + 6) / 4 = 6.25, to the nearest half 6.5
    assert a["overall_band"] == 6.5 and a["bands"]["task_response"] == 7.0 and a["bands"]["grammar"] == 6.0
    assert a["feedback"]["paragraph_notes"][0]["comment"] == "Clear position."
    assert a["feedback"]["lexical_profile"]["words"] == [{"word": "people", "level": "A1"}]
    assert "Task 2" in provider.calls[-1]["prompt"]
    # Task 1: the chart reaches the examiner as data
    authed.post("/api/writing/evaluate", json={"prompt_id": t1["id"], "text": essay})
    assert "The visual, described as data" in provider.calls[-1]["prompt"]
    # free plan: 2 marked tasks a day
    r = authed.post("/api/writing/evaluate", json={"prompt_id": t2["id"], "text": essay})
    assert r.status_code == 402 and r.json()["detail"]["kind"] == "writing_evaluation"

    assert len(authed.get("/api/writing/answers").json()["items"]) == 2
    # highlights on the model answer: clipped to the text, overlaps trimmed, listed for review
    n = len(a["feedback"]["model_answer"])
    hl = [{"start": 0, "end": 3, "kind": "collocation"}, {"start": 2, "end": 999, "kind": "grammar"}]
    saved = authed.put(f"/api/writing/answers/{a['id']}/highlights", json={"highlights": hl}).json()
    assert saved == [{"start": 0, "end": 2, "kind": "collocation"}, {"start": 2, "end": n, "kind": "grammar"}]
    assert authed.get(f"/api/writing/answers/{a['id']}").json()["highlights"] == saved
    listed = authed.get("/api/writing/highlights").json()
    assert [x["answer_id"] for x in listed] == [a["id"]] and listed[0]["task"] == 2
    authed.post("/api/auth/logout")
    from tests.conftest import register
    register(authed, email="other@example.com")
    assert authed.get(f"/api/writing/answers/{a['id']}").status_code == 404
    assert authed.put(f"/api/writing/answers/{a['id']}/highlights", json={"highlights": []}).status_code == 404


def test_simulator_hides_key_and_grades(authed):
    papers = authed.get("/api/simulator/papers").json()["items"]
    assert set(papers[0]["sections"]) == {"reading", "listening", "writing"}
    t = authed.get("/api/simulator/tests/academic-reading-1").json()
    assert t["total"] == 40
    body = str(t)
    assert "'answer'" not in body and "'answers'" not in body and "'explain'" not in body

    key = {n: k["shown"] for n, k in sim.key(sim.content.BY_SLUG["academic-reading-1"]).items()}
    assert sorted(map(int, key)) == list(range(1, 41))
    # practice check marks only what was answered; spelling/case of gaps is forgiving
    r = authed.post("/api/simulator/tests/academic-reading-1/check", json={"answers": {"7": " Fifty ", "1": "FALSE"}}).json()
    assert {i["n"]: i["correct"] for i in r["items"]} == {1: False, 7: True}
    half = {n: a for n, a in key.items() if int(n) <= 30}
    r = authed.post("/api/simulator/tests/academic-reading-1/submit", json={"answers": half, "mode": "exam"})
    assert r.status_code == 201 and r.json()["score"] == 30 and r.json()["band"] == 7.0
    assert authed.get("/api/simulator/papers/smoothie-1").json()["sections"]["reading"]["best_band"] == 7.0

    lt = authed.get("/api/simulator/tests/academic-listening-1").json()
    assert lt["total"] == 40 and lt["parts"][0]["script"][0]["text"]
    public = Path(__file__).parents[2] / "frontend" / "public"
    assert all((public / p["audio_url"].lstrip("/")).is_file() for p in lt["parts"])
    lkey = sim.key(sim.content.BY_SLUG["academic-listening-1"])
    assert sorted(map(int, lkey)) == list(range(1, 41))
    w = authed.get("/api/simulator/tests/academic-writing-1").json()
    assert [x["task"] for x in w["tasks"]] == [1, 2]


def test_dashboard_skills_insights_and_coach(authed, provider):
    items = authed.get("/api/writing/prompts").json()["items"]
    t2 = next(p for p in items if p["task"] == 2)
    essay = "Some people think working from home is better. " * 30 + "Many employees feels tired."
    # not enough history yet: the coach says so instead of guessing
    c = authed.get("/api/insights/coach").json()
    assert c["report"] is None and c["ready"] is False
    assert authed.post("/api/insights/coach", json={}).status_code == 422

    w = authed.post("/api/writing/evaluate", json={"prompt_id": t2["id"], "text": essay}).json()
    key = sim.key(sim.content.BY_SLUG["academic-reading-1"])
    tfng = [str(q["n"]) for p in sim.content.BY_SLUG["academic-reading-1"]["parts"] for g in p["groups"] if g["type"] == "tfng" for q in g["questions"]]
    answers = {n: ("wrong" if n in tfng else k["shown"]) for n, k in key.items()}
    authed.post("/api/simulator/tests/academic-reading-1/submit", json={"answers": answers, "mode": "exam"})

    d = authed.get("/api/dashboard").json()
    assert d["skills"]["writing"]["band"] == 6.5 and d["skills"]["writing"]["count"] == 1
    assert d["skills"]["reading"]["count"] == 1 and d["skills"]["reading"]["band"] is not None
    assert d["skills"]["speaking"]["band"] is None and d["skills"]["listening"]["band"] is None
    assert d["overall"]["from"] == 2
    assert {r["kind"] for r in d["recent_work"]} == {"writing", "reading"}

    ins = authed.get("/api/insights").json()
    # the essay's categorised mistake is tracked like a Speaking one
    pat = next(p for p in ins["patterns"] if p["category"] == "subject_verb_agreement")
    assert pat["sources"] == {"writing": 1} and pat["examples"][0]["writing_answer_id"] == w["id"]
    # every True/False/Not Given question was wrong, so that type is the weakest
    weakest = ins["question_types"][0]
    assert weakest["type"] == "tfng" and weakest["correct"] == 0 and weakest["examples"][0]["given"] == "wrong"
    assert ins["writing_criteria"]["count"] == 1

    r = authed.post("/api/insights/coach", json={"feedback_language": "en"})
    assert r.status_code == 201, r.text
    assert len(r.json()["report"]["focus"]) == 3
    assert [d["day"] for d in r.json()["report"]["plan"]] == list(range(1, 8))   # 7-day plan, in day order
    assert '"tfng"' in provider.calls[-1]["prompt"]
    # once a week at most
    assert authed.post("/api/insights/coach", json={}).status_code == 429
    assert authed.get("/api/insights/coach").json()["report"]["summary"]


def test_choose_two_any_order():
    from app.api.routes.simulator import grade
    t = {"skill": "listening", "parts": [{"groups": [{"type": "match", "any_order": True, "option_keys": list("ABCDE"),
          "questions": [{"n": 1, "answer": "B", "explain": ""}, {"n": 2, "answer": "D", "explain": ""}]}]}]}
    assert grade(t, {"1": "D", "2": "B"})[0] == 2
    assert grade(t, {"1": "B", "2": "B"})[0] == 1
    assert grade(t, {"1": "A", "2": "D"})[0] == 1


def test_writing_marking_uses_the_writing_model_and_falls_back_when_it_is_out_of_quota(authed, provider):
    import asyncio
    from app.ai.provider import AIError, GeminiProvider
    from app.core.config import get_settings
    p = next(x for x in authed.get("/api/writing/prompts").json()["items"] if x["task"] == 2)
    assert authed.post("/api/writing/evaluate", json={"prompt_id": p["id"], "text": "word " * 260}).status_code == 201
    assert provider.calls[-1]["model"] == get_settings().gemini_writing_model

    # the real provider: a quota error on the Writing model retries once on the default model
    g = GeminiProvider.__new__(GeminiProvider); g.model = "default-model"; used = []
    async def fake(system, prompt, schema, temperature, audio, audio_parts, timeout_seconds, use_model, seed=None):
        used.append(use_model)
        if use_model == "writing-model":
            raise AIError("ai_quota", "limit")
        return "ok"
    g._generate = fake
    marked_by = []
    assert asyncio.run(g.generate(system="s", prompt="p", schema=None, model="writing-model", used=marked_by)) == "ok"
    assert used == ["writing-model", "default-model"]
    assert marked_by == ["default-model"]  # the saved answer names the model that really marked it
