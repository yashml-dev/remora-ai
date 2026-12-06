from typing import Optional

from fastapi import APIRouter, Cookie, HTTPException, Response, status
from pydantic import BaseModel, Field

from app.core.config import settings
from app.services.auth_service import (
    SESSION_COOKIE_NAME,
    create_session_token,
    verify_passcode,
    verify_session_token,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginRequest(BaseModel):
    passcode: str = Field(..., min_length=1)


@router.get("/status")
def auth_status(
    remora_session: Optional[str] = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> dict[str, bool]:
    return {"authenticated": verify_session_token(remora_session)}


@router.post("/login")
def login(payload: LoginRequest, response: Response) -> dict[str, bool]:
    if not verify_passcode(payload.passcode):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid owner passcode.",
        )
    token = create_session_token()
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=settings.app_env == "production",
        max_age=settings.session_ttl_seconds,
        path="/",
    )
    return {"authenticated": True}


@router.post("/logout")
def logout(response: Response) -> dict[str, bool]:
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    return {"authenticated": False}
