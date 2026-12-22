"""Content studio: admin-only access, imports with dry run, curated dictionary, library content and RAG."""
from app.db import get_db
from app.main import app
from app.models import User
from app.services.knowledge import chunk_text, tokens
from tests.conftest import register

CSV = """part,question,topics,cue_points,source
1,Do you enjoy cooking at the weekend?,food;weekends,,My book
2,Describe a market you like to visit.,shopping;Street markets,where it is|what it sells|when you go|why you like it,My book
2,Describe a gift.,shopping,,My book
4,Bad part,food,,
"""


def make_admin(client, email="admin@example.com"):
    register(client, email=email, name="Ada Admin")
    db = next(app.dependency_overrides[get_db]())
    u = db.query(User).filter_by(email=email).one()
    u.is_admin = True
    db.commit()


def test_studio_is_admin_only(client):
    register(client)
    assert client.get("/api/studio/overview").status_code == 403
    assert client.post("/api/studio/questions/import", json={"format": "csv", "data": CSV}).status_code == 403


def test_question_import_dry_run_then_save(client):
    make_admin(client)
    before = client.get("/api/studio/overview").json()["questions"]
    r = client.post("/api/studio/questions/import", json={"format": "csv", "data": CSV, "dry_run": True}).json()
    assert r["valid"] == 2 and len(r["errors"]) == 2
    assert {e["row"] for e in r["errors"]} == {3, 4}  # missing cue points, bad part
    assert client.get("/api/studio/overview").json()["questions"] == before  # nothing saved
    # saving requires the rights confirmation
    assert client.post("/api/studio/questions/import", json={"format": "csv", "data": CSV, "dry_run": False}).status_code == 422
    r = client.post("/api/studio/questions/import", json={"format": "csv", "data": CSV, "dry_run": False, "rights_confirmed": True}).json()
    assert r["valid"] == 2
    # duplicates are skipped on re-import
    again = client.post("/api/studio/questions/import", json={"format": "csv", "data": CSV, "dry_run": False, "rights_confirmed": True}).json()
    assert again["valid"] == 0 and again["duplicates"] == 2
    # the new topic was created and the questions are practisable
    clusters = client.get("/api/topics").json()
    assert any(t["name_en"] == "Street markets" for c in clusters for t in c["topics"])
    found = client.get("/api/questions", params={"q": "market you like"}).json()
    assert found["total"] == 1 and found["items"][0]["cue_points"][0] == "where it is"


def test_question_json_import_and_delete_or_deactivate(client):
    make_admin(client)
    data = '[{"part": 3, "text": "Why do people collect things?", "topics": ["shopping"]}]'
    client.post("/api/studio/questions/import", json={"format": "json", "data": data, "dry_run": False, "rights_confirmed": True, "source": "Notes"})
    q = client.get("/api/studio/questions", params={"q": "collect things"}).json()["items"][0]
    assert q["source"] == "Notes"
    assert client.delete(f"/api/studio/questions/{q['id']}").json()["result"] == "deleted"
    # a question with learner answers is deactivated, not deleted
    used = client.get("/api/questions", params={"part": 1, "limit": 1}).json()["items"][0]
    client.post("/api/practice/answers", json={"question_id": used["id"], "text": "I really enjoy it because it relaxes me a lot."})
    assert client.delete(f"/api/studio/questions/{used['id']}").json()["result"] == "deactivated"
    assert all(x["id"] != used["id"] for x in client.get("/api/questions", params={"part": 1, "limit": 200}).json()["items"])


def test_bad_import_format(client):
    make_admin(client)
    r = client.post("/api/studio/questions/import", json={"format": "json", "data": "{not json"})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "bad_import"


def test_curated_dictionary_shows_in_lookup(client):
    make_admin(client)
    csv = "word,level,type,meaning,meaning_fa,examples,synonyms,collocations\nhustle and bustle,B2,expression,busy noisy activity,شلوغی و هیاهو,I miss the hustle and bustle of the city.,commotion,the hustle and bustle of city life\n"
    r = client.post("/api/studio/words/import", json={"format": "csv", "data": csv, "dry_run": False, "rights_confirmed": True}).json()
    assert r["valid"] == 1
    d = client.get("/api/dictionary/Hustle and Bustle").json()
    assert d["curated"]["level"] == "B2" and d["curated"]["meaning_fa"] == "شلوغی و هیاهو"
    # re-import updates instead of duplicating
    r = client.post("/api/studio/words/import", json={"format": "csv", "data": csv, "dry_run": False, "rights_confirmed": True}).json()
    assert r["updated"] == 1 and r["valid"] == 0
    assert client.post("/api/studio/words", json={"word": "hustle and bustle", "meaning": "x"}).status_code == 409


def test_library_content_create_and_import(client):
    make_admin(client)
    body = "## Chapter 1\n\nMina: Hello there.\nBen: Hi Mina!\n\nMina: Let's talk about hobbies."
    r = client.post("/api/studio/content", json={"kind": "podcast", "level": "B1", "title": "Hobby Talk", "body_text": body,
                                                  "expressions_text": "talk about = discuss", "topics": ["weekends"]})
    assert r.status_code == 201
    slug = r.json()["slug"]
    item = client.get(f"/api/listen/{slug}").json()
    assert item["body"][0]["title"] == "Chapter 1" and item["body"][0]["lines"][1] == {"speaker": "Ben", "text": "Hi Mina!"}
    assert item["expressions"] == [{"phrase": "talk about", "meaning": "discuss"}]
    data = '[{"kind": "story", "level": "A2", "title": "A Rainy Day", "body": "It rained all day.\\n\\nWe stayed home and read."}]'
    r = client.post("/api/studio/content/import", json={"format": "json", "data": data, "dry_run": False, "rights_confirmed": True}).json()
    assert r["valid"] == 1
    assert any(i["title"] == "A Rainy Day" for i in client.get("/api/listen", params={"level": ["A2"]}).json()["items"])


def test_reference_library_feeds_evaluation(client, provider):
    make_admin(client)
    text = ("Hometown answers at Band 7 usually mention a specific place, a change over time and a personal feeling.\n\n"
            "Useful language: it has changed beyond recognition, a close-knit community, I can't help feeling nostalgic.")
    assert client.post("/api/studio/docs", json={"title": "Hometown model notes", "kind": "sample_answer", "text": text}).status_code == 422
    d = client.post("/api/studio/docs", json={"title": "Hometown model notes", "kind": "sample_answer", "part": 1,
                                               "text": text, "rights_confirmed": True}).json()
    assert d["chunks"] >= 1
    hits = client.get("/api/studio/docs-search", params={"q": "What do you like about your hometown?"}).json()
    assert hits and hits[0]["title"] == "Hometown model notes"
    q = client.get("/api/questions", params={"q": "like most about your hometown"}).json()["items"][0]
    a = client.post("/api/practice/answers", json={"question_id": q["id"], "text": "My hometown is small but I love the old bazaar there."}).json()
    assert "Hometown model notes" in provider.calls[-1]["prompt"]
    assert a["feedback"]["references"][0]["title"] == "Hometown model notes"
    # unrelated questions get no references
    other = client.get("/api/questions", params={"q": "what kind of music"}).json()["items"][0]
    client.post("/api/practice/answers", json={"question_id": other["id"], "text": "I mostly listen to jazz and some pop music."})
    assert "REFERENCES" not in provider.calls[-1]["prompt"]


def test_chunking_and_tokens():
    long = "\n\n".join(f"Paragraph {i}. " + "word " * 120 for i in range(6))
    chunks = chunk_text(long, size=900)
    assert len(chunks) > 3 and all(len(c) <= 1100 for c in chunks)
    assert tokens("The Hometown's bazaar is VERY busy") == ["hometown", "bazaar", "busy"]
    assert "بازار" in tokens("بازار شهر من")


def test_exam_bank_is_seeded_with_valid_topics(client):
    import json
    from pathlib import Path
    from app.seed.content import TOPICS
    bank = json.loads((Path(__file__).parents[1] / "app/seed/exam_bank.json").read_text(encoding="utf8"))
    assert all(set(q["topics"]) <= TOPICS.keys() and q["topics"] for q in bank)
    assert all(q["cue_points"] for q in bank if q["part"] == 2)
    register(client)
    r = client.get("/api/questions", params={"part": 3, "limit": 200, "offset": 200}).json()
    assert r["total"] > 400 and len(r["items"]) == 200


def test_only_admins_can_create_clubs(client):
    club = {"name": "Night Owls", "description": "Late practice.", "focus": "general", "band_min": 5.0, "band_max": 7.0}
    register(client)
    assert client.post("/api/clubs", json=club).status_code == 403
    client.cookies.clear()
    make_admin(client)
    assert client.post("/api/clubs", json=club).status_code == 201


def test_writing_course_notes_reach_writing_marking_but_not_speaking(client, provider):
    make_admin(client)
    note = ("Zoos and animal conservation: a band 9 discussion essay presents both views on zoos, then gives a clear "
            "opinion. Useful language: habitat protection, breeding programmes, endangered species.")
    r = client.post("/api/studio/docs", json={"title": "Zoo essay notes", "kind": "writing_task2", "text": note,
                                              "source": "Course pack", "rights_confirmed": True})
    assert r.status_code == 201, r.text
    p = next(x for x in client.get("/api/writing/prompts").json()["items"] if x["task"] == 2)
    text = "Zoos keep endangered species safe, but some people say animals suffer there. " * 6
    assert client.post("/api/writing/evaluate", json={"prompt_id": p["id"], "text": text}).status_code == 201
    # the evaluation may or may not match this prompt's topic; the note must at least be offered when the topic fits
    from app.api.routes.writing import writing_refs
    from app.db import get_db
    from app.main import app
    db = next(app.dependency_overrides[get_db]())
    assert [r["title"] for r in writing_refs(db, "Some people think zoos are cruel. Discuss both views.", 2)] == ["Zoo essay notes"]
    assert writing_refs(db, "Some people think zoos are cruel. Discuss both views.", 1) == []   # Task 1 only gets Task 1 notes
    # speaking feedback never sees Writing course notes
    from app.services import knowledge
    assert all(not r["kind"].startswith("writing") for r in knowledge.search(db, "zoos animal conservation endangered species", k=5))


def test_admin_gives_and_removes_premium(client):
    from tests.test_features import _login
    register(client, email="student@example.com", name="Sara Student")
    client.post("/api/auth/logout")
    make_admin(client)
    found = client.get("/api/studio/members", params={"q": "STUDENT@"}).json()
    assert [m["email"] for m in found] == ["student@example.com"] and not found[0]["premium"]
    sid = found[0]["id"]
    assert client.patch(f"/api/studio/members/{sid}", json={"days": 30}).json()["premium"]
    assert [m["id"] for m in client.get("/api/studio/members").json()] == [sid]  # no query: everyone with Premium
    assert client.patch(f"/api/studio/members/{sid}", json={"days": 0}).json()["premium_until"] is None
    _login(client, "student@example.com")
    assert client.get("/api/billing").json()["plan"] == "premium"
    assert client.get("/api/studio/members").status_code == 403  # admins only
    _login(client, "admin@example.com")
    assert not client.patch(f"/api/studio/members/{sid}", json={"days": None}).json()["premium"]
    assert client.patch("/api/studio/members/99999", json={"days": 30}).status_code == 404
