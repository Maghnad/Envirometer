"""Curated city coordinate presets plus live Open-Meteo geocoding lookup."""

from __future__ import annotations

from dataclasses import dataclass

import httpx

from app.config import get_settings
from app.shared.exceptions import ExternalProviderError, NotFoundError


@dataclass(frozen=True, slots=True)
class CityReference:
    """Geographic coordinates for quick city selection or geocoded locations."""

    name: str
    state: str
    latitude: float
    longitude: float


REFERENCE_CITIES: tuple[CityReference, ...] = (
    CityReference("Leh", "Ladakh", 34.1526, 77.5771),
    CityReference("Srinagar", "Jammu & Kashmir", 34.0837, 74.7973),
    CityReference("Jammu", "Jammu & Kashmir", 32.7266, 74.8570),
    CityReference("Shimla", "Himachal Pradesh", 31.1048, 77.1734),
    CityReference("Amritsar", "Punjab", 31.6340, 74.8723),
    CityReference("Chandigarh", "Chandigarh", 30.7333, 76.7794),
    CityReference("Dehradun", "Uttarakhand", 30.3165, 78.0322),
    CityReference("Delhi NCR", "Delhi", 28.6139, 77.2090),
    CityReference("Gurugram", "Haryana", 28.4595, 77.0266),
    CityReference("Noida", "Uttar Pradesh", 28.5355, 77.3910),
    CityReference("Jaipur", "Rajasthan", 26.9124, 75.7873),
    CityReference("Jodhpur", "Rajasthan", 26.2389, 73.0243),
    CityReference("Lucknow", "Uttar Pradesh", 26.8467, 80.9462),
    CityReference("Kanpur", "Uttar Pradesh", 26.4499, 80.3319),
    CityReference("Varanasi", "Uttar Pradesh", 25.3176, 82.9739),
    CityReference("Patna", "Bihar", 25.5941, 85.1376),
    CityReference("Siliguri", "West Bengal", 26.7271, 88.3953),
    CityReference("Guwahati", "Assam", 26.1445, 91.7362),
    CityReference("Shillong", "Meghalaya", 25.5788, 91.8933),
    CityReference("Imphal", "Manipur", 24.8170, 93.9368),
    CityReference("Agartala", "Tripura", 23.8315, 91.2868),
    CityReference("Ranchi", "Jharkhand", 23.3441, 85.3096),
    CityReference("Kolkata", "West Bengal", 22.5726, 88.3639),
    CityReference("Bhopal", "Madhya Pradesh", 23.2599, 77.4126),
    CityReference("Indore", "Madhya Pradesh", 22.7196, 75.8577),
    CityReference("Raipur", "Chhattisgarh", 21.2514, 81.6296),
    CityReference("Bhubaneswar", "Odisha", 20.2961, 85.8245),
    CityReference("Ahmedabad", "Gujarat", 23.0225, 72.5714),
    CityReference("Surat", "Gujarat", 21.1702, 72.8311),
    CityReference("Nagpur", "Maharashtra", 21.1458, 79.0882),
    CityReference("Mumbai", "Maharashtra", 19.0760, 72.8777),
    CityReference("Pune", "Maharashtra", 18.5204, 73.8567),
    CityReference("Hyderabad", "Telangana", 17.3850, 78.4867),
    CityReference("Visakhapatnam", "Andhra Pradesh", 17.6868, 83.2185),
    CityReference("Panaji", "Goa", 15.4909, 73.8278),
    CityReference("Bengaluru", "Karnataka", 12.9716, 77.5946),
    CityReference("Chennai", "Tamil Nadu", 13.0827, 80.2707),
    CityReference("Madurai", "Tamil Nadu", 9.9252, 78.1198),
    CityReference("Kochi", "Kerala", 9.9312, 76.2673),
    CityReference("Thiruvananthapuram", "Kerala", 8.5241, 76.9366),
)


def find_preset_city(city_name: str) -> CityReference | None:
    """Find a matching preset city without falling back to unrelated defaults."""
    normalized = city_name.strip().lower()
    for city in REFERENCE_CITIES:
        if city.name.lower() == normalized:
            return city
    return None


def _parse_geocoding_hit(raw: dict[str, object]) -> CityReference | None:
    """Extract CityReference from Open-Meteo geocoding JSON payload."""
    results = raw.get("results")
    if not isinstance(results, list) or not results:
        return None
    first = results[0]
    if not isinstance(first, dict):
        return None
    lat = first.get("latitude")
    lon = first.get("longitude")
    name = first.get("name")
    if (
        not isinstance(lat, (int, float))
        or not isinstance(lon, (int, float))
        or not isinstance(name, str)
    ):
        return None
    admin1 = first.get("admin1")
    country = first.get("country")
    region = str(admin1 or country or "")
    return CityReference(
        name=name,
        state=region,
        latitude=float(lat),
        longitude=float(lon),
    )


_GOOGLE_GEOCODE_URL = "https://maps.googleapis.com/maps/api/geocode/json"


async def _http_get_json(
    url: str,
    params: dict[str, str],
    timeout: float,
    http_client: httpx.AsyncClient | None,
) -> dict[str, object]:
    """Execute HTTP GET and decode JSON dictionary safely."""
    if http_client is not None:
        resp = await http_client.get(url, params=params, timeout=timeout)
        resp.raise_for_status()
        parsed: dict[str, object] = resp.json()
        return parsed

    async with httpx.AsyncClient(timeout=timeout) as client:
        resp = await client.get(url, params=params)
        resp.raise_for_status()
        parsed_own: dict[str, object] = resp.json()
        return parsed_own


def _parse_google_geocode_hit(
    payload: dict[str, object],
    fallback_city: str,
) -> CityReference | None:
    """Extract CityReference from Google Maps Geocoding JSON payload."""
    results = payload.get("results")
    first = results[0] if isinstance(results, list) and results else None
    geom = first.get("geometry") if isinstance(first, dict) else None
    loc = geom.get("location") if isinstance(geom, dict) else None
    if not isinstance(first, dict) or not isinstance(loc, dict):
        return None
    lat, lon = loc.get("lat"), loc.get("lng")
    if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
        return None
    formatted = str(first.get("formatted_address") or fallback_city)
    parts = [part.strip() for part in formatted.split(",") if part.strip()]
    short_name = parts[0] if parts else fallback_city.strip()
    region = parts[1] if len(parts) > 1 else ""
    return CityReference(short_name, region, float(lat), float(lon))


async def _try_google_geocode(
    city_name: str,
    http_client: httpx.AsyncClient | None,
) -> CityReference | None:
    """Resolve city coordinates via Google Maps Geocoding API when key is set."""
    settings = get_settings()
    api_key = settings.google_maps_api_key.strip()
    if not api_key:
        return None
    params = {"address": city_name.strip(), "key": api_key}
    try:
        payload = await _http_get_json(
            _GOOGLE_GEOCODE_URL,
            params,
            settings.open_meteo_timeout_seconds,
            http_client,
        )
    except (httpx.HTTPError, ValueError):
        return None
    return _parse_google_geocode_hit(payload, city_name)


async def resolve_city_coordinates(
    city_name: str,
    http_client: httpx.AsyncClient | None = None,
) -> CityReference:
    """Resolve preset city coordinates, Google Geocoding, or Open-Meteo Geocoding."""
    preset = find_preset_city(city_name)
    if preset is not None:
        return preset

    google_hit = await _try_google_geocode(city_name, http_client)
    if google_hit is not None:
        return google_hit

    settings = get_settings()
    params = {"name": city_name.strip(), "count": "1", "format": "json"}
    try:
        payload = await _http_get_json(
            settings.open_meteo_geocoding_url,
            params,
            settings.open_meteo_timeout_seconds,
            http_client,
        )
    except (httpx.HTTPError, ValueError) as exc:
        raise ExternalProviderError(
            "Live city geocoding service is currently unavailable. Please retry."
        ) from exc

    resolved = _parse_geocoding_hit(payload)
    if resolved is None:
        raise NotFoundError(
            f"Could not find coordinates for '{city_name.strip()}'. Check city name."
        )
    return resolved
