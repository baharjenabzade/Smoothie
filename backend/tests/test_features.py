"""Dictionary, voice answers, quotas, plans, missions, referrals, library and community."""
import io
import struct

from app.core.config import get_settings
from tests.conftest import FETCH_CALLS, register

ANSWER = "I grew up in a small town near the sea and I go there yesterday with my family."


def wav(seconds=1.0, rate=16000) -> bytes:
    n = int(seconds * rate)
    data = b"\x00\x00" * n
    return b"RIFF" + struct.pack("<I", 36 + len(data)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, rate, rate * 2, 2, 16) \
        + b"data" + struct.pack("<I", len(data)) + data


def q(client, part=1):
    return client.get("/api/questions", params={"part": part, "limit": 1}).json()["items"][0]


# ---- dictionary -------------------------------------------------------------------

def test_dictionary_lookup_cached_and_enriched(authed, provider):
    FETCH_CALLS.clear()
    r = authed.get("/api/dictionary/Decision")
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["word"] == "decision" and d["found"] and d["dictionary"]["meanings"][0]["antonyms"] == ["indecision"]
    assert d["enrichment"]["level"] == "B2" and d["enrichment_status"] == "ok"
    authed.get("/api/dictionary/decision")
    assert FETCH_CALLS == ["decision"]  # second lookup served from cache
    assert sum(c["schema"] == "DictionaryEnrichment" for c in provider.calls) == 1


def test_dictionary_word_family_and_refresh_of_old_entries(authed, provider):
    from app.db import get_db
    from app.main import app
    from app.models import DictionaryEntry
    d = authed.get("/api/dictionary/decision").json()
    assert [m["word"] for m in d["enrichment"]["word_family"]] == ["decide", "decision"]
    # an entry cached by the older prompt (no word family) is asked again once, then served from cache
    db = next(app.dependency_overrides[get_db]())
    e = db.query(DictionaryEntry).filter_by(word="decision").one()
    e.enrichment = {**e.enrichment, "prompt_version": "dict-1.0"}; db.commit()
    authed.get("/api/dictionary/decision"); authed.get("/api/dictionary/decision")
    assert sum(c["schema"] == "DictionaryEnrichment" for c in provider.calls) == 2


def test_dictionary_bad_word_and_not_found(authed):
    assert authed.get("/api/dictionary/12345").status_code == 422
    r = authed.get("/api/dictionary/zzzz")  # not in the dictionary, but AI enrichment still answers
    assert r.status_code == 200 and r.json()["found"] is False and r.json()["enrichment"]


# ---- voice answers ---------------------------------------------------------------------

def test_voice_answer_scores_four_criteria(authed, provider):
    qu = q(authed)
    r = authed.post("/api/practice/voice-answers", data={"question_id": qu["id"], "feedback_language": "en"},
                    files={"audio": ("a.wav", wav(), "audio/wav")})
    assert r.status_code == 201, r.text
    a = r.json()
    assert a["input_mode"] == "voice" and a["text"].startswith("Um")
    assert a["pronunciation"] == 7.0 and a["feedback"]["criteria"]["pronunciation"]["assessed"] is True
    assert a["overall_band"] == 6.0  # whole criteria (6, 6, 5, 7): mean 6.0
    assert provider.calls[-1]["audio"][1] == "audio/wav"


def test_voice_answer_rejects_bad_audio(authed):
    qu = q(authed)
    r = authed.post("/api/practice/voice-answers", data={"question_id": qu["id"]}, files={"audio": ("a.txt", b"x" * 5000, "text/plain")})
    assert r.status_code == 415
    r = authed.post("/api/practice/voice-answers", data={"question_id": qu["id"]}, files={"audio": ("a.wav", b"x" * 100, "audio/wav")})
    assert r.status_code == 422


# ---- quotas & plans ------------------------------------------------------------------------

def test_free_quota_then_premium(authed):
    qu = q(authed)
    limit = get_settings().free_voice_evaluations_per_day
    for _ in range(limit):
        assert authed.post("/api/practice/voice-answers", data={"question_id": qu["id"]},
                           files={"audio": ("a.wav", wav(), "audio/wav")}).status_code == 201
    r = authed.post("/api/practice/voice-answers", data={"question_id": qu["id"]}, files={"audio": ("a.wav", wav(), "audio/wav")})
    assert r.status_code == 402 and r.json()["detail"]["code"] == "quota_reached"
    b = authed.get("/api/billing").json()
    assert b["plan"] == "free" and b["usage"]["voice_evaluation"] == limit
    from app.main import app
    from app.db import get_db
    from app.models import User
    db = next(app.dependency_overrides[get_db]())
    u = db.query(User).first()
    u.plan = "premium"
    db.commit()
    assert authed.post("/api/practice/voice-answers", data={"question_id": qu["id"]},
                       files={"audio": ("a.wav", wav(), "audio/wav")}).status_code == 201
    assert authed.get("/api/billing").json()["plan"] == "premium"



def test_points_buy_ai_credits_used_past_the_free_limit(authed):
    qu = q(authed)
    voice = lambda: authed.post("/api/practice/voice-answers", data={"question_id": qu["id"]},
                                files={"audio": ("a.wav", wav(), "audio/wav")})
    for _ in range(get_settings().free_voice_evaluations_per_day):
        assert voice().status_code == 201
    assert voice().status_code == 402
    assert authed.post("/api/rewards/credits", json={"credits": 5}).json()["detail"]["code"] == "not_enough_points"
    from app.main import app
    from app.db import get_db
    from app.models import PointsEvent, User
    db = next(app.dependency_overrides[get_db]())
    u = db.query(User).first()
    db.add(PointsEvent(user_id=u.id, kind="mission", ref="test-topup", points=200))
    db.commit()
    assert authed.post("/api/rewards/credits", json={"credits": 7}).status_code == 404
    r = authed.post("/api/rewards/credits", json={"credits": 5}).json()
    assert r == {"ai_credits": 5, "balance": 50}
    assert voice().status_code == 201
    m = authed.get("/api/missions").json()
    assert m["ai_credits"] == 4 and m["ai_packs"][0] == {"credits": 5, "points": 150}
    assert authed.get("/api/billing").json()["ai_credits"] == 4

def test_public_plans_and_checkout(client):
    assert client.get("/api/plans").json()["free_limits"]["text_evaluation"] > 0
    register(client)
    r = client.post("/api/billing/checkout", json={"interval": "yearly"})
    assert r.json()["status"] == "payments_not_connected" and r.json()["total"] == get_settings().price_yearly
    assert client.post("/api/billing/checkout", json={"interval": "monthly", "code": "NOPE"}).status_code == 400


# ---- missions, points, referrals, rewards -----------------------------------------------------

def test_missions_claim_once_and_only_when_done(authed):
    m = authed.get("/api/missions").json()
    assert m["balance"] == 0 and m["referral_code"]
    assert authed.post("/api/missions/daily_answer/claim").json()["detail"]["code"] == "mission_incomplete"
    authed.post("/api/practice/answers", json={"question_id": q(authed)["id"], "text": ANSWER})
    r = authed.post("/api/missions/daily_answer/claim")
    assert r.status_code == 200 and r.json()["balance"] == 10
    assert authed.post("/api/missions/daily_answer/claim").status_code == 409
    daily = next(x for x in authed.get("/api/missions").json()["missions"] if x["key"] == "daily_answer")
    assert daily["claimed"] and daily["progress"] == 1


def test_referral_flow_and_redeem(client):
    register(client, email="inviter@example.com", name="Ina Viter")
    code = client.get("/api/missions").json()["referral_code"]
    client.post("/api/auth/logout")
    r = client.post("/api/auth/register", json={"name": "Fred Friend", "email": "friend@example.com",
                                                "password": "password123", "ref": code.lower()})
    assert r.status_code == 201
    welcome = client.get("/api/missions").json()["referrals"]
    assert welcome == [{"ref": "welcome", "kind": "welcome", "friend": None, "points": 50, "ready": False, "claimed": False}]
    client.post("/api/practice/answers", json={"question_id": q(client)["id"], "text": ANSWER})
    assert client.post("/api/referrals/claim", json={"ref": "welcome"}).json()["balance"] == 50
    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"email": "inviter@example.com", "password": "password123"})
    refs = client.get("/api/missions").json()["referrals"]
    assert refs[0]["friend"] == "Fred" and refs[0]["ready"]
    assert client.post("/api/referrals/claim", json={"ref": refs[0]["ref"]}).json()["balance"] == 100
    assert client.post("/api/rewards/redeem", json={"percent": 10}).json()["detail"]["code"] == "not_enough_points"
    # top up via the ledger to test redemption
    from app.main import app
    from app.db import get_db
    from app.models import PointsEvent, User
    db = next(app.dependency_overrides[get_db]())
    u = db.query(User).filter_by(email="inviter@example.com").one()
    db.add(PointsEvent(user_id=u.id, kind="mission", ref="test-topup", points=450))
    db.commit()
    red = client.post("/api/rewards/redeem", json={"percent": 10}).json()
    assert red["balance"] == 50 and red["code"].startswith("SMOOTH-")
    co = client.post("/api/billing/checkout", json={"interval": "monthly", "code": red["code"]}).json()
    assert co["discount_percent"] == 10 and co["total"] == round(get_settings().price_monthly * 0.9, 2)


# ---- library ------------------------------------------------------------------------------------

def test_library_filters_detail_and_progress(authed):
    items = authed.get("/api/listen").json()["items"]
    assert len(items) >= 15 and {"story", "audiobook", "podcast", "reader"} <= {i["kind"] for i in items}
    b1 = authed.get("/api/listen", params={"level": ["B1"], "kind": "story"}).json()["items"]
    assert b1 and all(i["level"] == "B1" and i["kind"] == "story" for i in b1)
    d = authed.get(f"/api/listen/{b1[0]['slug']}").json()
    assert d["body"] and d["expressions"] and d["cue_question"]["part"] == 2
    assert authed.post(f"/api/listen/{b1[0]['slug']}/complete").status_code == 204
    assert authed.post(f"/api/listen/{b1[0]['slug']}/complete").status_code == 204  # idempotent
    m = next(x for x in authed.get("/api/missions").json()["missions"] if x["key"] == "daily_listen")
    assert m["progress"] == 1


# ---- community -------------------------------------------------------------------------------------

def _login(client, email):
    client.post("/api/auth/logout")
    client.post("/api/auth/login", json={"email": email, "password": "password123"})


def test_clubs_posts_rooms_partners_and_blocking(client):
    register(client, email="a@example.com", name="Ana Alpha")
    client.patch("/api/account", json={"discoverable": True, "show_band": True, "bio": "Band 6, aiming for 7"})
    client.post("/api/auth/logout")
    register(client, email="b@example.com", name="Ben Beta")

    # suggestions need opt-in
    assert client.get("/api/partners/suggestions").json()["needs_opt_in"] is True
    client.patch("/api/account", json={"discoverable": True})
    sug = client.get("/api/partners/suggestions").json()["items"]
    assert sug[0]["name"] == "Ana A." and "email" not in sug[0]

    # clubs
    clubs = client.get("/api/clubs").json()
    club = clubs[0]
    assert club["is_official"] and not club["is_member"]
    assert client.get(f"/api/clubs/{club['id']}/posts").status_code == 403
    client.post(f"/api/clubs/{club['id']}/join")
    p = client.post(f"/api/clubs/{club['id']}/posts", json={"body": "Hi everyone!"})
    assert p.status_code == 201
    assert client.get(f"/api/clubs/{club['id']}/posts").json()["items"][0]["body"] == "Hi everyone!"

    # partner request -> accept
    rid = client.post("/api/partners/requests", json={"to_user_id": sug[0]["id"], "message": "Practise?"}).json()["request_id"]
    assert client.post("/api/partners/requests", json={"to_user_id": sug[0]["id"]}).status_code == 409
    _login(client, "a@example.com")
    inc = client.get("/api/partners").json()["incoming"]
    assert inc[0]["user"]["name"] == "Ben B."
    assert client.post(f"/api/partners/requests/{rid}/accept").status_code == 204
    ben_id = inc[0]["user"]["id"]
    assert client.get("/api/partners").json()["partners"][0]["user"]["id"] == ben_id

    # partner room with text + voice
    room = client.post("/api/rooms", json={"title": "Part 2 practice", "invite_user_ids": [ben_id]}).json()
    assert room["member_count"] == 2
    msg = client.post(f"/api/rooms/{room['id']}/messages", json={"body": "Ready when you are"}).json()
    assert msg["mine"] and msg["author"]["name"] == "Ana A."
    v = client.post(f"/api/rooms/{room['id']}/voice", data={"duration": "3.2"},
                    files={"audio": ("n.webm", b"\x1aE\xdf\xa3" + b"0" * 3000, "audio/webm")}).json()
    assert v["kind"] == "voice" and client.get(v["audio_url"]).status_code == 200

    # can't invite non-partners; outsider can't read
    assert client.post("/api/rooms", json={"title": "x y z", "invite_user_ids": [9999]}).status_code == 403
    _login(client, "b@example.com")
    assert len(client.get(f"/api/rooms/{room['id']}/messages").json()) >= 3
    with client.websocket_connect(f"/api/ws/rooms/{room['id']}") as ws:
        assert ws.receive_json()["type"] == "presence"
        client.post(f"/api/rooms/{room['id']}/messages", json={"body": "Live now"})  # sync route still reaches the socket
        assert ws.receive_json()["message"]["body"] == "Live now"

    # block hides messages and ends partnership
    client.post("/api/blocks", json={"user_id": sug[0]["id"]})
    assert all(m["author"] is None or m["author"]["name"] != "Ana A." for m in client.get(f"/api/rooms/{room['id']}/messages").json())
    assert client.get("/api/partners").json()["partners"] == []
    assert client.post("/api/reports", json={"target_type": "user", "target_id": sug[0]["id"], "reason": "spam messages"}).status_code == 204


def test_ws_rejects_non_members(client):
    register(client, email="c@example.com")
    import pytest
    from starlette.websockets import WebSocketDisconnect
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/api/ws/rooms/1") as ws:
            ws.receive_json()


def test_dictionary_falls_back_to_datamuse(monkeypatch):
    """Primary source refuses (403) -> Datamuse definitions, IPA, synonyms and antonyms."""
    import asyncio
    import httpx
    from app.services import dictionary as dmod

    def handler(req: httpx.Request):
        if "dictionaryapi.dev" in req.url.host:
            return httpx.Response(403, text="Just a moment...")
        p = dict(req.url.params)
        if "sp" in p:
            return httpx.Response(200, json=[{"word": "decision", "tags": ["n", "ipa_pron:dɪsˈɪʒʌn"],
                                              "defs": ["n\tThe act of deciding.", "v\tTo decide a contest."]}])
        if "rel_syn" in p:
            return httpx.Response(200, json=[{"word": "choice"}])
        return httpx.Response(200, json=[{"word": "indecision"}])

    real = httpx.AsyncClient
    monkeypatch.setattr(dmod.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(handler), **kw))
    dmod._primary_down_until = 0.0
    dmod._client = None
    r = asyncio.run(dmod.fetch_free_dictionary("decision"))
    assert [m["part_of_speech"] for m in r["meanings"]] == ["noun", "verb"]
    assert r["phonetics"][0]["text"] == "/dɪsˈɪʒʌn/"
    assert r["meanings"][0]["synonyms"] == ["choice"] and r["meanings"][0]["antonyms"] == ["indecision"]
    assert dmod._primary_down_until > 0  # primary marked down, skipped next time
    dmod._primary_down_until = 0.0
    dmod._client = None


def test_club_replies_and_reactions(client):
    register(client, email="a@example.com", name="Ana Alpha")
    club = client.get("/api/clubs").json()[0]
    client.post(f"/api/clubs/{club['id']}/join")
    post = client.post(f"/api/clubs/{club['id']}/posts", json={"body": "How do you practise Part 2?"}).json()
    assert client.put(f"/api/posts/{post['id']}/reaction", json={"value": 1}).status_code == 403  # own post
    client.post("/api/auth/logout")
    register(client, email="b@example.com", name="Ben Beta")
    assert client.put(f"/api/posts/{post['id']}/reaction", json={"value": 1}).status_code == 404  # not a member
    client.post(f"/api/clubs/{club['id']}/join")
    assert client.put(f"/api/posts/{post['id']}/reaction", json={"value": 1}).json() == {"likes": 1, "dislikes": 0, "my_reaction": 1}
    assert client.put(f"/api/posts/{post['id']}/reaction", json={"value": -1}).json() == {"likes": 0, "dislikes": 1, "my_reaction": -1}
    assert client.put(f"/api/posts/{post['id']}/reaction", json={"value": 2}).status_code == 422
    reply = client.post(f"/api/clubs/{club['id']}/posts", json={"body": "Timed one-minute notes.", "parent_id": post["id"]})
    assert reply.status_code == 201 and reply.json()["parent_id"] == post["id"]
    # no replies to replies
    assert client.post(f"/api/clubs/{club['id']}/posts", json={"body": "x", "parent_id": reply.json()["id"]}).status_code == 404
    items = client.get(f"/api/clubs/{club['id']}/posts").json()["items"]
    assert len(items) == 1 and items[0]["dislikes"] == 1 and items[0]["replies"][0]["body"] == "Timed one-minute notes."
    _login(client, "a@example.com")
    notes = client.get("/api/notifications").json()
    assert any(n["kind"] == "club_reply" for n in notes["items"])
    assert client.delete(f"/api/posts/{post['id']}").status_code == 204
    assert client.get(f"/api/clubs/{club['id']}/posts").json()["items"] == []
