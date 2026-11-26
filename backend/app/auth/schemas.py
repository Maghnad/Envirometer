"""Pydantic request and response schemas for authentication endpoints."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.shared.security import sanitize_required_text


class SignupRequest(BaseModel):
    """User registration payload."""

    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=120)

    @field_validator("full_name")
    @classmethod
    def clean_full_name(cls, value: str) -> str:
        """Strip unsafe markup from user full name."""
        return sanitize_required_text(value, field_label="Full name")


class LoginRequest(BaseModel):
    """Email and password sign-in payload."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RefreshTokenRequest(BaseModel):
    """Refresh token payload when sent via JSON body."""

    refresh_token: str = Field(min_length=10)


class GoogleAuthRequest(BaseModel):
    """Google Identity Services ID token exchange payload."""

    id_token: str = Field(min_length=20)


class TokenPair(BaseModel):
    """Issued access and refresh JWT token bundle."""

    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class UserProfile(BaseModel):
    """Public user profile representation."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: EmailStr
    full_name: str
    is_active: bool
    is_demo: bool
    created_at: datetime


class AuthResponse(BaseModel):
    """Combined user profile and issued JWT token pair."""

    user: UserProfile
    tokens: TokenPair


class MessageResponse(BaseModel):
    """Simple operational status response."""

    message: str
