import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app
from app.services import mailer, monitor
from tests.conftest import register
from tests.test_studio import make_admin

UA = {"user-agent": "Mozilla/5.0 (Android) Chrome/140"}


@pytest.fixture()
def mails(client, monkeypatch):
    """Alert emails go into a list."""
    monkeypatch.setattr(get_settings(), "admin_emails", "owner@example.com")
    sent = []
    monkeypatch.setattr(mailer, "send", lambda to, subject, text, html: sent.append((to, text + html)))
    return sent


def test_visits_count_people_and_pages_but_not_bots_or_ids(client):
    for path in ("/", "/app/stories/12", "/app/stories/99", "/reset-password?token=SECRET", "/<b>"):
        assert client.post("/api/pulse/visit", json={"path": path, "referrer": "www.google.com"}, headers=UA).status_code == 204
    client.post("/api/pulse/visit", json={"path": "/"}, headers={"user-agent": "Mozilla/5.0 Other phone"})
    client.post("/api/pulse/visit", json={"path": "/"}, headers={"user-agent": "Googlebot/2.1"})
    assert client.get("/api/studio/stats").status_code == 401
    make_admin(client)
    s = client.get("/api/studio/stats").json()
    assert s["today"] == {"visitors": 2, "views": 6, "signups": 1} and s["days"][0]["visitors"] == 2
    assert {p["name"]: p["count"] for p in s["pages"]} == {"/": 2, "/app/stories": 2, "/reset-password": 1, "other": 1}
    assert s["referrers"] == [{"name": "www.google.com", "count": 5}]


def test_a_crash_is_saved_and_emailed_once_without_private_data(client, mails, monkeypatch):
    private = " ".join(["private", "answer"])  # a value, as in a real message: tracebacks do quote source lines

    def boom(*a, **k):
        raise ValueError(private)
    monkeypatch.setattr("app.api.routes.studio.monitor.stats", boom)
    make_admin(client)
    quiet = TestClient(app, raise_server_exceptions=False, cookies=client.cookies)
    for _ in range(2):
        r = quiet.get("/api/studio/stats")
        assert r.status_code == 500 and r.json()["detail"]["code"] == "error"
    assert [to for to, _ in mails] == ["owner@example.com"]
    monkeypatch.undo()
    e = client.get("/api/studio/stats").json()["errors"]
    assert len(e) == 1 and e[0]["count"] == 2 and e[0]["title"].startswith("ValueError in ") and e[0]["path"] == "GET /studio/stats"
    assert private not in str(e) + str(mails)
    assert client.post(f"/api/studio/errors/{e[0]['id']}/fixed").status_code == 204
    assert client.get("/api/studio/stats").json()["errors"] == []


def test_browser_errors_group_and_their_text_is_never_emailed(client, mails):
    for i in (1, 2):
        client.post("/api/pulse/error", json={"message": f"Cannot read x of item {i}", "path": "/app/stories/5",
                                              "stack": "at https://site/reset-password?token=SECRET:1:2"})
    register(client, email="s@example.com")
    assert client.get("/api/studio/stats").status_code == 403
    client.post("/api/auth/logout")
    make_admin(client)
    e = client.get("/api/studio/stats").json()["errors"]
    assert len(e) == 1 and e[0]["count"] == 2 and e[0]["path"] == "/app/stories" and "SECRET" not in str(e)
    assert len(mails) == 1 and "Cannot read" not in mails[0][1]


def test_alert_still_goes_out_when_the_database_is_down(client, mails, monkeypatch):
    def down():
        raise RuntimeError("no database")
    monkeypatch.setattr(monitor, "SessionLocal", down)
    monitor.report("server", "OperationalError in db.py")
    assert len(mails) == 1
