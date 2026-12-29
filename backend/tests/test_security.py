"""Security and privacy guarantees: revoked sessions, voice notes really deleted, no email enumeration by status."""
import shutil

from app.core.config import get_settings
from app.services import community
from tests.conftest import register


def test_password_change_signs_out_other_devices(client):
    register(client, email="a@example.com", password="password123")
    old_cookie = client.cookies.get(get_settings().cookie_name)
    r = client.post("/api/account/password", json={"current_password": "password123", "new_password": "newpassword456"})
    assert r.status_code == 204
    assert client.get("/api/auth/me").status_code == 200          # this device got a fresh cookie
    # another device still holding the old cookie
    client.cookies.clear()
    assert client.get("/api/auth/me", headers={"cookie": f"{get_settings().cookie_name}={old_cookie}"}).status_code == 401


def test_account_deletion_removes_voice_notes_from_disk(client, tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), "upload_dir", tmp_path)
    register(client, email="a@example.com")
    club = client.get("/api/clubs").json()[0]
    client.post(f"/api/clubs/{club['id']}/join")
    room = client.post("/api/rooms", json={"title": "Practice room", "club_id": club["id"]}).json()
    r = client.post(f"/api/rooms/{room['id']}/voice", data={"duration": "3"},
                    files={"audio": ("n.webm", b"\x1a\x45\xdf\xa3" + b"0" * 4000, "audio/webm")})
    assert r.status_code == 201
    files = list((tmp_path / "voice").iterdir())
    assert len(files) == 1
    assert client.post("/api/account/delete", json={"password": "password123"}).status_code == 204
    assert list((tmp_path / "voice").iterdir()) == []


def _voice_note(client, tmp_path, monkeypatch, size=4000):
    monkeypatch.setattr(get_settings(), "upload_dir", tmp_path)
    register(client, email="a@example.com")
    club = client.get("/api/clubs").json()[0]
    client.post(f"/api/clubs/{club['id']}/join")
    room = client.post("/api/rooms", json={"title": "Practice room", "club_id": club["id"]}).json()
    return lambda fill: client.post(f"/api/rooms/{room['id']}/voice", data={"duration": "3"},
                                    files={"audio": ("n.webm", fill * size, "audio/webm")}).json()["audio_url"]


def test_voice_notes_survive_an_emptied_disk(client, tmp_path, monkeypatch):
    url = _voice_note(client, tmp_path, monkeypatch)(b"a")
    shutil.rmtree(tmp_path / "voice")  # what a restart does on the free host
    assert client.get(url).content == b"a" * 4000
    part = client.get(url, headers={"range": "bytes=0-9"})  # iPhones only play audio served in parts
    assert part.status_code == 206 and part.content == b"a" * 10


def test_oldest_recordings_make_room_for_new_ones(client, tmp_path, monkeypatch):
    monkeypatch.setattr(community, "VOICE_KEEP_BYTES", 9000)
    send = _voice_note(client, tmp_path, monkeypatch)
    urls = [send(fill) for fill in (b"a", b"b", b"c")]
    shutil.rmtree(tmp_path / "voice")
    assert [client.get(u).status_code for u in urls] == [404, 200, 200]


def test_unknown_email_and_wrong_password_look_the_same(client):
    register(client, email="a@example.com")
    client.post("/api/auth/logout")
    a = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "password123"})
    b = client.post("/api/auth/login", json={"email": "a@example.com", "password": "wrongpass999"})
    assert a.status_code == b.status_code == 401 and a.json() == b.json()


def test_avatar_must_be_a_built_in_key(client):
    register(client)
    assert client.patch("/api/account", json={"avatar": "a11"}).json()["avatar"] == "a11"
    assert client.patch("/api/account", json={"avatar": "a12"}).status_code == 422
    assert client.patch("/api/account", json={"avatar": "https://evil.example/x.png"}).status_code == 422
    assert client.patch("/api/account", json={"avatar": ""}).json()["avatar"] == ""
