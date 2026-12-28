"""As-you-type dictionary suggestions and the split (fast entry, AI later) lookup."""
from app.main import app
from app.services.dictionary import get_suggester, level_from_frequency
from tests.conftest import register


async def fake_suggest(prefix):
    return [{"word": "resilient", "meaning": "able to recover quickly", "pos": "adjective", "level": "C1",
             "level_estimated": True, "freq": 2.0, "source": "dictionary"},
            {"word": "resilience", "meaning": "", "pos": "noun", "level": "B2", "level_estimated": True, "freq": 4.0, "source": "dictionary"}]


def test_suggest_merges_saved_words_first(authed):
    app.dependency_overrides[get_suggester] = lambda: fake_suggest
    authed.post("/api/vocabulary", json={"term": "Resilient", "meaning": "my own note", "level": "B2"})
    items = authed.get("/api/dictionary/suggest", params={"q": "resil"}).json()["items"]
    assert items[0]["word"] == "resilient" and items[0]["source"] == "saved" and items[0]["meaning"] == "my own note"
    assert items[0]["level"] == "B2" and items[0]["level_estimated"] is False
    assert [i["word"] for i in items] == ["resilient", "resilience"]
    assert authed.get("/api/dictionary/suggest", params={"q": "1"}).json()["items"] == []


def test_lookup_without_ai_is_pending_then_enrich_fills_it(authed):
    r = authed.get("/api/dictionary/decision", params={"ai": "false"}).json()
    assert r["found"] and r["enrichment"] is None and r["enrichment_status"] == "pending"
    e = authed.post("/api/dictionary/decision/enrich").json()
    assert e["enrichment_status"] == "ok" and e["enrichment"]["level"] == "B2"
    again = authed.get("/api/dictionary/decision", params={"ai": "false"}).json()
    assert again["enrichment_status"] == "ok"            # now cached and shared


def test_frequency_levels():
    assert [level_from_frequency(f) for f in (500, 50, 12, 5, 1, 0.1)] == ["A1", "A2", "B1", "B2", "C1", "C2"]


def test_saved_words_stay_with_their_owner(authed):
    app.dependency_overrides[get_suggester] = lambda: fake_suggest
    authed.post("/api/vocabulary", json={"term": "Resilient", "meaning": "my own note", "level": "B2"})
    authed.post("/api/auth/logout")
    register(authed, email="other@example.com")
    assert authed.get("/api/vocabulary").json() == {"items": [], "total": 0, "topics": []}
    items = authed.get("/api/dictionary/suggest", params={"q": "resil"}).json()["items"]
    assert items and all(i["source"] != "saved" and i["meaning"] != "my own note" for i in items)
