"""Plans (Free/Premium), missions, points, referrals and discount codes."""
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import get_current_user
from app.db import get_db
from app.models import DiscountCode, User
from app.services import missions as ms
from app.services.plans import ensure_referral_code, limits, plan_summary

router = APIRouter(tags=["rewards"])


@router.get("/plans")
def public_plans():
    """Public: prices and the free-plan limits, for the pricing section."""
    s = get_settings()
    return {"currency": s.price_currency, "monthly": s.price_monthly, "yearly": s.price_yearly,
            "free_limits": limits(), "payments_connected": s.payments_provider != "none"}


@router.get("/billing")
def billing(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return plan_summary(db, user)


class CheckoutIn(BaseModel):
    interval: Literal["monthly", "yearly"]
    code: str | None = Field(default=None, max_length=24)


@router.post("/billing/checkout")
def checkout(data: CheckoutIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Prices the purchase (with an optional points discount code). Real payment is not connected yet."""
    s = get_settings()
    price = s.price_monthly if data.interval == "monthly" else s.price_yearly
    percent = 0
    if data.code:
        c = db.scalar(select(DiscountCode).where(DiscountCode.code == data.code.strip().upper()))
        exp = c.expires_at if c and c.expires_at.tzinfo else (c.expires_at.replace(tzinfo=timezone.utc) if c else None)
        if not c or c.user_id != user.id or c.used_at is not None or exp < datetime.now(timezone.utc):
            raise HTTPException(400, detail={"code": "invalid_code", "message": "This code isn't valid.",
                                             "fields": {"code": "invalid_code"}})
        percent = c.percent
    total = round(price * (100 - percent) / 100, 2)
    return {"interval": data.interval, "currency": s.price_currency, "price": price, "discount_percent": percent,
            "total": total, "payments_connected": s.payments_provider != "none",
            "status": "ready" if s.payments_provider != "none" else "payments_not_connected"}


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
