"""Rewriting an essay, the teacher's own band beside the AI's, and "Was this feedback helpful?"."""
from tests.conftest import register
from tests.test_api import ANSWER, first_question
from tests.test_studio import make_admin
from tests.test_teacher import login

ESSAY = "Many peoples think work is hard. " * 45


def test_rewrite_is_compared_with_the_first_version(client, provider):
    register(client, email="a@example.com")
    t2 = [p["id"] for p in client.get("/api/writing/prompts").json()["items"] if p["task"] == 2]
    mark = lambda **b: client.post("/api/writing/evaluate", json={"prompt_id": t2[0], "text": ESSAY, **b})
    first = mark().json()
    assert "compare" not in first["feedback"]
    assert mark(retry_of=first["id"], prompt_id=t2[1]).status_code == 422
    c = mark(retry_of=first["id"], text=ESSAY.replace("peoples", "people")).json()["feedback"]["compare"]
    assert c["previous_id"] == first["id"] and set(c["after"]) == {"overall", "task_response", "coherence_cohesion", "lexical_resource", "grammar"}
    assert c["before"]["overall"] == first["overall_band"] and c["fixed"] == 1
    client.post("/api/auth/logout")
    register(client, email="b@example.com")
    assert mark(retry_of=first["id"]).status_code == 404
    assert client.put(f"/api/writing/answers/{first['id']}/helpful", json={"helpful": True}).status_code == 404


def test_teacher_band_and_helpful_votes_reach_the_studio(client):
    s = register(client, email="s@example.com")
    a = client.post("/api/practice/answers", json={"question_id": first_question(client)["id"], "text": ANSWER}).json()
    assert client.put(f"/api/answers/{a['id']}/helpful", json={"helpful": False}).status_code == 204
    assert client.get(f"/api/answers/{a['id']}").json()["helpful"] is False
    assert client.get("/api/studio/marking").status_code == 403
    client.post("/api/auth/logout")
    make_admin(client)
    note = lambda **b: client.post(f"/api/studio/members/{s['id']}/notes", json={"kind": "speaking", "item_id": a["id"], **b})
    assert note(band=6.3).status_code == 422 and note(band=9.5).status_code == 422 and note().status_code == 422
    assert client.post(f"/api/studio/members/{s['id']}/notes", json={"text": "x", "band": 6}).status_code == 422
    assert note(band=9).status_code == 201 and note(band=a["overall_band"] - 0.5).json()["band"] == a["overall_band"] - 0.5
    m = client.get("/api/studio/marking").json()
    assert m["speaking"] == {"compared": 1, "gap": 0.5, "helpful": 0, "not_helpful": 1}  # the newest band counts
    assert m["writing"] == {"compared": 0, "gap": None, "helpful": 0, "not_helpful": 0}
    login(client, "s@example.com")
    assert client.get("/api/teacher-notes").json()[0]["band"] == a["overall_band"] - 0.5
