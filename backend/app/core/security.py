from datetime import datetime, timedelta, timezone

import jwt
from pwdlib import PasswordHash

from app.core.config import get_settings

_hasher = PasswordHash.recommended()  # Argon2id


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _hasher.verify(password, password_hash)
    except Exception:
        return False


def create_access_token(user_id: int, session_version: int = 0) -> str:
    s = get_settings()
    now = datetime.now(timezone.utc)
    # "sv" ties the token to the user's session version: bumping it (password change) signs every device out
    payload = {"sub": str(user_id), "sv": session_version, "iat": now, "exp": now + timedelta(minutes=s.access_token_minutes)}
    return jwt.encode(payload, s.jwt_secret, algorithm=s.jwt_algorithm)


def decode_access_token(token: str) -> tuple[int, int] | None:
    """(user id, session version), or None for a bad or expired token."""
    s = get_settings()
    try:
        payload = jwt.decode(token, s.jwt_secret, algorithms=[s.jwt_algorithm])
        return int(payload["sub"]), int(payload.get("sv", 0))
    except (jwt.PyJWTError, KeyError, ValueError, TypeError):
        return None


# A real hash of a throwaway password, so a login for an unknown email takes as long as a wrong password
# and response time can't reveal which emails have accounts.
DUMMY_HASH = _hasher.hash("timing-equaliser-not-a-password")
