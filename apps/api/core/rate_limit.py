"""
Industry-standard Sliding Window rate limiting ASGI middleware for FastAPI.
Emits X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, and Retry-After headers.
"""

import math
import time
import logging
from collections import defaultdict, deque
from typing import Deque, Dict, Tuple

from starlette.types import ASGIApp, Receive, Scope, Send

logger = logging.getLogger(__name__)


def _extract_client_ip(headers: dict[bytes, bytes], scope: Scope) -> str:
    cf_ip = headers.get(b"cf-connecting-ip")
    if cf_ip:
        return cf_ip.decode("latin1").strip()
    xff = headers.get(b"x-forwarded-for")
    if xff:
        return xff.decode("latin1").split(",")[0].strip()
    real_ip = headers.get(b"x-real-ip")
    if real_ip:
        return real_ip.decode("latin1").strip()
    client = scope.get("client")
    if client and isinstance(client, (tuple, list)) and len(client) > 0:
        return str(client[0])
    return "unknown"


def _select_rule(path: str, method: str) -> Tuple[str, int, int] | None:
    """Return (bucket_name, max_requests, window_seconds) or None to skip."""
    if not path.startswith("/api/"):
        return None
    if path == "/api/v1/health":
        return None
    if path.startswith("/api/v1/consultations") and method == "POST":
        return ("consultations_write", 5, 900)
    if path.startswith("/api/v1/auth/"):
        return ("auth", 20, 60)
    if path.startswith("/api/v1/tasks/") and method == "POST":
        return ("tasks_write", 20, 60)
    if path.startswith("/api/v1/admin/"):
        return ("admin", 60, 60)
    return ("api_general", 120, 60)


class RateLimitASGIMiddleware:
    """Per-bucket sliding-window rate limiter with standard X-RateLimit-* headers."""

    def __init__(self, app: ASGIApp):
        self.app = app
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)
        self._last_gc: float = time.monotonic()

    def _gc_stale(self, now: float, max_window: int = 900) -> None:
        if now - self._last_gc < 60.0:
            return
        self._last_gc = now
        cutoff = now - max_window
        stale_keys = [k for k, dq in self._hits.items() if not dq or dq[-1] < cutoff]
        for k in stale_keys:
            self._hits.pop(k, None)

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path", "")
        method = (scope.get("method") or "GET").upper()
        if method == "OPTIONS":
            await self.app(scope, receive, send)
            return

        rule = _select_rule(path, method)
        if rule is None:
            await self.app(scope, receive, send)
            return

        bucket_name, limit, window_seconds = rule
        raw_headers = {k.lower(): v for k, v in scope.get("headers", [])}
        client_ip = _extract_client_ip(raw_headers, scope)
        key = f"{bucket_name}:{client_ip}"

        now_mono = time.monotonic()
        now_epoch = time.time()
        self._gc_stale(now_mono)

        dq = self._hits[key]
        cutoff = now_mono - window_seconds
        while dq and dq[0] <= cutoff:
            dq.popleft()

        if len(dq) >= limit:
            oldest = dq[0]
            retry_after = max(1, math.ceil(window_seconds - (now_mono - oldest)))
            reset_unix = int(now_epoch + retry_after)
            import json

            body = json.dumps(
                {
                    "code": 429,
                    "message": "Too many requests. Please slow down and try again shortly.",
                    "data": {
                        "error_code": "RATE_LIMIT_EXCEEDED",
                        "retry_after": retry_after,
                    },
                }
            ).encode("utf-8")

            await send(
                {
                    "type": "http.response.start",
                    "status": 429,
                    "headers": [
                        (b"content-type", b"application/json"),
                        (b"content-length", str(len(body)).encode("ascii")),
                        (b"x-ratelimit-limit", str(limit).encode("ascii")),
                        (b"x-ratelimit-remaining", b"0"),
                        (b"x-ratelimit-reset", str(reset_unix).encode("ascii")),
                        (b"retry-after", str(retry_after).encode("ascii")),
                    ],
                }
            )
            await send({"type": "http.response.body", "body": body, "more_body": False})
            return

        dq.append(now_mono)
        remaining = max(0, limit - len(dq))
        reset_unix = int(now_epoch + window_seconds)

        async def send_with_headers(message):
            if message["type"] == "http.response.start":
                headers = list(message.get("headers", []))
                headers.extend(
                    [
                        (b"x-ratelimit-limit", str(limit).encode("ascii")),
                        (b"x-ratelimit-remaining", str(remaining).encode("ascii")),
                        (b"x-ratelimit-reset", str(reset_unix).encode("ascii")),
                    ]
                )
                message = {**message, "headers": headers}
            await send(message)

        await self.app(scope, receive, send_with_headers)
