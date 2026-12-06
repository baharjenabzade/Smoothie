"""Payment gateways. Zarinpal now; the Gateway shape is what a Stripe gateway will implement later.

Flow: request() registers the payment and returns the gateway page to send the learner to. The gateway sends the
learner back to our callback, where verify() asks the gateway, server to server, whether that exact amount was paid.
Premium is granted only after verify() succeeds.
"""
from dataclasses import dataclass

import httpx

from app.core.config import get_settings


class PaymentError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code, self.message = code, message


@dataclass
class Verified:
    ok: bool
    ref_id: str = ""
    card_pan: str = ""
    already: bool = False  # the gateway had verified this payment before (a repeated callback)


class Zarinpal:
    name = "zarinpal"

    def __init__(self, merchant_id: str, sandbox: bool):
        self.merchant_id = merchant_id
        host = "sandbox.zarinpal.com" if sandbox else "payment.zarinpal.com"
        self.api = f"https://{host}/pg/v4/payment"
        self.start = f"https://{host}/pg/StartPay/"

    async def _post(self, path: str, body: dict) -> dict:
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                r = await client.post(f"{self.api}/{path}", json=body, headers={"accept": "application/json"})
            return r.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise PaymentError("gateway_unavailable", "The payment gateway didn't respond. Try again.") from exc

    async def request(self, *, amount: int, currency: str, description: str, callback_url: str, email: str) -> tuple[str, str]:
        """Returns (authority, page to send the learner to)."""
        j = await self._post("request.json", {
            "merchant_id": self.merchant_id, "amount": amount, "currency": currency,
            "description": description, "callback_url": callback_url, "metadata": {"email": email}})
        data = j.get("data") or {}
        if data.get("code") != 100 or not data.get("authority"):
            raise PaymentError("gateway_refused", "The payment gateway refused the request. Try again later.")
        return data["authority"], self.start + data["authority"]

    async def verify(self, *, authority: str, amount: int, currency: str) -> Verified:
        j = await self._post("verify.json", {"merchant_id": self.merchant_id, "amount": amount,
                                             "currency": currency, "authority": authority})
        data = j.get("data") or {}
        code = data.get("code")
        if code in (100, 101):  # 101: already verified earlier
            return Verified(True, str(data.get("ref_id", "")), str(data.get("card_pan", "")), already=code == 101)
        return Verified(False)


def get_gateway():
    """FastAPI dependency (tests replace it). None when payments aren't set up on this server."""
    s = get_settings()
    if s.payments_provider == "zarinpal" and s.zarinpal_merchant_id:
        return Zarinpal(s.zarinpal_merchant_id, s.zarinpal_sandbox)
    return None
