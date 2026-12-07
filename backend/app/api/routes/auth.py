import logging

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.deps import client_ip, get_current_user
from app.core.ratelimit import limiter
from app.core.security import (DUMMY_HASH, check_reset_token, create_access_token, create_reset_token, hash_password,
                                unusable_password_hash, verify_password)
from app.db import get_db
from app.models import User
from app.schemas import ForgotIn, GoogleIn, LoginIn, RegisterIn, ResetIn, UserOut
from app.services import mailer
from app.services.plans import ensure_referral_code

router = APIRouter(prefix="/auth", tags=["auth"])


def _set_session_cookie(response: Response, user: User) -> None:
    s = get_settings()
    response.set_cookie(
        s.cookie_name, create_access_token(user.id, user.session_version), max_age=s.access_token_minutes * 60,
        httponly=True, secure=s.cookie_secure, samesite="lax", path="/",
    )


log = logging.getLogger("smoothie.auth")


def _grant_admin(user: User) -> None:
    """Accounts listed in ADMIN_EMAILS become admins, once the inbox is proven (Google sign-in or a reset link)."""
    admins = {e.strip().lower() for e in get_settings().admin_emails.split(",") if e.strip()}
    if user.email in admins and user.email_verified:
        user.is_admin = True


def _rate_limit(request: Request) -> None:
    limiter.check(f"auth:{client_ip(request)}", get_settings().auth_rate_per_minute, 60)


def _referral(db: Session, user: User, ref: str | None) -> None:
    if ref:
        inviter = db.scalar(select(User).where(User.referral_code == ref.strip().upper()))
        if inviter:
            user.referred_by_id = inviter.id


def _welcome(db: Session, user: User) -> None:
    """After a new account's first flush: referral code and the inviter's notification."""
    ensure_referral_code(db, user)
    if user.referred_by_id:
        from app.services.notifications import notify
        notify(db, user.referred_by_id, "referral_joined", actor_id=user.id, data={"name": user.name.split(" ")[0]},
               link="/app/missions")


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED,
             dependencies=[Depends(_rate_limit)])
def register(data: RegisterIn, response: Response, db: Session = Depends(get_db)):
    email = data.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, detail={
            "code": "email_taken", "message": "An account with this email already exists.",
            "fields": {"email": "email_taken"}})
    user = User(name=data.name, email=email, password_hash=hash_password(data.password))
    _referral(db, user, data.ref)
    db.add(user)
    db.flush()
    _welcome(db, user)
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


@router.get("/providers")
def providers():
    """What the login page may offer."""
    s = get_settings()
    return {"google_client_id": s.google_client_id or None, "password_reset": _reset_base() is not None}


def _reset_base() -> str | None:
    """Where reset links point. Production needs PUBLIC_BASE_URL: a link built from the request's Host header
    could be pointed at another site by whoever sends the request."""
    s = get_settings()
    if s.is_production:
        return s.public_base_url.rstrip("/") if s.public_base_url and mailer.configured() else None
    return s.public_base_url.rstrip("/")  # development: empty means "the address the request came to"


@router.post("/forgot", status_code=status.HTTP_202_ACCEPTED, dependencies=[Depends(_rate_limit)])
def forgot(data: ForgotIn, request: Request, tasks: BackgroundTasks, db: Session = Depends(get_db)):
    """Always the same answer, so nobody can find out which emails have accounts."""
    email = data.email.lower()
    limiter.check(f"forgot:{email}", 3, 3600)
    base = _reset_base()
    user = db.scalar(select(User).where(User.email == email))
    if user and base is not None:
        link = f"{base or str(request.base_url).rstrip('/')}/reset-password#token={create_reset_token(user.id, user.password_hash)}"
        mins = get_settings().password_reset_minutes
        text = (f"سلام {user.name}،\nبرای انتخاب رمز عبور تازه در اسموتی روی این لینک بزن (تا {mins} دقیقه معتبر است):\n{link}\n\n"
                f"Hi {user.name},\nTo choose a new Smoothie password, open this link (valid for {mins} minutes):\n{link}\n\n"
                "اگر این درخواست از طرف تو نبود، این ایمیل را نادیده بگیر. / If you didn't ask for this, ignore this email.")
        html = "<p>" + text.replace("&", "&amp;").replace("<", "&lt;").replace("\n", "<br>").replace(
            link.replace("&", "&amp;"), f'<a href="{link}">{link}</a>') + "</p>"
        tasks.add_task(mailer.send, user.email, "Smoothie: reset your password / بازیابی رمز عبور", text, html)


@router.post("/reset", response_model=UserOut, dependencies=[Depends(_rate_limit)])
def reset(data: ResetIn, response: Response, db: Session = Depends(get_db)):
    user = check_reset_token(data.token, lambda uid: db.get(User, uid))
    if not user:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail={
            "code": "reset_link_invalid", "message": "This reset link has expired or was already used."})
    user.password_hash = hash_password(data.new_password)
    user.has_password = True
    user.email_verified = True  # the link reached this inbox
    user.session_version += 1  # signs out every other device
    _grant_admin(user)
    db.commit()
    _set_session_cookie(response, user)
    return user


def _verify_google(credential: str) -> dict:
    """The ID token's claims, checked by Google's library (signature, audience, issuer, expiry)."""
    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token
    return id_token.verify_oauth2_token(credential, google_requests.Request(), get_settings().google_client_id)


@router.post("/google", response_model=UserOut, dependencies=[Depends(_rate_limit)])
def google(data: GoogleIn, response: Response, db: Session = Depends(get_db)):
    if not get_settings().google_client_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "not_found", "message": "Google sign-in is off."})
    from google.auth.exceptions import GoogleAuthError
    try:
        claims = _verify_google(data.credential)
    except (ValueError, GoogleAuthError) as e:  # bad token, or Google's keys could not be fetched
        log.info("Rejected Google credential: %s", e)
        claims = None
    if not claims or not claims.get("email_verified") or not claims.get("email") or not claims.get("sub"):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail={
            "code": "google_failed", "message": "Google sign-in didn't work. Please try again."})
    sub, email = str(claims["sub"]), str(claims["email"]).lower()
    user = db.scalar(select(User).where(User.google_sub == sub)) or db.scalar(select(User).where(User.email == email))
    if user is None:
        name = (claims.get("name") or email.split("@")[0]).strip()[:120] or "Learner"
        user = User(name=name, email=email, password_hash=unusable_password_hash(), has_password=False,
                    email_verified=True, google_sub=sub)
        _referral(db, user, data.ref)
        db.add(user)
        db.flush()
        _welcome(db, user)
    elif user.google_sub is None:
        if not user.email_verified:
            # Nobody proved this inbox before, so the password may have been set by someone else who registered
            # this address first. The Gmail owner takes over: that password and its sessions stop working.
            user.password_hash = unusable_password_hash()
            user.has_password = False
            user.session_version += 1
        user.google_sub = sub
        user.email_verified = True
    elif user.google_sub != sub:
        raise HTTPException(status.HTTP_409_CONFLICT, detail={
            "code": "google_mismatch", "message": "This email is linked to a different Google account."})
    _grant_admin(user)
    db.commit()
    db.refresh(user)
    _set_session_cookie(response, user)
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response):
    response.delete_cookie(get_settings().cookie_name, path="/")


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user
