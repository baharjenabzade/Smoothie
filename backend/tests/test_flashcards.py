"""CEFR levels on saved terms, flashcard decks and review (mastery) results."""
from tests.conftest import register


def test_generated_terms_keep_their_level_and_missing_levels_get_filled(authed):
    authed.post("/api/vocabulary/generate", json={"topic": "Technology", "count": 10, "save": True})
    page = authed.get("/api/vocabulary", params={"level": "B1"}).json()
    assert page["total"] == 6
    manual = authed.post("/api/vocabulary", json={"term": "serendipity"}).json()
    assert manual["level"] == "" and manual["mastery"] == 0
    filled = authed.post("/api/vocabulary/levels").json()["items"]
    assert filled == [{"id": manual["id"], "level": "C1"}]
    assert authed.get("/api/vocabulary", params={"level": "C1"}).json()["total"] == 1
    assert authed.post("/api/vocabulary/levels").json()["items"] == []   # nothing left to fill


def test_decks_are_private_and_drop_deleted_terms(client):
    register(client, email="a@example.com")
    ids = [client.post("/api/vocabulary", json={"term": f"word {i}"}).json()["id"] for i in range(4)]
    deck = client.post("/api/vocabulary/decks", json={"name": "Week 1", "item_ids": ids + [ids[0], 99999]}).json()
    assert deck["item_ids"] == ids                        # duplicates and unknown ids removed
    assert client.post("/api/vocabulary/decks", json={"name": "x", "item_ids": [99999]}).status_code == 422
    client.delete(f"/api/vocabulary/{ids[1]}")
    assert client.get("/api/vocabulary/decks").json()[0]["item_ids"] == [ids[0], ids[2], ids[3]]

    client.post("/api/auth/logout")
    register(client, email="b@example.com")
    assert client.get("/api/vocabulary/decks").json() == []
    assert client.delete(f"/api/vocabulary/decks/{deck['id']}").status_code == 404
    other = client.post("/api/vocabulary/decks", json={"name": "steal", "item_ids": ids})
    assert other.status_code == 422                      # someone else's terms can't be added


def test_review_moves_mastery_up_and_down(authed):
    a = authed.post("/api/vocabulary", json={"term": "alpha"}).json()["id"]
    b = authed.post("/api/vocabulary", json={"term": "beta"}).json()["id"]
    deck = authed.post("/api/vocabulary/decks", json={"name": "d", "item_ids": [a, b]}).json()
    for _ in range(3):
        authed.post("/api/vocabulary/review", json={"deck_id": deck["id"], "results": [{"id": a, "known": True}, {"id": b, "known": True}]})
    out = authed.post("/api/vocabulary/review", json={"results": [{"id": a, "known": True}, {"id": b, "known": False}]}).json()
    assert {x["id"]: x["mastery"] for x in out["items"]} == {a: 4, b: 1}
    assert authed.get("/api/vocabulary/decks").json()[0]["last_studied"] is not None
