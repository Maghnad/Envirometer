"""Business logic for household profile persistence and demo provisioning."""

from __future__ import annotations

from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.profiles.cities import find_preset_city, resolve_city_coordinates
from app.profiles.models import HouseholdProfile
from app.profiles.schemas import (
    BudgetTier,
    CommuteMode,
    CookingFuel,
    HouseholdProfileUpsert,
)


@dataclass(frozen=True, slots=True)
class _SeedSpec:
    """Parameters used when initializing a default or demo household."""

    household_name: str
    family_size: int
    has_elderly: bool
    commute_distance_km: float


class ProfileService:
    """Manage user-owned household profiles."""

    @classmethod
    async def get_by_owner(
        cls,
        db: AsyncSession,
        owner_id: UUID,
    ) -> HouseholdProfile | None:
        """Fetch the household profile belonging to owner_id, or None."""
        stmt = select(HouseholdProfile).where(HouseholdProfile.owner_id == owner_id)
        result = await db.execute(stmt)
        return result.scalar_one_or_none()

    @classmethod
    async def _create_seeded_profile(
        cls,
        db: AsyncSession,
        owner_id: UUID,
        spec: _SeedSpec,
    ) -> HouseholdProfile:
        """Create and persist a seeded household profile for new/demo accounts."""
        ref = find_preset_city("Delhi NCR")
        if ref is None:  # pragma: no cover - Delhi NCR is a built-in preset
            msg = "Default reference city missing."
            raise RuntimeError(msg)
        profile = HouseholdProfile(
            owner_id=owner_id,
            household_name=spec.household_name,
            city=ref.name,
            latitude=ref.latitude,
            longitude=ref.longitude,
            family_size=spec.family_size,
            has_kids=True,
            has_elderly=spec.has_elderly,
            commute_mode=CommuteMode.CAR_PETROL.value,
            commute_distance_km=spec.commute_distance_km,
            cooking_fuel=CookingFuel.LPG.value,
            budget_tier=BudgetTier.UNDER_500.value,
        )
        db.add(profile)
        await db.flush()
        await db.refresh(profile)
        return profile

    @classmethod
    async def get_or_create_default(
        cls,
        db: AsyncSession,
        owner_id: UUID,
    ) -> HouseholdProfile:
        """Fetch existing profile or initialize a sensible default profile."""
        existing = await cls.get_by_owner(db, owner_id)
        if existing is not None:
            return existing
        return await cls._create_seeded_profile(
            db,
            owner_id,
            _SeedSpec(
                "My Household",
                family_size=4,
                has_elderly=False,
                commute_distance_km=14.0,
            ),
        )

    @classmethod
    async def ensure_demo_profile(
        cls,
        db: AsyncSession,
        owner_id: UUID,
    ) -> HouseholdProfile:
        """Ensure the 1-click Demo Household has rich, realistic settings."""
        existing = await cls.get_by_owner(db, owner_id)
        if existing is not None:
            return existing
        return await cls._create_seeded_profile(
            db,
            owner_id,
            _SeedSpec(
                "Sharma Residence — Dwarka",
                family_size=5,
                has_elderly=True,
                commute_distance_km=18.0,
            ),
        )

    @classmethod
    async def upsert(
        cls,
        db: AsyncSession,
        owner_id: UUID,
        payload: HouseholdProfileUpsert,
    ) -> HouseholdProfile:
        """Create or update the authenticated user's household profile."""
        resolved = await resolve_city_coordinates(payload.city)
        profile = await cls.get_by_owner(db, owner_id)
        city_changed = (
            profile is not None
            and resolved.name.strip().lower() != profile.city.strip().lower()
        )
        if city_changed or payload.latitude is None or payload.longitude is None:
            latitude, longitude = resolved.latitude, resolved.longitude
        else:
            latitude, longitude = payload.latitude, payload.longitude

        if profile is None:
            profile = HouseholdProfile(owner_id=owner_id)
            db.add(profile)

        profile.household_name = payload.household_name
        profile.city = resolved.name
        profile.latitude = latitude
        profile.longitude = longitude
        profile.family_size = payload.family_size
        profile.has_kids = payload.has_kids
        profile.has_elderly = payload.has_elderly
        profile.commute_mode = payload.commute_mode.value
        profile.commute_distance_km = payload.commute_distance_km
        profile.cooking_fuel = payload.cooking_fuel.value
        profile.budget_tier = payload.budget_tier.value

        await db.flush()
        await db.refresh(profile)
        return profile
