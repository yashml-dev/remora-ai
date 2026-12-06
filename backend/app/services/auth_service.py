from datetime import datetime, timezone
import hashlib
import hmac
import re
import secrets
import sqlite3
import time
from typing import Optional
import uuid

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Cookie, Header, HTTPException, status

from app.core.config import settings
from app.core.database import DEFAULT_OWNER_ACCOUNT_ID, DEFAULT_OWNER_EMAIL, get_db

SESSION_COOKIE_NAME = "remora_session"
_ph = PasswordHasher()
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def validate_email(email: str) -> str:
    normalized = email.strip().lower()
    if not _EMAIL_RE.match(normalized):
        raise ValueError("Please enter a valid email address.")
    return normalized


def validate_security_code(code: str) -> None:
    if len(code) < 8:
        raise ValueError("Security code must be at least 8 characters long.")
    if not re.search(r"[A-Za-z]", code) or not re.search(r"\d", code):
        raise ValueError("Security code must include both letters and numbers.")


def _sign_session(session_id: str, expires_at: int) -> str:
    payload = f"{session_id}:{expires_at}"
    sig = hmac.new(
        settings.remora_session_secret.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return f"{session_id}.{expires_at}.{sig}"


def _parse_and_verify_signature(token: Optional[str]) -> Optional[tuple[str, int]]:
    if not token or token.count(".") != 2:
        return None
    session_id, exp_str, sig = token.split(".", 2)
    if not exp_str.isdigit():
        return None
    expires_at = int(exp_str)
    if time.time() > expires_at:
        return None
    payload = f"{session_id}:{expires_at}"
    expected_sig = hmac.new(
        settings.remora_session_secret.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(sig, expected_sig):
        return None
    return session_id, expires_at


def _create_auth_session(conn: sqlite3.Connection, account_id: str) -> str:
    session_id = f"auth_{uuid.uuid4().hex[:16]}"
    expires_at = int(time.time()) + settings.session_ttl_seconds
    conn.execute(
        "INSERT INTO auth_sessions (id, account_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
        (session_id, account_id, expires_at, _now_iso()),
    )
    return _sign_session(session_id, expires_at)


def register_account(
    conn: sqlite3.Connection,
    *,
    full_name: str,
    email: str,
    security_code: str,
    confirm_security_code: str,
) -> tuple[dict[str, str], str, str]:
    name = full_name.strip()
    if len(name) < 2:
        raise ValueError("Full name must be at least 2 characters.")
    norm_email = validate_email(email)
    if security_code != confirm_security_code:
        raise ValueError("Security codes do not match.")
    validate_security_code(security_code)

    existing = conn.execute("SELECT id FROM accounts WHERE email = ?", (norm_email,)).fetchone()
    if existing:
        raise FileExistsError("An account with this email already exists.")

    acc_id = f"acc_{uuid.uuid4().hex[:12]}"
    recovery_code = f"remora-rec-{secrets.token_urlsafe(9)}"
    now = _now_iso()
    conn.execute(
        """
        INSERT INTO accounts (id, full_name, email, security_code_hash, recovery_code_hash, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            acc_id,
            name,
            norm_email,
            _ph.hash(security_code),
            _ph.hash(recovery_code),
            now,
            now,
        ),
    )
    token = _create_auth_session(conn, acc_id)
    return {"id": acc_id, "full_name": name, "email": norm_email}, token, recovery_code


def login_account(
    conn: sqlite3.Connection,
    *,
    email: Optional[str],
    security_code: str,
) -> tuple[dict[str, str], str]:
    norm_email = (email or DEFAULT_OWNER_EMAIL).strip().lower()
    row = conn.execute(
        "SELECT id, full_name, email, security_code_hash FROM accounts WHERE email = ?",
        (norm_email,),
    ).fetchone()
    if not row:
        raise PermissionError("Invalid email or security code.")
    try:
        _ph.verify(row["security_code_hash"], security_code)
    except VerifyMismatchError as exc:
        raise PermissionError("Invalid email or security code.") from exc

    token = _create_auth_session(conn, row["id"])
    return {"id": row["id"], "full_name": row["full_name"], "email": row["email"]}, token


def reset_security_code(
    conn: sqlite3.Connection,
    *,
    email: str,
    recovery_code: str,
    new_security_code: str,
    confirm_security_code: str,
) -> str:
    norm_email = validate_email(email)
    if new_security_code != confirm_security_code:
        raise ValueError("Security codes do not match.")
    validate_security_code(new_security_code)

    row = conn.execute(
        "SELECT id, recovery_code_hash FROM accounts WHERE email = ?",
        (norm_email,),
    ).fetchone()
    if not row or not row["recovery_code_hash"]:
        raise PermissionError("Unable to verify recovery credentials.")

    try:
        _ph.verify(row["recovery_code_hash"], recovery_code.strip())
    except VerifyMismatchError as exc:
        raise PermissionError("Unable to verify recovery credentials.") from exc

    next_recovery_code = f"remora-rec-{secrets.token_urlsafe(9)}"
    now = _now_iso()
    conn.execute(
        """
        UPDATE accounts
        SET security_code_hash = ?, recovery_code_hash = ?, updated_at = ?
        WHERE id = ?
        """,
        (_ph.hash(new_security_code), _ph.hash(next_recovery_code), now, row["id"]),
    )
    # Invalidate all active sessions on credential reset
    conn.execute("DELETE FROM auth_sessions WHERE account_id = ?", (row["id"],))
    return next_recovery_code


def get_session_account(conn: sqlite3.Connection, token: Optional[str]) -> Optional[dict[str, str]]:
    parsed = _parse_and_verify_signature(token)
    if not parsed:
        return None
    session_id, _ = parsed
    row = conn.execute(
        """
        SELECT a.id, a.full_name, a.email, s.expires_at
        FROM auth_sessions s
        JOIN accounts a ON a.id = s.account_id
        WHERE s.id = ?
        """,
        (session_id,),
    ).fetchone()
    if not row or time.time() > row["expires_at"]:
        return None
    return {"id": row["id"], "full_name": row["full_name"], "email": row["email"]}


def revoke_session(conn: sqlite3.Connection, token: Optional[str]) -> None:
    parsed = _parse_and_verify_signature(token)
    if not parsed:
        return
    session_id, _ = parsed
    conn.execute("DELETE FROM auth_sessions WHERE id = ?", (session_id,))


def require_owner(
    remora_session: Optional[str] = Cookie(default=None, alias=SESSION_COOKIE_NAME),
    authorization: Optional[str] = Header(default=None),
) -> str:
    if remora_session:
        with get_db() as conn:
            acc = get_session_account(conn, remora_session)
            if acc:
                return acc["id"]

    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
        with get_db() as conn:
            acc = get_session_account(conn, token)
            if acc:
                return acc["id"]
            if hmac.compare_digest(token.encode("utf-8"), settings.remora_owner_passcode.encode("utf-8")):
                return DEFAULT_OWNER_ACCOUNT_ID

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required.",
    )
