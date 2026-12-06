import hashlib
import hmac
import time
from typing import Optional

from fastapi import Cookie, Header, HTTPException, status

from app.core.config import settings

SESSION_COOKIE_NAME = "remora_session"


def verify_passcode(candidate: str) -> bool:
    expected = settings.remora_owner_passcode.encode("utf-8")
    provided = candidate.encode("utf-8")
    return hmac.compare_digest(provided, expected)


def create_session_token() -> str:
    expires_at = int(time.time()) + settings.session_ttl_seconds
    payload = f"owner:{expires_at}"
    sig = hmac.new(
        settings.remora_session_secret.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return f"{expires_at}.{sig}"


def verify_session_token(token: Optional[str]) -> bool:
    if not token or "." not in token:
        return False
    exp_str, sig = token.split(".", 1)
    if not exp_str.isdigit():
        return False
    expires_at = int(exp_str)
    if time.time() > expires_at:
        return False
    payload = f"owner:{expires_at}"
    expected_sig = hmac.new(
        settings.remora_session_secret.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(sig, expected_sig)


def require_owner(
    remora_session: Optional[str] = Cookie(default=None, alias=SESSION_COOKIE_NAME),
    authorization: Optional[str] = Header(default=None),
) -> str:
    if verify_session_token(remora_session):
        return "owner"
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
        if verify_session_token(token) or verify_passcode(token):
            return "owner"
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Owner authentication required.",
    )
