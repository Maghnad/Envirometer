"""Pydantic schemas and domain enums for household profile onboarding."""

from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.shared.security import sanitize_required_text


class CommuteMode(StrEnum):
    """Supported daily household commute options."""

    CAR_PETROL = "car_petrol"
    CAR_DIESEL = "car_diesel"
    TWO_WHEELER = "two_wheeler"
    METRO = "metro"
    BUS = "bus"
    CYCLE = "cycle"
    WALK = "walk"


class CookingFuel(StrEnum):
    """Supported residential cooking fuel sources."""

    BIOMASS = "biomass"
    KEROSENE = "kerosene"
    LPG = "lpg"
    PNG = "png"
    INDUCTION = "induction"


class BudgetTier(StrEnum):
    """Household budget preference for indoor clean-air interventions."""

    FREE = "free"
    UNDER_500 = "under_500"
    PREMIUM = "premium"


class HouseholdProfileUpsert(BaseModel):
    """Request payload for creating or updating a user's household profile."""

    household_name: str = Field(min_length=2, max_length=120)
    city: str = Field(min_length=2, max_length=80)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    family_size: int = Field(default=4, ge=1, le=20)
    has_kids: bool = True
    has_elderly: bool = False
    commute_mode: CommuteMode = CommuteMode.CAR_PETROL
    commute_distance_km: float = Field(default=14.0, ge=0.0, le=200.0)
    cooking_fuel: CookingFuel = CookingFuel.LPG
    budget_tier: BudgetTier = BudgetTier.UNDER_500

    @field_validator("household_name", "city")
    @classmethod
    def sanitize_labels(cls, value: str) -> str:
        """Remove unsafe HTML tags from household labels."""
        return sanitize_required_text(value, field_label="Field")


class HouseholdProfileResponse(BaseModel):
    """Persisted household configuration returned by API routes."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    owner_id: UUID
    household_name: str
    city: str
    latitude: float
    longitude: float
    family_size: int
    has_kids: bool
    has_elderly: bool
    commute_mode: CommuteMode
    commute_distance_km: float
    cooking_fuel: CookingFuel
    budget_tier: BudgetTier
    created_at: datetime
    updated_at: datetime


class CityOptionResponse(BaseModel):
    """Reference city entry for frontend location onboarding selectors."""

    name: str
    state: str
    latitude: float
    longitude: float
