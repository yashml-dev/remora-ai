from typing import Optional

from fastapi import APIRouter, Cookie, HTTPException, Response, status
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.database import get_db
from app.services.auth_service import (
    SESSION_COOKIE_NAME,
    get_session_account,
    login_account,
    register_account,
    reset_security_code,
    revoke_session,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=180)
    security_code: str = Field(..., min_length=8, max_length=128)
    confirm_security_code: str = Field(..., min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: Optional[str] = None
    security_code: Optional[str] = None
    passcode: Optional[str] = None


class ForgotResetRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=180)
    recovery_code: str = Field(..., min_length=4, max_length=128)
    new_security_code: str = Field(..., min_length=8, max_length=128)
    confirm_security_code: str = Field(..., min_length=8, max_length=128)


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.app_env == "production",
        max_age=settings.session_ttl_seconds,
        path="/",
    )


@router.get("/status")
def auth_status(
    remora_session: Optional[str] = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> dict[str, object]:
    with get_db() as conn:
        account = get_session_account(conn, remora_session)
    return {"authenticated": account is not None, "account": account}


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, response: Response) -> dict[str, object]:
    try:
        with get_db() as conn:
            account, token, recovery_code = register_account(
                conn,
                full_name=payload.full_name,
                email=payload.email,
                security_code=payload.security_code,
                confirm_security_code=payload.confirm_security_code,
            )
    except FileExistsError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    _set_session_cookie(response, token)
    return {
        "authenticated": True,
        "account": account,
        "recovery_code": recovery_code,
    }


@router.post("/login")
def login(payload: LoginRequest, response: Response) -> dict[str, object]:
    code = payload.security_code if payload.security_code is not None else (payload.passcode or "")
    if not code:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Security code is required.",
        )
    try:
        with get_db() as conn:
            account, token = login_account(conn, email=payload.email, security_code=code)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc

    _set_session_cookie(response, token)
    return {"authenticated": True, "account": account}


@router.post("/forgot-reset")
def forgot_reset(payload: ForgotResetRequest, response: Response) -> dict[str, object]:
    try:
        with get_db() as conn:
            next_recovery_code = reset_security_code(
                conn,
                email=payload.email,
                recovery_code=payload.recovery_code,
                new_security_code=payload.new_security_code,
                confirm_security_code=payload.confirm_security_code,
            )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc

    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    return {
        "reset": True,
        "recovery_code": next_recovery_code,
        "message": "Security code updated. Save your new recovery code and sign in.",
    }


@router.post("/logout")
def logout(
    response: Response,
    remora_session: Optional[str] = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> dict[str, object]:
    with get_db() as conn:
        revoke_session(conn, remora_session)
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    return {"authenticated": False, "account": None}
