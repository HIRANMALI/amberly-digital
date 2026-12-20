import base64
import json
from datetime import datetime, timezone
from typing import Literal
import urllib.parse
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse, JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession
from db.database import get_db
from modules.users.crud import upsert_user
from core.brands import (
    BRAND_AMBERLY,
    get_google_oauth_config,
    is_allowed_redirect_url,
    resolve_brand_from_request,
    resolve_brand_from_url,
    resolve_cookie_domain,
)
from . import schemas, crud, service

router = APIRouter()


def _encode_oauth_state(redirect_to: str, brand: str) -> str:
    raw = json.dumps({"r": redirect_to, "b": brand}, separators=(",", ":")).encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii")


def _decode_oauth_state(state: str | None, request: Request) -> tuple[str, str]:
    fallback_brand = resolve_brand_from_request(request)
    if not state:
        return "/", fallback_brand
    if state.startswith("http") or state.startswith("/"):
        safe_url = state if is_allowed_redirect_url(state) else "/"
        return safe_url, resolve_brand_from_url(safe_url) if safe_url.startswith("http") else fallback_brand
    try:
        padded = state + "=" * (-len(state) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
        raw_redirect = payload.get("r") or "/"
        safe_url = raw_redirect if is_allowed_redirect_url(raw_redirect) else "/"
        brand = resolve_brand_from_url(safe_url) if safe_url.startswith("http") else fallback_brand
        return safe_url, brand
    except Exception:
        return "/", fallback_brand


def _cookie_security(request: Request) -> tuple[Literal["lax", "none", "strict"], bool, str | None]:
    origin = request.headers.get("origin") or ""
    host = request.url.hostname or ""
    is_local = (
        host in ("localhost", "127.0.0.1")
        or "localhost" in origin
        or "127.0.0.1" in origin
    )
    samesite_val: Literal["lax", "none", "strict"] = "lax" if is_local else "none"
    secure_val = False if is_local else True
    cookie_domain = None if is_local else resolve_cookie_domain(request)
    return samesite_val, secure_val, cookie_domain


def _set_auth_cookies(
    response,
    request: Request,
    access_token: str,
    user_name: str,
    avatar_url: str | None,
    refresh_token: str | None = None,
) -> None:
    samesite_val, secure_val, cookie_domain = _cookie_security(request)
    access_age = int(service.ACCESS_TOKEN_EXPIRE.total_seconds())
    refresh_age = int(service.REFRESH_TOKEN_EXPIRE.total_seconds())

    response.set_cookie(
        key="access_token",
        value=access_token,
        httponly=True,
        max_age=access_age,
        samesite=samesite_val,
        secure=secure_val,
        domain=cookie_domain,
        path="/",
    )
    response.set_cookie(
        key="user_name",
        value=urllib.parse.quote(user_name),
        httponly=False,
        max_age=refresh_age,
        samesite=samesite_val,
        secure=secure_val,
        domain=cookie_domain,
        path="/",
    )
    if avatar_url:
        response.set_cookie(
            key="user_avatar",
            value=urllib.parse.quote(avatar_url),
            httponly=False,
            max_age=refresh_age,
            samesite=samesite_val,
            secure=secure_val,
            domain=cookie_domain,
            path="/",
        )
    if refresh_token is not None:
        response.set_cookie(
            key="refresh_token",
            value=refresh_token,
            httponly=True,
            max_age=refresh_age,
            samesite=samesite_val,
            secure=secure_val,
            domain=cookie_domain,
            path="/",
        )


def _append_query_param(url: str, key: str, value: str) -> str:
    sep = "&" if "?" in url else "?"
    return f"{url}{sep}{key}={urllib.parse.quote(value)}"


@router.get("/google")
async def login_google(req: Request, redirect_to: str | None = None):
    """Redirects user to Google OAuth consent screen."""
    raw_redirect = redirect_to or req.headers.get("referer") or "/"
    safe_redirect = raw_redirect if is_allowed_redirect_url(raw_redirect) else "/"
    brand = (
        resolve_brand_from_url(safe_redirect)
        if safe_redirect.startswith("http")
        else resolve_brand_from_request(req)
    )
    client_id, _, redirect_uri = get_google_oauth_config(brand)
    if not client_id:
        raise HTTPException(status_code=500, detail="Google OAuth not configured")

    state_val = _encode_oauth_state(safe_redirect, brand)
    url = (
        f"https://accounts.google.com/o/oauth2/v2/auth?"
        f"response_type=code&"
        f"client_id={urllib.parse.quote(client_id)}&"
        f"redirect_uri={urllib.parse.quote(redirect_uri or '')}&"
        f"scope=openid%20email%20profile&"
        f"access_type=offline&"
        f"prompt=select_account&"
        f"state={urllib.parse.quote(state_val)}"
    )
    return RedirectResponse(url)


@router.get("/google/callback")
async def auth_google_callback(
    request: Request,
    code: str | None = None,
    error: str | None = None,
    error_description: str | None = None,
    state: str | None = None,
    db: AsyncSession = Depends(get_db)
):
    """Handles Google OAuth callback, creates user, issues tokens."""
    redirect_target, brand = _decode_oauth_state(state, request)

    if error or not code:
        error_msg = error_description or error or "Authentication cancelled"
        if "access_denied" in error_msg.lower():
            error_msg = "Google login cancelled or access denied"
        return RedirectResponse(url=_append_query_param(redirect_target, "auth_error", error_msg))

    # 1. Exchange code for Google tokens
    google_tokens = await service.exchange_google_code(code, brand=brand)

    # 2. Get user info from Google
    userinfo = await service.get_google_userinfo(google_tokens["access_token"])

    # 3. Upsert user in our database (Option 1: shared account, source_brand captured on signup)
    user = await upsert_user(
        db,
        google_id=userinfo["id"],
        email=userinfo["email"],
        name=userinfo.get("name"),
        avatar_url=userinfo.get("picture"),
        source_brand=brand or BRAND_AMBERLY,
    )

    if not user.is_active:
        raise HTTPException(status_code=403, detail="User account is deactivated")

    # 4. Generate JWT Access Token
    access_token = service.create_access_token(str(user.id), user.email, user.role)

    # 5. Reuse existing valid refresh token or generate a new one
    raw_refresh_token = await crud.get_or_create_refresh_token(db, user.id, user.email, user.role)

    response = RedirectResponse(url=redirect_target)
    _set_auth_cookies(
        response=response,
        request=request,
        access_token=access_token,
        user_name=user.name or user.email.split("@")[0],
        avatar_url=user.avatar_url,
        refresh_token=raw_refresh_token,
    )
    return response


@router.post("/refresh", response_model=schemas.TokenResponse)
async def refresh_access_token(request: Request, body: schemas.RefreshRequest | None = None, db: AsyncSession = Depends(get_db)):
    """Swaps a valid refresh token for a new access token."""
    token = body.refresh_token if body and body.refresh_token else request.cookies.get("refresh_token")
    if not token:
        raise HTTPException(status_code=401, detail="Refresh token missing")

    service.verify_refresh_token(token)

    token_hash = service.hash_token(token)
    token_entry = await crud.get_refresh_token(db, token_hash)

    if not token_entry or token_entry.revoked or token_entry.expires_at < datetime.now(timezone.utc).replace(tzinfo=None):
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token")

    access_token = service.create_access_token(
        str(token_entry.user.id),
        token_entry.user.email,
        token_entry.user.role
    )

    content = schemas.TokenResponse(
        access_token=access_token,
        refresh_token=token,
        expires_in=int(service.ACCESS_TOKEN_EXPIRE.total_seconds())
    ).model_dump()

    response = JSONResponse(content=content)
    _set_auth_cookies(
        response=response,
        request=request,
        access_token=access_token,
        user_name=token_entry.user.name or token_entry.user.email.split("@")[0],
        avatar_url=token_entry.user.avatar_url,
    )
    return response


@router.post("/logout")
async def logout(request: Request, body: schemas.RefreshRequest | None = None, db: AsyncSession = Depends(get_db)):
    """Revokes the refresh token."""
    token = body.refresh_token if body and body.refresh_token else request.cookies.get("refresh_token")

    if token:
        token_hash = service.hash_token(token)
        await crud.revoke_refresh_token(db, token_hash)

    samesite_val, secure_val, cookie_domain = _cookie_security(request)
    response = JSONResponse(content={"message": "Successfully logged out"})

    for cookie_key in ("access_token", "refresh_token", "user_name", "user_avatar"):
        response.delete_cookie(
            cookie_key,
            path="/",
            domain=cookie_domain,
            samesite=samesite_val,
            secure=secure_val,
        )
    return response
