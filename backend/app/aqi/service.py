"""AQI aggregation service turning live Open-Meteo readings into CPCB NAQI."""

from __future__ import annotations

import asyncio
import time
from contextlib import AbstractAsyncContextManager, nullcontext
from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.aqi.client import OpenMeteoClient
from app.aqi.schemas import (
    AQIForecastResponse,
    AQIPreviewResponse,
    HourlyForecastPoint,
    IndiaMapCityReading,
    IndiaMapResponse,
)
from app.indoor.schemas import (
    IncenseUsage,
    IndoorSimulationRequest,
    PurifierLevel,
    WindowState,
)
from app.indoor.simulator import compute_indoor_pm25
from app.profiles.cities import (
    REFERENCE_CITIES,
    CityReference,
    resolve_city_coordinates,
)
from app.profiles.models import HouseholdProfile
from app.profiles.schemas import CommuteMode, CookingFuel
from app.profiles.service import ProfileService
from app.routines.window_finder import find_cleanest_ventilation_window
from app.shared.exceptions import ExternalProviderError
from app.shared.naqi import NAQIBand, compute_composite_naqi, compute_naqi_from_pm25
from app.swaps.calculator import compute_commute_swap
from app.swaps.schemas import SwapComparisonRequest

_CACHE_TTL_SECONDS = 120.0
_MAX_CACHE_ENTRIES = 256
_PREVIEW_DISTANCE_KM = 14.0
_MAP_MAX_CONCURRENCY = 10
_MAP_HTTP_TIMEOUT_SECONDS = 10.0
_FORECAST_CACHE: dict[tuple[str, float, float], tuple[float, AQIForecastResponse]] = {}


def _prune_cache(now: float) -> None:
    """Evict expired entries and enforce bounded memory size on forecast cache."""
    expired = [
        key
        for key, (cached_at, _) in _FORECAST_CACHE.items()
        if now - cached_at >= _CACHE_TTL_SECONDS
    ]
    for key in expired:
        del _FORECAST_CACHE[key]
    while len(_FORECAST_CACHE) >= _MAX_CACHE_ENTRIES:
        oldest_key = next(iter(_FORECAST_CACHE))
        del _FORECAST_CACHE[oldest_key]

_BAND_ADVISORIES: dict[NAQIBand, str] = {
    NAQIBand.GOOD: (
        "Clean air across the zone. Natural ventilation and outdoor play are safe."
    ),
    NAQIBand.SATISFACTORY: (
        "Acceptable air quality. Sensitive groups may monitor heavy exertion."
    ),
    NAQIBand.MODERATE: (
        "Moderate particulate load. Limit prolonged outdoor exertion for elders."
    ),
    NAQIBand.POOR: (
        "Poor air quality. Seal windows during peak traffic and filter indoor air."
    ),
    NAQIBand.VERY_POOR: (
        "Very Poor winter smog. Avoid outdoor exercise; use N95 and HEPA indoors."
    ),
    NAQIBand.SEVERE: (
        "Severe pollution emergency. Stay indoors with filtration; avoid exposure."
    ),
}


def clear_forecast_cache() -> None:
    """Reset the in-memory forecast cache."""
    _FORECAST_CACHE.clear()


@dataclass(frozen=True, slots=True)
class ForecastQueryOptions:
    """Optional overrides for live forecast retrieval."""

    force_refresh: bool = False
    http_client: httpx.AsyncClient | None = None
    use_cache: bool = True


class AQIService:
    """Compute real-time CPCB NAQI and 48h forecast metrics."""

    @classmethod
    async def get_forecast(
        cls,
        city: str,
        latitude: float,
        longitude: float,
        options: ForecastQueryOptions | None = None,
    ) -> AQIForecastResponse:
        """Fetch live hourly pollutants and compute NAQI scores and advisories."""
        opts = options or ForecastQueryOptions()
        cache_key = (city.strip().lower(), round(latitude, 4), round(longitude, 4))
        now = time.monotonic()
        if not opts.force_refresh and opts.use_cache and cache_key in _FORECAST_CACHE:
            cached_at, cached_value = _FORECAST_CACHE[cache_key]
            if now - cached_at < _CACHE_TTL_SECONDS:
                return cached_value

        client = OpenMeteoClient(http_client=opts.http_client)
        series = await client.fetch_hourly(latitude, longitude)

        points: list[HourlyForecastPoint] = []
        for row in series.hourly:
            naqi, dominant, band = compute_composite_naqi(
                pm25=row["pm25"],
                pm10=row["pm10"],
                no2=row["no2"],
                o3=row["o3"],
            )
            ts = row["timestamp"]
            points.append(
                HourlyForecastPoint(
                    timestamp=ts,
                    hour_label=ts.strftime("%H:%M"),
                    pm25=row["pm25"],
                    pm10=row["pm10"],
                    no2=row["no2"],
                    o3=row["o3"],
                    naqi=naqi,
                    dominant_pollutant=dominant,
                    band=band,
                )
            )

        curr_naqi, curr_dominant, curr_band = compute_composite_naqi(
            pm25=series.current["pm25"],
            pm10=series.current["pm10"],
            no2=series.current["no2"],
            o3=series.current["o3"],
        )
        forecast = AQIForecastResponse(
            city=city,
            latitude=latitude,
            longitude=longitude,
            source=series.source,
            fetched_at=datetime.now(UTC),
            current_naqi=curr_naqi,
            current_band=curr_band,
            dominant_pollutant=curr_dominant,
            current_pm25=series.current["pm25"],
            current_pm10=series.current["pm10"],
            health_advisory=_BAND_ADVISORIES[curr_band],
            hourly=points,
        )
        if opts.use_cache:
            _prune_cache(now)
            _FORECAST_CACHE[cache_key] = (now, forecast)
        return forecast

    @classmethod
    async def get_household_forecast(
        cls,
        db: AsyncSession,
        owner_id: UUID,
        profile: HouseholdProfile | None = None,
    ) -> tuple[HouseholdProfile, AQIForecastResponse]:
        """Resolve a user's household profile and return its live AQI forecast."""
        resolved_profile = profile or await ProfileService.get_or_create_default(
            db, owner_id
        )
        forecast = await cls.get_forecast(
            resolved_profile.city,
            resolved_profile.latitude,
            resolved_profile.longitude,
        )
        return resolved_profile, forecast

    @classmethod
    async def get_preview(
        cls,
        city: str,
        options: ForecastQueryOptions | None = None,
    ) -> AQIPreviewResponse:
        """Compute live landing-page city air summary from Open-Meteo and engines."""
        opts = options or ForecastQueryOptions()
        resolved = await resolve_city_coordinates(city, http_client=opts.http_client)
        forecast = await cls.get_forecast(
            resolved.name,
            resolved.latitude,
            resolved.longitude,
            options=opts,
        )
        cleanest = find_cleanest_ventilation_window(forecast.hourly)
        indoor_pm25 = compute_indoor_pm25(
            forecast.current_pm25,
            IndoorSimulationRequest(
                window_state=WindowState.CLOSED,
                purifier_level=PurifierLevel.HIGH,
                cooking_fuel=CookingFuel.INDUCTION,
                incense_usage=IncenseUsage.NONE,
                exhaust_fan_on=True,
            ),
        )
        commute_swap = compute_commute_swap(
            SwapComparisonRequest(
                current_commute=CommuteMode.CAR_PETROL,
                target_commute=CommuteMode.METRO,
                daily_distance_km=_PREVIEW_DISTANCE_KM,
                current_cooking=CookingFuel.LPG,
                target_cooking=CookingFuel.INDUCTION,
            ),
            forecast.current_pm25,
        )
        return AQIPreviewResponse(
            city=resolved.name,
            latitude=resolved.latitude,
            longitude=resolved.longitude,
            source=forecast.source,
            fetched_at=forecast.fetched_at,
            naqi=forecast.current_naqi,
            band=forecast.current_band,
            dominant_pollutant=forecast.dominant_pollutant,
            pm25=forecast.current_pm25,
            pm10=forecast.current_pm10,
            cleanest_window=f"{cleanest.start_hour} - {cleanest.end_hour}",
            indoor_with_hepa=compute_naqi_from_pm25(indoor_pm25),
            metro_co2e_year=round(commute_swap.co2e_saved_kg_per_year),
        )

    @classmethod
    async def get_point_reading(
        cls,
        latitude: float,
        longitude: float,
        label: str | None = None,
        options: ForecastQueryOptions | None = None,
    ) -> IndiaMapCityReading:
        """Fetch live AQI reading for any arbitrary geographic coordinate."""
        default_label = f"{latitude:.2f}°N, {longitude:.2f}°E"
        coord_label = label.strip() if label and label.strip() else default_label
        forecast = await cls.get_forecast(
            coord_label,
            latitude,
            longitude,
            options=options,
        )
        return IndiaMapCityReading(
            city=coord_label,
            state="Custom Pin",
            latitude=latitude,
            longitude=longitude,
            naqi=forecast.current_naqi,
            band=forecast.current_band,
            dominant_pollutant=forecast.dominant_pollutant,
            pm25=forecast.current_pm25,
            pm10=forecast.current_pm10,
        )

    @classmethod
    async def _fetch_map_city(
        cls,
        ref: CityReference,
        sem: asyncio.Semaphore,
        options: ForecastQueryOptions,
    ) -> IndiaMapCityReading:
        """Fetch single city reading under bounded concurrency for map assembly."""
        async with sem:
            fc = await cls.get_forecast(
                ref.name,
                ref.latitude,
                ref.longitude,
                options=options,
            )
        return IndiaMapCityReading(
            city=ref.name,
            state=ref.state,
            latitude=ref.latitude,
            longitude=ref.longitude,
            naqi=fc.current_naqi,
            band=fc.current_band,
            dominant_pollutant=fc.dominant_pollutant,
            pm25=fc.current_pm25,
            pm10=fc.current_pm10,
        )

    @classmethod
    async def get_india_map(
        cls,
        options: ForecastQueryOptions | None = None,
    ) -> IndiaMapResponse:
        """Fetch live NAQI telemetry across Indian cities using a pooled HTTP client."""
        opts = options or ForecastQueryOptions()
        sem = asyncio.Semaphore(_MAP_MAX_CONCURRENCY)
        pool_cm: AbstractAsyncContextManager[httpx.AsyncClient] = (
            nullcontext(opts.http_client)
            if opts.http_client is not None
            else httpx.AsyncClient(timeout=_MAP_HTTP_TIMEOUT_SECONDS)
        )
        async with pool_cm as pool:
            pooled_opts = ForecastQueryOptions(
                force_refresh=opts.force_refresh,
                http_client=pool,
                use_cache=opts.use_cache,
            )
            raw_results = await asyncio.gather(
                *(
                    cls._fetch_map_city(ref, sem, pooled_opts)
                    for ref in REFERENCE_CITIES
                ),
                return_exceptions=True,
            )

        readings = [
            item for item in raw_results if isinstance(item, IndiaMapCityReading)
        ]
        if not readings:
            msg = "Live air quality data for India is unavailable right now."
            raise ExternalProviderError(msg)

        return IndiaMapResponse(
            source="open_meteo",
            fetched_at=datetime.now(UTC),
            cities=readings,
        )
