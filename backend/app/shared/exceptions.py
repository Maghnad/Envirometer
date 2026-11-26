"""Typed domain exceptions mapped to clean HTTP responses in main.py."""

from __future__ import annotations


class AppError(Exception):
    """Base application exception carrying an HTTP status code and detail."""

    status_code: int = 400

    def __init__(self, detail: str, status_code: int | None = None) -> None:
        """Initialize the error with a user-safe message and HTTP status."""
        super().__init__(detail)
        self.detail = detail
        if status_code is not None:
            self.status_code = status_code


class UnauthorizedError(AppError):
    """Raised when credentials or JWT tokens are invalid or missing."""

    status_code = 401


class ForbiddenError(AppError):
    """Raised when an authenticated user lacks permission."""

    status_code = 403


class NotFoundError(AppError):
    """Raised when a requested resource does not exist or is not owned."""

    status_code = 404


class ConflictError(AppError):
    """Raised on duplicate entity or state conflict."""

    status_code = 409


class RateLimitExceededError(AppError):
    """Raised when a client exceeds route rate limits."""

    status_code = 429


class ExternalProviderError(AppError):
    """Raised when an external weather or LLM provider fails."""

    status_code = 502
