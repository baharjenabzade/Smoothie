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


def _password_fingerprint(password_hash: str) -> str:
    import hashlib
    return hashlib.sha256(password_hash.encode()).hexdigest()[:16]


def create_reset_token(user_id: int, password_hash: str) -> str:
    """A signed, short-lived reset link token. It stops working once the password changes (single use)."""
    s = get_settings()
    now = datetime.now(timezone.utc)
    payload = {"sub": str(user_id), "purpose": "pw_reset", "fp": _password_fingerprint(password_hash),
               "iat": now, "exp": now + timedelta(minutes=s.password_reset_minutes)}
    return jwt.encode(payload, s.jwt_secret, algorithm=s.jwt_algorithm)


def check_reset_token(token: str, user_lookup) -> object | None:
    """The user the token belongs to, or None when it is bad, expired, or already used."""
    s = get_settings()
    try:
        payload = jwt.decode(token, s.jwt_secret, algorithms=[s.jwt_algorithm])
        if payload.get("purpose") != "pw_reset":
            return None
        user = user_lookup(int(payload["sub"]))
    except (jwt.PyJWTError, KeyError, ValueError, TypeError):
        return None
    if not user or payload.get("fp") != _password_fingerprint(user.password_hash):
        return None
    return user


def unusable_password_hash() -> str:
    """For accounts that sign in with Google only: a hash of a random secret nobody knows."""
    import secrets
    return _hasher.hash(secrets.token_urlsafe(32))


# A real hash of a throwaway password, so a login for an unknown email takes as long as a wrong password
# and response time can't reveal which emails have accounts.
DUMMY_HASH = _hasher.hash("timing-equaliser-not-a-password")
