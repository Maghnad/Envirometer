"""Shared input sanitization, CSRF, rate limiting, and query utilities."""

from __future__ import annotations

import hmac
import secrets
import time
from collections import defaultdict, deque
from collections.abc import Awaitable, Callable

import bleach
from fastapi import Request, Response

from app.config import get_settings
from app.shared.exceptions import RateLimitExceededError, UnauthorizedError

MIN_CLEAN_TEXT_LENGTH = 2
_MAX_RATE_BUCKETS = 2048
MAX_FAILED_LOGIN_ATTEMPTS = 5
_LOGIN_WINDOW_SECONDS = 300
_LOGIN_LOCKOUT_SECONDS = 300
_RATE_BUCKETS: dict[str, deque[float]] = defaultdict(deque)
_FAILED_LOGINS: dict[str, deque[float]] = defaultdict(deque)
_LOGIN_LOCKOUTS: dict[str, float] = {}


def sanitize_required_text(
    value: str,
    field_label: str = "Field",
    min_length: int = MIN_CLEAN_TEXT_LENGTH,
) -> str:
    """Strip HTML tags and ensure minimum visible character count."""
    cleaned: str = bleach.clean(value, tags=[], attributes={}, strip=True).strip()
    if len(cleaned) < min_length:
        raise ValueError(
            f"{field_label} must contain at least {min_length} visible characters."
        )
    return cleaned


def set_csrf_cookie(response: Response) -> str:
    """Issue a double-submit CSRF cookie readable by same-origin scripts."""
    settings = get_settings()
    token = secrets.token_urlsafe(32)
    response.set_cookie(
        key="csrf_token",
        value=token,
        httponly=False,
        samesite="lax",
        secure=settings.is_production,
        path="/",
        max_age=settings.refresh_expire_days * 24 * 3600,
    )
    return token


def verify_csrf_double_submit(
    csrf_cookie: str | None,
    csrf_header: str | None,
) -> None:
    """Verify double-submit CSRF cookie and header with constant-time compare."""
    if (
        not csrf_cookie
        or not csrf_header
        or not hmac.compare_digest(csrf_cookie, csrf_header)
    ):
        raise UnauthorizedError("CSRF token missing or invalid.")


def _evict_if_full(store: dict[str, deque[float]], key: str) -> None:
    """Keep bounded dictionary growth under high key cardinality."""
    if key not in store and len(store) >= _MAX_RATE_BUCKETS:
        oldest = next(iter(store))
        del store[oldest]


def check_login_allowed(identifier: str) -> None:
    """Raise RateLimitExceededError if an account is currently locked out."""
    key = identifier.strip().lower()
    unlock_at = _LOGIN_LOCKOUTS.get(key)
    if unlock_at is None:
        return
    now = time.monotonic()
    if now < unlock_at:
        wait_seconds = max(1, int(unlock_at - now))
        msg = (
            f"Too many failed sign-in attempts. "
            f"Try again in {wait_seconds} seconds."
        )
        raise RateLimitExceededError(msg)
    del _LOGIN_LOCKOUTS[key]


def record_failed_login(identifier: str) -> int:
    """Record a failed login, lock on max attempts, and return remaining tries."""
    key = identifier.strip().lower()
    _evict_if_full(_FAILED_LOGINS, key)
    now = time.monotonic()
    attempts = _FAILED_LOGINS[key]
    while attempts and now - attempts[0] > _LOGIN_WINDOW_SECONDS:
        attempts.popleft()
    attempts.append(now)

    remaining = MAX_FAILED_LOGIN_ATTEMPTS - len(attempts)
    if remaining <= 0:
        _LOGIN_LOCKOUTS[key] = now + _LOGIN_LOCKOUT_SECONDS
        attempts.clear()
        msg = "Too many failed sign-in attempts. Account locked for 5 minutes."
        raise RateLimitExceededError(msg)
    return remaining


def clear_failed_logins(identifier: str) -> None:
    """Clear failed login history after a successful authentication."""
    key = identifier.strip().lower()
    _FAILED_LOGINS.pop(key, None)
    _LOGIN_LOCKOUTS.pop(key, None)


def reset_rate_limits() -> None:
    """Clear in-memory sliding-window buckets (primarily for test isolation)."""
    _RATE_BUCKETS.clear()
    _FAILED_LOGINS.clear()
    _LOGIN_LOCKOUTS.clear()


def rate_limit(
    max_requests: int,
    window_seconds: int = 60,
    scope: str = "global",
) -> Callable[[Request], Awaitable[None]]:
    """Build a FastAPI dependency enforcing sliding-window per-IP rate limits."""

    async def _limiter(request: Request) -> None:
        if get_settings().app_env == "test":
            return
        client_host = request.client.host if request.client else "unknown"
        bucket_key = f"{scope}:{client_host}"
        now = time.monotonic()
        _evict_if_full(_RATE_BUCKETS, bucket_key)
        bucket = _RATE_BUCKETS[bucket_key]
        while bucket and now - bucket[0] > window_seconds:
            bucket.popleft()
        if len(bucket) >= max_requests:
            raise RateLimitExceededError("Too many requests. Please slow down.")
        bucket.append(now)

    return _limiter
