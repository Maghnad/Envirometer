"""Household profile ORM model storing personalization parameters."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy import Boolean, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.shared.models import TimestampMixin, UUIDPrimaryKeyMixin


class HouseholdProfile(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Household attributes driving personalized AQI, indoor, and swap telemetry."""

    __tablename__ = "household_profiles"

    owner_id: Mapped[UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        index=True,
        nullable=False,
    )
    household_name: Mapped[str] = mapped_column(String(120), nullable=False)
    city: Mapped[str] = mapped_column(String(80), nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    family_size: Mapped[int] = mapped_column(Integer, default=4, nullable=False)
    has_kids: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    has_elderly: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    commute_mode: Mapped[str] = mapped_column(
        String(32), default="car_petrol", nullable=False
    )
    commute_distance_km: Mapped[float] = mapped_column(
        Float, default=14.0, nullable=False
    )
    cooking_fuel: Mapped[str] = mapped_column(String(32), default="lpg", nullable=False)
    budget_tier: Mapped[str] = mapped_column(
        String(32), default="under_500", nullable=False
    )
