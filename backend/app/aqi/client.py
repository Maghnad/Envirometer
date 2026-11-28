"""Live Open-Meteo Air Quality API client returning current and 48h pollutant series."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any, TypedDict

import httpx

from app.config import get_settings
from app.shared.exceptions import ExternalProviderError
from app.shared.http_client import HttpRequestOptions, request_json

logger = logging.getLogger("envirometer.aqi")
_FORECAST_HOURS = 48
_FORECAST_DAYS = 3
_HOUR_PREFIX_LEN = 13
_DEFAULT_PM10_MULTIPLIER = 1.45
_DEFAULT_NO2_FALLBACK = 36.0
_DEFAULT_O3_FALLBACK = 42.0
_GOOGLE_AIR_QUALITY_URL = (
    "https://airquality.googleapis.com/v1/currentConditions:lookup"
)


class PollutantSample(TypedDict):
    """Typed pollutant reading at a single UTC timestamp."""

    timestamp: datetime
    pm25: float
    pm10: float
    no2: float
    o3: float


@dataclass(frozen=True, slots=True)
class OpenMeteoSeries:
    """Structured live telemetry series parsed from Open-Meteo responses."""

    source: str
    current: PollutantSample
    hourly: list[PollutantSample]


class OpenMeteoClient:
    """Async air-quality fetcher returning live current and 48h pollutant series."""

    def __init__(self, http_client: httpx.AsyncClient | None = None) -> None:
        """Initialize client with settings and optional injected AsyncClient."""
        self.settings = get_settings()
        self._http_client = http_client

    async def fetch_hourly(
        self,
        latitude: float,
        longitude: float,
    ) -> OpenMeteoSeries:
        """Fetch live current + 48h air quality data from Open-Meteo."""
        params = {
            "latitude": f"{latitude:.4f}",
            "longitude": f"{longitude:.4f}",
            "current": "pm2_5,pm10,nitrogen_dioxide,ozone",
            "hourly": "pm2_5,pm10,nitrogen_dioxide,ozone",
            "forecast_days": str(_FORECAST_DAYS),
            "timezone": "auto",
        }
        try:
            raw = await self._request_json(params)
            hourly = self._parse_open_meteo(raw)
            if not hourly:
                msg = "Open-Meteo returned an empty air-quality forecast."
                raise ExternalProviderError(msg)
            google_current = await self._fetch_google_current(latitude, longitude)
            if google_current is not None:
                return OpenMeteoSeries(
                    source="google_air_quality+open_meteo",
                    current=google_current,
                    hourly=hourly,
                )
            current = self._parse_current_reading(raw, hourly[0])
            return OpenMeteoSeries(
                source="open_meteo",
                current=current,
                hourly=hourly,
            )
        except ExternalProviderError:
            raise
        except (httpx.HTTPError, KeyError, TypeError, ValueError) as exc:
            msg = "Live air quality data from Open-Meteo is unavailable. Please retry."
            raise ExternalProviderError(msg) from exc

    async def _request_json(self, params: dict[str, str]) -> dict[str, Any]:
        """Execute GET request against Open-Meteo air quality endpoint."""
        return await request_json(
            "GET",
            self.settings.open_meteo_base_url,
            HttpRequestOptions(
                params=params,
                timeout=self.settings.open_meteo_timeout_seconds,
                http_client=self._http_client,
            ),
        )

    async def _fetch_google_current(
        self,
        latitude: float,
        longitude: float,
    ) -> PollutantSample | None:
        """Fetch hyperlocal current conditions via Google Air Quality API."""
        api_key = self.settings.google_maps_api_key.strip()
        if not api_key:
            return None

        headers = {"Content-Type": "application/json", "x-goog-api-key": api_key}
        payload: dict[str, Any] = {
            "location": {"latitude": latitude, "longitude": longitude},
            "extraComputations": ["POLLUTANT_CONCENTRATION"],
        }
        try:
            raw = await request_json(
                "POST",
                _GOOGLE_AIR_QUALITY_URL,
                HttpRequestOptions(
                    json_body=payload,
                    headers=headers,
                    timeout=self.settings.open_meteo_timeout_seconds,
                    http_client=self._http_client,
                ),
            )
        except (httpx.HTTPError, ValueError) as exc:
            logger.warning("Google Air Quality fallback to Open-Meteo: %s", exc)
            return None

        return self._parse_google_current(raw)

    @staticmethod
    def _parse_google_current(raw: dict[str, Any]) -> PollutantSample | None:
        """Extract PM2.5/PM10/NO2/O3 values from Google Air Quality JSON."""
        pollutants = raw.get("pollutants")
        if not isinstance(pollutants, list):
            return None
        by_code: dict[str, float] = {}
        for item in pollutants:
            if not isinstance(item, dict):
                continue
            code = str(item.get("code", "")).lower()
            conc = item.get("concentration")
            val = conc.get("value") if isinstance(conc, dict) else None
            if isinstance(val, (int, float)):
                by_code[code] = round(float(val), 1)
        if "pm25" not in by_code:
            return None
        pm25 = by_code["pm25"]
        return {
            "timestamp": datetime.now(UTC),
            "pm25": pm25,
            "pm10": by_code.get("pm10", round(pm25 * _DEFAULT_PM10_MULTIPLIER, 1)),
            "no2": by_code.get("no2", _DEFAULT_NO2_FALLBACK),
            "o3": by_code.get("o3", _DEFAULT_O3_FALLBACK),
        }

    @staticmethod
    def _value_at(
        values: list[float | None],
        idx: int,
        fallback: float,
    ) -> float:
        """Read hourly pollutant value at index or return calibrated fallback."""
        if idx < len(values):
            raw_val = values[idx]
            if raw_val is not None:
                return round(float(raw_val), 1)
        return round(fallback, 1)

    @classmethod
    def _parse_current_reading(
        cls,
        raw: dict[str, Any],
        fallback_row: PollutantSample,
    ) -> PollutantSample:
        """Parse Open-Meteo 'current' measurement object with fallback to first slot."""
        current = raw.get("current")
        if not isinstance(current, dict) or current.get("pm2_5") is None:
            return fallback_row

        pm25_val = round(float(current["pm2_5"]), 1)
        raw_pm10 = current.get("pm10")
        raw_no2 = current.get("nitrogen_dioxide")
        raw_o3 = current.get("ozone")
        time_str = current.get("time")
        ts = (
            datetime.fromisoformat(str(time_str)).replace(tzinfo=UTC)
            if isinstance(time_str, str)
            else fallback_row["timestamp"]
        )
        return {
            "timestamp": ts,
            "pm25": pm25_val,
            "pm10": round(float(raw_pm10), 1)
            if raw_pm10 is not None
            else round(pm25_val * _DEFAULT_PM10_MULTIPLIER, 1),
            "no2": round(float(raw_no2), 1)
            if raw_no2 is not None
            else _DEFAULT_NO2_FALLBACK,
            "o3": round(float(raw_o3), 1)
            if raw_o3 is not None
            else _DEFAULT_O3_FALLBACK,
        }

    @staticmethod
    def _find_start_index(times: list[str], current_time_raw: object) -> int:
        """Locate the index matching Open-Meteo's current local hour."""
        if (
            not isinstance(current_time_raw, str)
            or len(current_time_raw) < _HOUR_PREFIX_LEN
        ):
            return 0
        hour_prefix = current_time_raw[:_HOUR_PREFIX_LEN]
        for idx, time_str in enumerate(times):
            if time_str[:_HOUR_PREFIX_LEN] >= hour_prefix:
                return idx
        return 0

    @classmethod
    def _parse_open_meteo(cls, raw: dict[str, Any]) -> list[PollutantSample]:
        """Transform Open-Meteo parallel hourly arrays into upcoming 48h rows."""
        hourly = raw.get("hourly", {})
        times: list[str] = hourly.get("time", [])
        pm25_vals: list[float | None] = hourly.get("pm2_5", [])
        pm10_vals: list[float | None] = hourly.get("pm10", [])
        no2_vals: list[float | None] = hourly.get("nitrogen_dioxide", [])
        o3_vals: list[float | None] = hourly.get("ozone", [])

        current_obj = raw.get("current")
        current_time = (
            current_obj.get("time") if isinstance(current_obj, dict) else None
        )
        start_idx = cls._find_start_index(times, current_time)

        rows: list[PollutantSample] = []
        end_idx = min(len(times), start_idx + _FORECAST_HOURS)
        for idx in range(start_idx, end_idx):
            pm25 = pm25_vals[idx] if idx < len(pm25_vals) else None
            if pm25 is None:
                continue
            pm25_val = round(float(pm25), 1)
            rows.append(
                {
                    "timestamp": datetime.fromisoformat(times[idx]).replace(tzinfo=UTC),
                    "pm25": pm25_val,
                    "pm10": cls._value_at(
                        pm10_vals, idx, pm25_val * _DEFAULT_PM10_MULTIPLIER
                    ),
                    "no2": cls._value_at(no2_vals, idx, _DEFAULT_NO2_FALLBACK),
                    "o3": cls._value_at(o3_vals, idx, _DEFAULT_O3_FALLBACK),
                }
            )
        return rows
