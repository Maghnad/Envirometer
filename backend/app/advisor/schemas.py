"""Pydantic schemas for grounded conversational Air Advisor responses."""

from __future__ import annotations

from pydantic import BaseModel, Field, field_validator

from app.shared.naqi import NAQIBand
from app.shared.security import sanitize_required_text


class AdvisorChatRequest(BaseModel):
    """User question submitted to the AI Air Advisor."""

    message: str = Field(min_length=2, max_length=600)

    @field_validator("message")
    @classmethod
    def sanitize_prompt(cls, value: str) -> str:
        """Strip unsafe HTML tags from chat messages."""
        return sanitize_required_text(value, field_label="Message")


class GroundedTelemetryRef(BaseModel):
    """Deterministic metrics cited by the Air Advisor reply."""

    city: str
    outdoor_naqi: int
    outdoor_band: NAQIBand
    cleanest_window: str
    projected_indoor_naqi: int
    pm25_avoided_ugm3: float
    co2e_saved_kg_per_year: float


class AdvisorChatResponse(BaseModel):
    """Grounded chat answer with explicit source mode and health disclaimer."""

    reply: str
    mode: str
    disclaimer: str
    telemetry: GroundedTelemetryRef
