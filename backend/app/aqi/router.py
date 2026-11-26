"""FastAPI router serving current AQI telemetry and 48-hour forecast."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.aqi.schemas import (
    AQIForecastResponse,
    AQIPreviewResponse,
    IndiaMapCityReading,
    IndiaMapResponse,
)
from app.aqi.service import AQIService, ForecastQueryOptions
from app.auth.models import User
from app.auth.tokens import get_current_user
from app.database import get_db
from app.profiles.cities import resolve_city_coordinates
from app.profiles.service import ProfileService
from app.shared.exceptions import AppError
from app.shared.security import rate_limit, sanitize_required_text

router = APIRouter(prefix="/aqi", tags=["AQI Forecast"])
_HTTP_UNPROCESSABLE = 422


def _sanitize_query_text(raw: str | None, field_label: str) -> str | None:
    """Clean optional query text and surface validation failures cleanly."""
    if raw is None:
        return None
    try:
        return sanitize_required_text(raw, field_label=field_label)
    except ValueError as exc:
        raise AppError(str(exc), status_code=_HTTP_UNPROCESSABLE) from exc


@router.get(
    "/preview",
    response_model=AQIPreviewResponse,
    dependencies=[Depends(rate_limit(max_requests=60, scope="aqi_preview"))],
)
async def get_public_aqi_preview(
    city: Annotated[str, Query(min_length=2, max_length=80)] = "Delhi NCR",
    *,
    refresh: bool = False,
) -> AQIPreviewResponse:
    """Return live public NAQI summary and guidance for any requested city."""
    clean_city = _sanitize_query_text(city, "City") or "Delhi NCR"
    return await AQIService.get_preview(
        clean_city,
        options=ForecastQueryOptions(force_refresh=refresh),
    )


@router.get(
    "/india-map",
    response_model=IndiaMapResponse,
    dependencies=[Depends(rate_limit(max_requests=30, scope="aqi_india_map"))],
)
async def get_india_air_map(refresh: bool = False) -> IndiaMapResponse:
    """Return live NAQI telemetry across Indian cities for interactive mapping."""
    return await AQIService.get_india_map(
        options=ForecastQueryOptions(force_refresh=refresh),
    )


@router.get(
    "/point",
    response_model=IndiaMapCityReading,
    dependencies=[Depends(rate_limit(max_requests=45, scope="aqi_point"))],
)
async def get_point_air_reading(
    lat: Annotated[float, Query(ge=-90.0, le=90.0)],
    lon: Annotated[float, Query(ge=-180.0, le=180.0)],
    label: Annotated[str | None, Query(min_length=2, max_length=80)] = None,
    *,
    refresh: bool = False,
) -> IndiaMapCityReading:
    """Return live NAQI telemetry for any geographic coordinate on the map."""
    clean_label = _sanitize_query_text(label, "Label")
    return await AQIService.get_point_reading(
        latitude=lat,
        longitude=lon,
        label=clean_label,
        options=ForecastQueryOptions(force_refresh=refresh),
    )


@router.get("/forecast", response_model=AQIForecastResponse)
async def get_aqi_forecast(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    city: Annotated[str | None, Query(min_length=2, max_length=80)] = None,
    *,
    refresh: bool = False,
) -> AQIForecastResponse:
    """Return real-time NAQI and 48h hourly forecast for user's city or override."""
    profile = await ProfileService.get_or_create_default(db, current_user.id)
    clean_city = _sanitize_query_text(city, "City")
    if clean_city:
        resolved = await resolve_city_coordinates(clean_city)
        target_city = resolved.name
        lat, lon = resolved.latitude, resolved.longitude
    else:
        target_city = profile.city
        lat, lon = profile.latitude, profile.longitude

    return await AQIService.get_forecast(
        target_city,
        lat,
        lon,
        options=ForecastQueryOptions(force_refresh=refresh),
    )
