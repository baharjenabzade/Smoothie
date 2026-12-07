import re

import pytest

from app.api.routes import auth
from app.core.config import get_settings
from app.services import mailer
from tests.conftest import register

GOOGLE = {"sub": "google-123", "email": "gmail.user@example.com", "email_verified": True, "name": "Gee Mail"}


@pytest.fixture
def sent(monkeypatch):
    box = []
    monkeypatch.setattr(mailer, "send", lambda to, subject, text, html: box.append((to, text)))
    return box


def _token(text: str) -> str:
    return re.search(r"#token=(\S+)", text).group(1)


def test_forgot_password_gives_the_same_answer_and_mails_only_real_accounts(client, sent):
    register(client, email="me@example.com")
    client.cookies.clear()
    assert client.post("/api/auth/forgot", json={"email": "nobody@example.com"}).status_code == 202
    assert client.post("/api/auth/forgot", json={"email": "Me@Example.com"}).status_code == 202
    assert [to for to, _ in sent] == ["me@example.com"]
    assert "/reset-password#token=" in sent[0][1]


def test_reset_link_sets_a_new_password_once(client, sent):
    register(client, email="me@example.com")
    old_cookie = client.cookies.get(get_settings().cookie_name)
    client.cookies.clear()
    client.post("/api/auth/forgot", json={"email": "me@example.com"})
    token = _token(sent[0][1])
    assert client.post("/api/auth/reset", json={"token": token, "new_password": "short"}).status_code == 422
    r = client.post("/api/auth/reset", json={"token": token, "new_password": "brand-new-pass"})
    assert r.status_code == 200 and r.json()["email"] == "me@example.com"
    # single use: the password changed, so the same link is dead
    assert client.post("/api/auth/reset", json={"token": token, "new_password": "another-pass1"}).status_code == 400
    assert client.post("/api/auth/reset", json={"token": "x" * 40, "new_password": "another-pass1"}).status_code == 400
    # the old session was signed out; the new password works, the old one doesn't
    client.cookies.clear()
    client.cookies.set(get_settings().cookie_name, old_cookie)
    assert client.get("/api/auth/me").status_code == 401
    client.cookies.clear()
    assert client.post("/api/auth/login", json={"email": "me@example.com", "password": "password123"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "me@example.com", "password": "brand-new-pass"}).status_code == 200


def test_reset_is_off_in_production_without_a_fixed_site_address(client, sent, monkeypatch):
    register(client, email="me@example.com")
    monkeypatch.setattr(get_settings(), "environment", "production")
    assert client.get("/api/auth/providers").json()["password_reset"] is False
    client.post("/api/auth/forgot", json={"email": "me@example.com"})
    assert sent == []  # a link built from the Host header could point anywhere


def test_google_sign_in_creates_then_reuses_the_account(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "google_client_id", "cid")
    monkeypatch.setattr(auth, "_verify_google", lambda c: dict(GOOGLE))
    assert client.get("/api/auth/providers").json()["google_client_id"] == "cid"
    u = client.post("/api/auth/google", json={"credential": "t" * 20}).json()
    assert u["email"] == "gmail.user@example.com" and u["name"] == "Gee Mail" and u["has_password"] is False
    client.cookies.clear()
    assert client.post("/api/auth/google", json={"credential": "t" * 20}).json()["id"] == u["id"]
    # a Google-only account can set a first password and delete itself without one
    assert client.post("/api/account/password", json={"new_password": "first-password"}).status_code == 204
    assert client.get("/api/auth/me").json()["has_password"] is True


def test_google_takes_over_an_unproven_password_account(client, monkeypatch):
    # someone registered the Gmail address first, with their own password
    register(client, email="gmail.user@example.com", password="squatter-pass")
    squatter = client.cookies.get(get_settings().cookie_name)
    client.cookies.clear()
    monkeypatch.setattr(get_settings(), "google_client_id", "cid")
    monkeypatch.setattr(auth, "_verify_google", lambda c: dict(GOOGLE))
    assert client.post("/api/auth/google", json={"credential": "t" * 20}).status_code == 200
    client.cookies.clear()
    assert client.post("/api/auth/login", json={"email": "gmail.user@example.com", "password": "squatter-pass"}).status_code == 401
    client.cookies.set(get_settings().cookie_name, squatter)
    assert client.get("/api/auth/me").status_code == 401


def test_google_rejects_bad_or_unverified_tokens(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "google_client_id", "")  # a local .env may set one
    assert client.post("/api/auth/google", json={"credential": "t" * 20}).status_code == 404  # not configured
    monkeypatch.setattr(get_settings(), "google_client_id", "cid")

    def bad(c):
        raise ValueError("Token used too late")
    monkeypatch.setattr(auth, "_verify_google", bad)
    assert client.post("/api/auth/google", json={"credential": "t" * 20}).status_code == 401
    monkeypatch.setattr(auth, "_verify_google", lambda c: {**GOOGLE, "email_verified": False})
    assert client.post("/api/auth/google", json={"credential": "t" * 20}).status_code == 401


def test_mailer_posts_to_the_apps_script_relay(monkeypatch):
    import httpx
    calls = []

    class Resp:
        text = "ok"

        def raise_for_status(self):
            pass

    monkeypatch.setattr(httpx, "post", lambda url, **kw: calls.append((url, kw)) or Resp())
    s = get_settings()
    monkeypatch.setattr(s, "mail_relay_url", "https://script.google.com/macros/s/abc/exec")
    monkeypatch.setattr(s, "mail_relay_secret", "short")
    assert not mailer.configured()  # a weak secret counts as not set up
    monkeypatch.setattr(s, "mail_relay_secret", "s" * 32)
    mailer.send("me@example.com", "Smoothie: reset", "text", "<p>html</p>")
    url, kw = calls[0]
    assert url.endswith("/exec") and kw["follow_redirects"] is True
    assert kw["json"]["secret"] == "s" * 32 and kw["json"]["to"] == "me@example.com"
