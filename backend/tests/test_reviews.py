"""Learner reviews: one per user, public name is first name + last initial, admins can hide."""
from tests.conftest import register
from tests.test_studio import make_admin

TEXT = "Smoothie showed me exactly which tense mistakes I keep making. My Part 2 answers feel calmer now."


def test_review_lifecycle_and_public_list(client):
    assert client.get("/api/reviews").json() == {"items": [], "count": 0, "average": None}
    register(client, email="a@example.com", name="Sara Ahmadi")
    assert client.put("/api/reviews/mine", json={"rating": 5, "text": "too short"}).status_code == 422
    r = client.put("/api/reviews/mine", json={"rating": 5, "text": TEXT, "context": "Academic, March"}).json()
    assert r["name"] == "Sara A." and r["rating"] == 5
    client.put("/api/reviews/mine", json={"rating": 4, "text": TEXT})      # edit, not a second review
    pub = client.get("/api/reviews").json()
    assert pub["count"] == 1 and pub["average"] == 4.0 and "email" not in pub["items"][0]
    assert client.delete("/api/reviews/mine").status_code == 204
    assert client.get("/api/reviews").json()["count"] == 0


def test_admin_can_hide_and_others_cannot(client):
    register(client, email="a@example.com", name="Reza")
    rid = client.put("/api/reviews/mine", json={"rating": 3, "text": TEXT}).json()["id"]
    assert client.patch(f"/api/studio/reviews/{rid}", json={"hidden": True}).status_code == 403
    client.post("/api/auth/logout")
    make_admin(client)
    assert client.patch(f"/api/studio/reviews/{rid}", json={"hidden": True}).json()["hidden"] is True
    assert client.get("/api/reviews").json()["count"] == 0
    assert client.get("/api/studio/reviews").json()[0]["name"] == "Reza"
