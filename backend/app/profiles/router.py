"""FastAPI router for household profile management and reference cities."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.models import User
from app.auth.tokens import get_current_user
from app.database import get_db
from app.profiles.cities import REFERENCE_CITIES
from app.profiles.schemas import (
    CityOptionResponse,
    HouseholdProfileResponse,
    HouseholdProfileUpsert,
)
from app.profiles.service import ProfileService
from app.shared.security import rate_limit

router = APIRouter(prefix="/profiles", tags=["Household Profile"])


@router.get(
    "/cities",
    response_model=list[CityOptionResponse],
    dependencies=[Depends(rate_limit(max_requests=60, scope="profile_cities"))],
)
async def list_reference_cities() -> list[CityOptionResponse]:
    """Return curated city coordinates for onboarding location selection."""
    return [
        CityOptionResponse(
            name=city.name,
            state=city.state,
            latitude=city.latitude,
            longitude=city.longitude,
        )
        for city in REFERENCE_CITIES
    ]


@router.get("/me", response_model=HouseholdProfileResponse)
async def get_my_profile(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> HouseholdProfileResponse:
    """Return the authenticated user's household profile."""
    profile = await ProfileService.get_or_create_default(db, current_user.id)
    return HouseholdProfileResponse.model_validate(profile)


@router.put("/me", response_model=HouseholdProfileResponse)
async def update_my_profile(
    payload: HouseholdProfileUpsert,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> HouseholdProfileResponse:
    """Create or update household profile preferences."""
    profile = await ProfileService.upsert(db, current_user.id, payload)
    return HouseholdProfileResponse.model_validate(profile)
