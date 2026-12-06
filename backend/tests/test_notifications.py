from tests.conftest import register
from tests.test_features import _login
from tests.test_studio import make_admin


def _n(client):
    return client.get("/api/notifications").json()


def test_partner_room_and_message_notifications(client):
    register(client, email="a@example.com", name="Ana Alpha")
    client.patch("/api/account", json={"discoverable": True})
    a_id = client.get("/api/auth/me").json()["id"]
    client.post("/api/auth/logout")
    register(client, email="b@example.com", name="Ben Beta")
    rid = client.post("/api/partners/requests", json={"to_user_id": a_id, "message": "Practise Part 2?"}).json()["request_id"]

    _login(client, "a@example.com")
    n = _n(client)
    assert n["unread"] == 1 and n["items"][0]["kind"] == "partner_request"
    assert n["items"][0]["data"] == {"name": "Ben B.", "message": "Practise Part 2?"}
    assert n["items"][0]["link"] == "/app/clubs?tab=partners"
    client.post(f"/api/partners/requests/{rid}/accept")
    ben_id = client.get("/api/partners").json()["partners"][0]["user"]["id"]
    room = client.post("/api/rooms", json={"title": "Part 2 practice", "invite_user_ids": [ben_id]}).json()
    for text in ("one", "two", "three"):
        client.post(f"/api/rooms/{room['id']}/messages", json={"body": text})

    _login(client, "b@example.com")
    kinds = [i["kind"] for i in _n(client)["items"]]
    assert kinds.count("room_message") == 1  # three messages, one notification until read
    assert {"partner_accepted", "room_invite", "room_message"} <= set(kinds)

    # mark one read, then all
    first = _n(client)["items"][0]["id"]
    assert client.post("/api/notifications/read", json={"ids": [first]}).status_code == 204
    assert client.get("/api/notifications/unread").json()["unread"] == 2
    client.post("/api/notifications/read", json={})
    assert client.get("/api/notifications/unread").json()["unread"] == 0

    # nobody sees anyone else's notifications
    _login(client, "a@example.com")
    assert all(i["kind"] != "room_invite" for i in _n(client)["items"])
    assert client.post("/api/notifications/read", json={"ids": [first]}).status_code == 204  # not theirs: no effect


def test_admin_news_reaches_everyone_and_links_are_safe(client):
    register(client, email="u1@example.com")
    client.post("/api/auth/logout")
    make_admin(client)
    assert client.post("/api/studio/news", json={"title": "x", "link": "javascript:alert(1)"}).status_code == 422
    assert client.post("/api/studio/news", json={"title": "x", "link": "//evil.example"}).status_code == 422
    assert client.post("/api/studio/news", json={"title": "x", "link": "/\\evil.example"}).status_code == 422
    r = client.post("/api/studio/news", json={"title": "Spring sale", "body": "20% off Premium this week",
                                              "link": "/app/plans"})
    assert r.json()["sent"] == 2
    _login(client, "u1@example.com")
    item = _n(client)["items"][0]
    assert item["kind"] == "news" and item["title"] == "Spring sale" and item["link"] == "/app/plans"
    assert client.post("/api/studio/news", json={"title": "x"}).status_code == 403  # admins only


def test_referral_and_discount_notifications(client):
    register(client, email="inviter@example.com", name="Ina Viter")
    code = client.get("/api/missions").json()["referral_code"]
    client.post("/api/auth/logout")
    client.post("/api/auth/register", json={"name": "Fred Friend", "email": "friend@example.com",
                                            "password": "password123", "ref": code})
    _login(client, "inviter@example.com")
    assert _n(client)["items"][0]["kind"] == "referral_joined" and _n(client)["items"][0]["data"]["name"] == "Fred"
    from app.main import app
    from app.db import get_db
    from app.models import PointsEvent, User
    db = next(app.dependency_overrides[get_db]())
    u = db.query(User).filter_by(email="inviter@example.com").one()
    db.add(PointsEvent(user_id=u.id, kind="mission", ref="test-topup", points=500))
    db.commit()
    red = client.post("/api/rewards/redeem", json={"percent": 10}).json()
    d = _n(client)["items"][0]
    assert d["kind"] == "discount" and d["data"]["code"] == red["code"] and d["data"]["percent"] == 10


def test_blocking_or_deleting_the_sender_removes_their_notifications(client):
    register(client, email="r@example.com", name="Rita Receiver")
    client.patch("/api/account", json={"discoverable": True})
    r_id = client.get("/api/auth/me").json()["id"]
    client.post("/api/auth/logout")
    register(client, email="s1@example.com", name="Sid Sender")
    s1 = client.get("/api/auth/me").json()["id"]
    client.post("/api/partners/requests", json={"to_user_id": r_id, "message": "hi"})
    client.post("/api/auth/logout")
    register(client, email="s2@example.com", name="Sue Sender")
    client.post("/api/partners/requests", json={"to_user_id": r_id, "message": "hello"})
    assert client.post("/api/account/delete", json={"password": "password123"}).status_code == 204
    _login(client, "r@example.com")
    assert [n["data"]["name"] for n in _n(client)["items"]] == ["Sid S."]  # Sue deleted her account
    client.post("/api/blocks", json={"user_id": s1})
    assert _n(client)["items"] == []
