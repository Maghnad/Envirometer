from __future__ import annotations

import httpx
import pytest

from app.aqi.client import OpenMeteoClient
from app.aqi.service import AQIService, ForecastQueryOptions, _prune_cache
from app.profiles.cities import resolve_city_coordinates
from app.shared.exceptions import ExternalProviderError, NotFoundError


@pytest.mark.asyncio
async def test_open_meteo_client_parsing_and_error_handling() -> None:
    def _ok_handler(_request: httpx.Request) -> httpx.Response:
        times = [f"2026-11-27T{hour:02d}:00" for hour in range(24)] + [
            f"2026-11-28T{hour:02d}:00" for hour in range(24)
        ]
        pm25 = [120.0 + idx for idx in range(48)]
        return httpx.Response(
            200,
            json={
                "current": {
                    "time": "2026-11-27T05:00",
                    "pm2_5": 140.0,
                    "pm10": None,
                    "nitrogen_dioxide": None,
                    "ozone": None,
                },
                "hourly": {
                    "time": times,
                    "pm2_5": pm25,
                    "pm10": [],
                    "nitrogen_dioxide": [],
                    "ozone": [],
                },
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(_ok_handler)) as http:
        series = await OpenMeteoClient(http_client=http).fetch_hourly(28.61, 77.20)
        assert series.source == "open_meteo"
        assert series.current["pm25"] == 140.0
        assert series.current["pm10"] == round(140.0 * 1.45, 1)
        assert len(series.hourly) == 43  # Sliced from 05:00 onward

    def _empty_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"hourly": {"time": [], "pm2_5": []}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(_empty_handler)) as http:
        with pytest.raises(ExternalProviderError):
            await OpenMeteoClient(http_client=http).fetch_hourly(28.61, 77.20)

    def _fail_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(503, text="down")

    async with httpx.AsyncClient(transport=httpx.MockTransport(_fail_handler)) as http:
        with pytest.raises(ExternalProviderError):
            await OpenMeteoClient(http_client=http).fetch_hourly(28.61, 77.20)
        with pytest.raises(ExternalProviderError):
            opts = ForecastQueryOptions(http_client=http)
            await AQIService.get_india_map(options=opts)


@pytest.mark.asyncio
async def test_dynamic_geocoding_and_cache_control() -> None:
    preset = await resolve_city_coordinates("Delhi NCR")
    assert preset.latitude == 28.6139

    def _geo_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "results": [
                    {
                        "name": "Coimbatore",
                        "admin1": "Tamil Nadu",
                        "latitude": 11.0168,
                        "longitude": 76.9558,
                    }
                ]
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(_geo_handler)) as http:
        custom = await resolve_city_coordinates("Coimbatore", http_client=http)
        assert custom.name == "Coimbatore"
        assert custom.state == "Tamil Nadu"

    def _missing_geo(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"results": []})

    async with httpx.AsyncClient(transport=httpx.MockTransport(_missing_geo)) as http:
        with pytest.raises(NotFoundError):
            await resolve_city_coordinates("AtlantisNowhere", http_client=http)

    def _err_geo(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, text="boom")

    async with httpx.AsyncClient(transport=httpx.MockTransport(_err_geo)) as http:
        with pytest.raises(ExternalProviderError):
            await resolve_city_coordinates("PuneCityLookup", http_client=http)

    fc1 = await AQIService.get_forecast("Mumbai", 19.076, 72.8777)
    fc2 = await AQIService.get_forecast("Mumbai", 19.076, 72.8777)
    assert fc1.fetched_at == fc2.fetched_at
    _prune_cache(1e12)


@pytest.mark.asyncio
async def test_google_air_quality_and_geocoding_integration(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.config import get_settings

    monkeypatch.setenv("GOOGLE_MAPS_API_KEY", "test-gmaps-key")
    get_settings.cache_clear()

    def _google_handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if "airquality.googleapis.com" in url:
            return httpx.Response(
                200,
                json={
                    "pollutants": [
                        {"code": "pm25", "concentration": {"value": 92.4}},
                        {"code": "pm10", "concentration": {"value": 135.0}},
                    ]
                },
            )
        if "maps.googleapis.com/maps/api/geocode" in url:
            loc = {"lat": 12.2958, "lng": 76.6394}
            return httpx.Response(
                200,
                json={
                    "results": [
                        {
                            "formatted_address": "Mysuru, Karnataka, India",
                            "geometry": {"location": loc},
                        }
                    ]
                },
            )
        return httpx.Response(
            200,
            json={
                "current": {"time": "2026-11-27T01:00", "pm2_5": 88.0},
                "hourly": {
                    "time": ["2026-11-27T01:00", "2026-11-27T02:00"],
                    "pm2_5": [88.0, 84.0],
                },
            },
        )

    transport = httpx.MockTransport(_google_handler)
    async with httpx.AsyncClient(transport=transport) as http:
        resolved = await resolve_city_coordinates("Mysuru", http_client=http)
        assert resolved.name == "Mysuru"
        assert resolved.state == "Karnataka"

        series = await OpenMeteoClient(http_client=http).fetch_hourly(12.2958, 76.6394)
        assert series.source == "google_air_quality+open_meteo"
        assert series.current["pm25"] == 92.4
