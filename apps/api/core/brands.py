"""Multi-brand / multi-domain helpers for Amberly Digital and Amberyen."""

import os
from urllib.parse import urlparse
from fastapi import Request

BRAND_AMBERLY = "amberlydigital"
BRAND_AMBERYEN = "amberyen"
SUPPORTED_BRANDS = {BRAND_AMBERLY, BRAND_AMBERYEN}

_AMBERYEN_DEFAULT_HOSTS = {"amberyen.com", "www.amberyen.com", "api.amberyen.com"}
_AMBERLY_DEFAULT_HOSTS = {"amberlydigital.com", "www.amberlydigital.com", "api.amberlydigital.com"}


def _extra_hosts(env_key: str) -> set[str]:
    raw = os.environ.get(env_key, "")
    return {h.strip().lower() for h in raw.split(",") if h.strip()}


def _amberyen_hosts() -> set[str]:
    return _AMBERYEN_DEFAULT_HOSTS | _extra_hosts("AMBERYEN_ALLOWED_HOSTS")


def _amberly_hosts() -> set[str]:
    return _AMBERLY_DEFAULT_HOSTS | _extra_hosts("AMBERLY_ALLOWED_HOSTS")


def _local_hosts() -> set[str]:
    return {"localhost", "127.0.0.1"}


def _extract_host(url_or_host: str | None) -> str:
    if not url_or_host:
        return ""
    val = url_or_host.strip()
    if "://" in val:
        return (urlparse(val).hostname or "").lower()
    return val.split(":")[0].lower()


def resolve_brand_from_host(host: str | None) -> str:
    """Map a hostname to a canonical source_brand identifier."""
    clean = _extract_host(host)
    if clean in _amberyen_hosts() or clean.endswith(".amberyen.com"):
        return BRAND_AMBERYEN
    return BRAND_AMBERLY


def resolve_brand_from_url(url: str | None) -> str:
    """Infer source_brand from a full URL; defaults to amberlydigital."""
    if not url:
        return BRAND_AMBERLY
    return resolve_brand_from_host(url)


def resolve_brand_from_request(request: Request) -> str:
    """Resolve source_brand securely from Origin, Referer, or Host headers."""
    for candidate in (
        request.headers.get("origin"),
        request.headers.get("referer"),
        request.headers.get("host"),
        request.url.hostname,
    ):
        host = _extract_host(candidate)
        if host in _amberyen_hosts() or host.endswith(".amberyen.com"):
            return BRAND_AMBERYEN
        if host in _amberly_hosts() or host.endswith(".amberlydigital.com"):
            return BRAND_AMBERLY
    return BRAND_AMBERLY


def is_allowed_redirect_url(url: str | None) -> bool:
    """Allow safe relative paths or whitelisted frontend HTTP(S) URLs."""
    if not url:
        return False
    val = url.strip()
    if val.startswith("/") and not val.startswith("//"):
        return True
    parsed = urlparse(val)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return False
    host = parsed.hostname.lower()
    allowed = _amberly_hosts() | _amberyen_hosts() | _local_hosts()
    return (
        host in allowed
        or host.endswith(".amberlydigital.com")
        or host.endswith(".amberyen.com")
    )


def resolve_cookie_domain(request: Request) -> str | None:
    """Return root cookie domain for first-party subdomain sharing, or None for localhost."""
    host = _extract_host(request.headers.get("host") or request.url.hostname)
    if host == "amberyen.com" or host.endswith(".amberyen.com"):
        return ".amberyen.com"
    if host == "amberlydigital.com" or host.endswith(".amberlydigital.com"):
        return ".amberlydigital.com"
    return None


def get_google_oauth_config(brand: str) -> tuple[str | None, str | None, str | None]:
    """Return (client_id, client_secret, redirect_uri) for the requested brand."""
    if brand == BRAND_AMBERYEN:
        cid = os.environ.get("AMBERYEN_GOOGLE_CLIENT_ID")
        csec = os.environ.get("AMBERYEN_GOOGLE_CLIENT_SECRET")
        ruri = os.environ.get("AMBERYEN_GOOGLE_REDIRECT_URI") or os.environ.get("GOOGLE_REDIRECT_URI")
        if cid and csec:
            return cid, csec, ruri
    return (
        os.environ.get("GOOGLE_CLIENT_ID"),
        os.environ.get("GOOGLE_CLIENT_SECRET"),
        os.environ.get("GOOGLE_REDIRECT_URI"),
    )
