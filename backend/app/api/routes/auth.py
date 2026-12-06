from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import client_ip, get_current_user
from app.core.ratelimit import limiter
from app.core.security import DUMMY_HASH, create_access_token, hash_password, verify_password
from app.db import get_db
from app.models import User
from app.schemas import LoginIn, RegisterIn, UserOut
from app.services.plans import ensure_referral_code

router = APIRouter(prefix="/auth", tags=["auth"])


def _set_session_cookie(response: Response, user: User) -> None:
    s = get_settings()
    response.set_cookie(
        s.cookie_name, create_access_token(user.id, user.session_version), max_age=s.access_token_minutes * 60,
        httponly=True, secure=s.cookie_secure, samesite="lax", path="/",
    )


def _grant_admin(user: User) -> None:
    """Accounts listed in ADMIN_EMAILS become admins. No email verification exists, so register these first."""
    admins = {e.strip().lower() for e in get_settings().admin_emails.split(",") if e.strip()}
    if user.email in admins:
        user.is_admin = True


def _rate_limit(request: Request) -> None:
    limiter.check(f"auth:{client_ip(request)}", get_settings().auth_rate_per_minute, 60)


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_rate_limit)])
def register(data: RegisterIn, response: Response, db: Session = Depends(get_db)):
    email = data.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, detail={
            "code": "email_taken", "message": "An account with this email already exists.",
            "fields": {"email": "email_taken"}})
    user = User(name=data.name, email=email, password_hash=hash_password(data.password))
    if data.ref:
        inviter = db.scalar(select(User).where(User.referral_code == data.ref.strip().upper()))
        if inviter:
            user.referred_by_id = inviter.id
    _grant_admin(user)
    db.add(user)
    db.flush()
    ensure_referral_code(db, user)
    if user.referred_by_id:
        from app.services.notifications import notify
        notify(db, user.referred_by_id, "referral_joined", actor_id=user.id, data={"name": data.name.split(" ")[0]}, link="/app/missions")
    db.commit()
    db.refresh(user)
    _set_session_cookie(response, user)
    return user


@router.post("/login", response_model=UserOut, dependencies=[Depends(_rate_limit)])
def login(data: LoginIn, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if not user:
        verify_password(data.password, DUMMY_HASH)  # same work as a wrong password, so timing reveals nothing
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail={
            "code": "invalid_credentials", "message": "Email or password is incorrect."})
    if not user.is_admin:
        _grant_admin(user)
        db.commit()
    _set_session_cookie(response, user)
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response):
    response.delete_cookie(get_settings().cookie_name, path="/")


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user
