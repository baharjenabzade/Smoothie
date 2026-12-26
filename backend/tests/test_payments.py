"""Zarinpal payments: Premium only after server-side verification of the exact amount; idempotent callbacks."""
import pytest

from app.main import app
from app.services.payments import PaymentError, Verified, get_gateway
from tests.conftest import register


class FakeZarinpal:
    name = "zarinpal"

    def __init__(self):
        self.requests, self.verifies, self.pay_ok, self.down = [], [], True, False

    async def request(self, **kw):
        if self.down:
            raise PaymentError("gateway_unavailable", "down")
        self.requests.append(kw)
        return f"A{len(self.requests):035d}", f"https://sandbox.zarinpal.com/pg/StartPay/A{len(self.requests):035d}"

    async def verify(self, **kw):
        self.verifies.append(kw)
        return Verified(self.pay_ok, ref_id="123456", card_pan="6037-99**-****-1234")


@pytest.fixture()
def gw():
    g = FakeZarinpal()
    app.dependency_overrides[get_gateway] = lambda: g
    yield g
    app.dependency_overrides.pop(get_gateway, None)


def _start(client, months=1, code=None):
    r = client.post("/api/billing/pay", json={"months": months, "code": code})
    assert r.status_code == 200, r.text
    return r.json()["redirect_url"].rsplit("/", 1)[-1]


def test_successful_payment_grants_premium_once(client, gw):
    register(client)
    authority = _start(client)
    assert gw.requests[0]["amount"] == 99000 and gw.requests[0]["currency"] == "IRT"
    assert gw.requests[0]["callback_url"].endswith("/api/billing/zarinpal/callback")

    r = client.get(f"/api/billing/zarinpal/callback?Authority={authority}&Status=OK", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/app/plans?payment=success"
    assert gw.verifies[0] == {"authority": authority, "amount": 99000, "currency": "IRT"}
    b = client.get("/api/billing").json()
    assert b["plan"] == "premium" and b["premium_until"]
    first_until = b["premium_until"]

    # the same return link again changes nothing and calls the gateway no more
    client.get(f"/api/billing/zarinpal/callback?Authority={authority}&Status=OK", follow_redirects=False)
    assert len(gw.verifies) == 1 and client.get("/api/billing").json()["premium_until"] == first_until
    assert client.get("/api/billing/payments").json()[0]["ref_id"] == "123456"


def test_cancelled_failed_and_unknown_payments_grant_nothing(client, gw):
    register(client)
    a = _start(client)
    r = client.get(f"/api/billing/zarinpal/callback?Authority={a}&Status=NOK", follow_redirects=False)
    assert r.headers["location"] == "/app/plans?payment=cancelled" and gw.verifies == []
    gw.pay_ok = False
    b = _start(client)
    r = client.get(f"/api/billing/zarinpal/callback?Authority={b}&Status=OK", follow_redirects=False)
    assert r.headers["location"] == "/app/plans?payment=failed"
    r = client.get("/api/billing/zarinpal/callback?Authority=FORGED&Status=OK", follow_redirects=False)
    assert r.headers["location"] == "/app/plans?payment=failed"
    assert client.get("/api/billing").json()["plan"] == "free"


def test_discount_code_lowers_amount_and_is_used_up(client, gw):
    from app.db import get_db
    from app.models import PointsEvent, User
    register(client)
    db = next(app.dependency_overrides[get_db]())
    u = db.query(User).one()
    db.add(PointsEvent(user_id=u.id, kind="mission", ref="test", points=1000))
    db.commit()
    code = client.post("/api/rewards/redeem", json={"percent": 20}).json()["code"]
    a = _start(client, 12, code)
    assert gw.requests[0]["amount"] == 632000  # 790,000 - 20%
    client.get(f"/api/billing/zarinpal/callback?Authority={a}&Status=OK", follow_redirects=False)
    r = client.post("/api/billing/pay", json={"months": 12, "code": code})
    assert r.status_code == 400 and r.json()["detail"]["code"] == "invalid_code"


def test_pay_without_gateway_or_when_gateway_is_down(client, gw):
    register(client)
    gw.down = True
    r = client.post("/api/billing/pay", json={"months": 1})
    assert r.status_code == 502 and r.json()["detail"]["code"] == "gateway_unavailable"
    app.dependency_overrides[get_gateway] = lambda: None
    r = client.post("/api/billing/pay", json={"months": 1})
    assert r.status_code == 503 and r.json()["detail"]["code"] == "payments_not_connected"


def test_longer_packages_cost_less_per_month_and_give_their_months(client, gw):
    from datetime import datetime, timezone
    register(client)
    ps = client.get("/api/billing").json()["prices"]["periods"]
    assert [p["months"] for p in ps] == [1, 3, 6, 9, 12]
    per_month = [p["price"] / p["months"] for p in ps]
    assert per_month == sorted(per_month, reverse=True) and len(set(per_month)) == 5
    total = 0
    for p, days in zip(ps, (30, 91, 182, 274, 365)):
        a = _start(client, p["months"])
        assert gw.requests[-1]["amount"] == p["price"]
        client.get(f"/api/billing/zarinpal/callback?Authority={a}&Status=OK", follow_redirects=False)
        total += days  # each one is added after the time still left
        until = datetime.fromisoformat(client.get("/api/billing").json()["premium_until"])
        until = until if until.tzinfo else until.replace(tzinfo=timezone.utc)
        assert (until - datetime.now(timezone.utc)).days in (total - 1, total)
    assert client.post("/api/billing/pay", json={"months": 2}).status_code == 422


def test_payment_started_before_the_packages_still_counts(client, gw):
    from app.db import get_db
    from app.models import Payment
    register(client)
    a = _start(client)
    db = next(app.dependency_overrides[get_db]())
    db.query(Payment).update({"interval": "yearly"})
    db.commit()
    client.get(f"/api/billing/zarinpal/callback?Authority={a}&Status=OK", follow_redirects=False)
    assert client.get("/api/billing/payments").json()[0]["months"] == 12
