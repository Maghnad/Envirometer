"""Pydantic contracts for real-time AQI snapshots and 48-hour forecasts."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel

from app.shared.naqi import NAQIBand


class HourlyForecastPoint(BaseModel):
    """Single hourly pollutant reading and calculated CPCB NAQI telemetry."""

    timestamp: datetime
    hour_label: str
    pm25: float
    pm10: float
    no2: float
    o3: float
    naqi: int
    dominant_pollutant: str
    band: NAQIBand


class AQIForecastResponse(BaseModel):
    """Current AQI summary paired with 48 hourly forecast readings."""

    city: str
    latitude: float
    longitude: float
    source: str
    fetched_at: datetime
    current_naqi: int
    current_band: NAQIBand
    dominant_pollutant: str
    current_pm25: float
    current_pm10: float
    health_advisory: str
    hourly: list[HourlyForecastPoint]


class AQIPreviewResponse(BaseModel):
    """Live unauthenticated summary card computed from Open-Meteo and engines."""

    city: str
    latitude: float
    longitude: float
    source: str
    fetched_at: datetime
    naqi: int
    band: NAQIBand
    dominant_pollutant: str
    pm25: float
    pm10: float
    cleanest_window: str
    indoor_with_hepa: int
    metro_co2e_year: int


class IndiaMapCityReading(BaseModel):
    """Live air-quality telemetry point for an Indian city on the map."""

    city: str
    state: str
    latitude: float
    longitude: float
    naqi: int
    band: NAQIBand
    dominant_pollutant: str
    pm25: float
    pm10: float


class IndiaMapResponse(BaseModel):
    """Live multi-city India air-quality snapshot for interactive map grading."""

    source: str
    fetched_at: datetime
    cities: list[IndiaMapCityReading]
