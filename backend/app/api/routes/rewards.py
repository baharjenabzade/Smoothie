"""Plans (Free/Premium), missions, points, referrals and discount codes."""
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import get_current_user
from app.db import get_db
from app.models import DiscountCode, Payment, User
from app.services import missions as ms
from app.services import mock
from app.services.payments import PaymentError, get_gateway
from app.services.plans import ensure_referral_code, is_premium, limits, periods, plan_summary
from app.services.notifications import notify

router = APIRouter(tags=["rewards"])


@router.get("/plans")
def public_plans():
    """Public: prices and the free-plan limits, for the pricing section."""
    s = get_settings()
    return {"currency": s.price_currency, "periods": periods(),
            "free_limits": limits(), "payments_connected": get_gateway() is not None}


@router.get("/billing")
def billing(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return plan_summary(db, user)


class CheckoutIn(BaseModel):
    months: Literal[1, 3, 6, 9, 12]
    code: str | None = Field(default=None, max_length=24)


def _quote(db: Session, user: User, months: int, code: str | None) -> tuple[float, int, float, DiscountCode | None]:
    """(price, discount percent, total, the discount code) for one Premium purchase."""
    price = next(p["price"] for p in periods() if p["months"] == months)
    c = None
    if code:
        c = db.scalar(select(DiscountCode).where(DiscountCode.code == code.strip().upper()))
        exp = c.expires_at if c and c.expires_at.tzinfo else (c.expires_at.replace(tzinfo=timezone.utc) if c else None)
        if not c or c.user_id != user.id or c.used_at is not None or exp < datetime.now(timezone.utc):
            raise HTTPException(400, detail={"code": "invalid_code", "message": "This code isn't valid.",
                                             "fields": {"code": "invalid_code"}})
    percent = c.percent if c else 0
    return price, percent, round(price * (100 - percent) / 100, 2), c


@router.post("/billing/checkout")
def checkout(data: CheckoutIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Prices the purchase (with an optional points discount code), before paying."""
    s = get_settings()
    price, percent, total, _ = _quote(db, user, data.months, data.code)
    connected = get_gateway() is not None
    return {"months": data.months, "currency": s.price_currency, "price": price, "discount_percent": percent,
            "total": total, "payments_connected": connected, "provider": s.payments_provider if connected else None,
            "status": "ready" if connected else "payments_not_connected"}


@router.post("/billing/pay")
async def pay(data: CheckoutIn, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db),
              gateway=Depends(get_gateway)):
    _, _, total, code = _quote(db, user, data.months, data.code)
    return {"redirect_url": await start_payment(
        db, user, gateway, request, amount=int(round(total)), interval=str(data.months), discount_code_id=code.id if code else None,
        description=f"Smoothie Premium ({data.months} month{'s' if data.months > 1 else ''})")}


async def start_payment(db: Session, user: User, gateway, request: Request, *, amount: int, interval: str, description: str,
                        discount_code_id: int | None = None, slot_id: int | None = None) -> str:
    """Registers a payment with the gateway and returns the gateway page to send the learner to."""
    if gateway is None:
        raise HTTPException(503, detail={"code": "payments_not_connected", "message": "Payments aren't set up yet.",
                                         "retryable": False})
    s = get_settings()
    base = (s.public_base_url or str(request.base_url)).rstrip("/")
    db.commit()  # don't hold the connection while the gateway answers
    try:
        authority, url = await gateway.request(
            amount=amount, currency=s.price_currency, callback_url=f"{base}/api/billing/{gateway.name}/callback",
            description=description, email=user.email)
    except PaymentError as e:
        raise HTTPException(502, detail={"code": e.code, "message": e.message})
    db.add(Payment(user_id=user.id, provider=gateway.name, interval=interval, amount=amount,
                   currency=s.price_currency, discount_code_id=discount_code_id, slot_id=slot_id, authority=authority))
    db.commit()
    return url


def _months(p: Payment) -> int:
    """Payments from before the 1-12 month packages say "monthly" or "yearly"."""
    return {"monthly": 1, "yearly": 12}.get(p.interval) or int(p.interval)


def grant_premium(user: User, months: int) -> None:
    """Adds the months of Premium that were bought, on top of any Premium time still left."""
    now = datetime.now(timezone.utc)
    until = user.premium_until.replace(tzinfo=timezone.utc) if user.premium_until and user.premium_until.tzinfo is None else user.premium_until
    start = until if is_premium(user) and until and until > now else now
    user.plan = "premium"
    user.premium_until = start + timedelta(days=round(months * 365 / 12))  # 30, 91, 182, 274, 365


@router.get("/billing/zarinpal/callback", include_in_schema=False)
async def zarinpal_callback(Authority: str = Query("", max_length=64), Status: str = Query("", max_length=8),
                            db: Session = Depends(get_db), gateway=Depends(get_gateway)):
    """Where Zarinpal sends the learner back. The payment counts only if our server-side verify succeeds."""
    p = db.scalar(select(Payment).where(Payment.authority == Authority, Payment.provider == "zarinpal")) if Authority else None
    if p is None or gateway is None:
        return RedirectResponse("/app/plans?payment=failed", status_code=303)
    page = "/app/mock" if p.interval == "mock" else "/app/plans"
    if p.status == "paid":
        return RedirectResponse(f"{page}?payment=success", status_code=303)
    if Status != "OK":
        p.status = "cancelled"
        db.commit()
        return RedirectResponse(f"{page}?payment=cancelled", status_code=303)
    amount, currency, payment_id = p.amount, p.currency, p.id
    db.commit()
    try:
        v = await gateway.verify(authority=Authority, amount=amount, currency=currency)
    except PaymentError:
        return RedirectResponse(f"{page}?payment=pending", status_code=303)  # stays pending; the next return retries
    # one UPDATE, so of two parallel callbacks only one hands over what was bought
    won = db.execute(update(Payment).where(Payment.id == payment_id, Payment.status != "paid").values(
        **({"status": "paid", "ref_id": v.ref_id, "card_pan": v.card_pan, "paid_at": datetime.now(timezone.utc)} if v.ok
           else {"status": "failed"}))).rowcount
    if not (won and v.ok):
        db.commit()
        return RedirectResponse(f"{page}?payment={'failed' if won else 'success'}", status_code=303)
    p = db.get(Payment, payment_id)
    db.refresh(p)
    if p.interval == "mock":
        mock.settle(db, p)
        db.commit()
        return RedirectResponse(f"{page}?payment=success", status_code=303)
    user = db.get(User, p.user_id)
    grant_premium(user, _months(p))
    notify(db, user.id, "premium", data={"months": _months(p),
                                         "until": user.premium_until.isoformat() if user.premium_until else None},
           link="/app/plans")
    if p.discount_code_id:
        c = db.get(DiscountCode, p.discount_code_id)
        if c and c.used_at is None:
            c.used_at = datetime.now(timezone.utc)
    db.commit()
    return RedirectResponse("/app/plans?payment=success", status_code=303)


@router.get("/billing/payments")
def my_payments(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The learner's own Premium payments, newest first (receipt details for support)."""
    rows = db.scalars(select(Payment).where(Payment.user_id == user.id, Payment.status == "paid", Payment.interval != "mock")
                      .order_by(Payment.paid_at.desc()).limit(50))
    return [{"id": p.id, "months": _months(p), "amount": p.amount, "currency": p.currency, "ref_id": p.ref_id,
             "paid_at": p.paid_at} for p in rows]


@router.get("/missions")
def missions(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    code = ensure_referral_code(db, user)
    db.commit()
    return {**ms.overview(db, user), "referral_code": code}


@router.post("/missions/{key}/claim")
def claim(key: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pts = ms.claim_mission(db, user, key)
    return {"points": pts, "balance": ms.balance(db, user)}


class RefIn(BaseModel):
    ref: str = Field(max_length=60)


@router.post("/referrals/claim")
def claim_referral(data: RefIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pts = ms.claim_referral(db, user, data.ref)
    return {"points": pts, "balance": ms.balance(db, user)}


class RedeemIn(BaseModel):
    percent: int


@router.post("/rewards/redeem")
def redeem(data: RedeemIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = ms.redeem(db, user, data.percent)
    return {"code": c.code, "percent": c.percent, "expires_at": c.expires_at, "balance": ms.balance(db, user)}


class CreditsIn(BaseModel):
    credits: int


@router.post("/rewards/credits")
def redeem_credits(data: CreditsIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    total = ms.redeem_credits(db, user, data.credits)
    return {"ai_credits": total, "balance": ms.balance(db, user)}
