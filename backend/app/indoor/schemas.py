"""Pydantic request and response models for room-level indoor PM2.5 simulation."""

from __future__ import annotations

from enum import StrEnum

from pydantic import BaseModel, Field

from app.profiles.schemas import BudgetTier, CookingFuel
from app.shared.naqi import NAQIBand


class WindowState(StrEnum):
    """Room ventilation window opening states."""

    CLOSED = "closed"
    CRACKED = "cracked"
    OPEN = "open"


class PurifierLevel(StrEnum):
    """Indoor HEPA air purifier fan speeds."""

    OFF = "off"
    LOW = "low"
    HIGH = "high"


class IncenseUsage(StrEnum):
    """Daily household incense or dhoop burning frequency."""

    NONE = "none"
    OCCASIONAL = "occasional"
    DAILY = "daily"


class IndoorSimulationRequest(BaseModel):
    """Parameters governing room-level indoor PM2.5 accumulation."""

    outdoor_pm25: float | None = Field(default=None, ge=0.0, le=1000.0)
    window_state: WindowState = WindowState.CLOSED
    purifier_level: PurifierLevel = PurifierLevel.LOW
    cooking_fuel: CookingFuel = CookingFuel.LPG
    incense_usage: IncenseUsage = IncenseUsage.NONE
    exhaust_fan_on: bool = True


class IndoorHack(BaseModel):
    """Actionable indoor intervention grouped by cost tier."""

    title: str
    tier: BudgetTier
    cost_inr: int
    pm25_reduction_ugm3: float
    explanation: str


class IndoorSimulationResponse(BaseModel):
    """Projected indoor air quality telemetry and ranked intervention hacks."""

    city: str
    outdoor_pm25: float
    outdoor_naqi: int
    baseline_indoor_pm25: float
    projected_indoor_pm25: float
    projected_indoor_naqi: int
    naqi_band: NAQIBand
    pm25_avoided_ugm3: float
    hacks: list[IndoorHack]
