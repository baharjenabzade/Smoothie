from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.ratelimit import limiter
from app.core.security import decode_access_token
from app.db import get_db
from app.models import User


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get(get_settings().cookie_name)
    user_id = decode_access_token(token) if token else None
    user = db.get(User, user_id) if user_id else None
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "not_authenticated", "message": "Please log in to continue."},
        )
    return user


def ai_rate_limit(user: User = Depends(get_current_user)) -> User:
    s = get_settings()
    limiter.check(f"ai:{user.id}", s.ai_rate_per_10_minutes, 600)
    return user


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"
