"""Indian CPCB National Air Quality Index (NAQI) calculation engine."""

from __future__ import annotations

from enum import StrEnum


class NAQIBand(StrEnum):
    """Official CPCB India NAQI health impact bands."""

    GOOD = "Good"
    SATISFACTORY = "Satisfactory"
    MODERATE = "Moderate"
    POOR = "Poor"
    VERY_POOR = "Very Poor"
    SEVERE = "Severe"


# Breakpoint tuples: (c_low, c_high, i_low, i_high)
PM25_BREAKPOINTS: tuple[tuple[float, float, int, int], ...] = (
    (0.0, 30.0, 0, 50),
    (30.1, 60.0, 51, 100),
    (60.1, 90.0, 101, 200),
    (90.1, 120.0, 201, 300),
    (120.1, 250.0, 301, 400),
    (250.1, 500.0, 401, 500),
)

PM10_BREAKPOINTS: tuple[tuple[float, float, int, int], ...] = (
    (0.0, 50.0, 0, 50),
    (51.0, 100.0, 51, 100),
    (101.0, 250.0, 101, 200),
    (251.0, 350.0, 201, 300),
    (351.0, 430.0, 301, 400),
    (431.0, 600.0, 401, 500),
)

NO2_BREAKPOINTS: tuple[tuple[float, float, int, int], ...] = (
    (0.0, 40.0, 0, 50),
    (41.0, 80.0, 51, 100),
    (81.0, 180.0, 101, 200),
    (181.0, 280.0, 201, 300),
    (281.0, 400.0, 301, 400),
    (401.0, 800.0, 401, 500),
)

O3_BREAKPOINTS: tuple[tuple[float, float, int, int], ...] = (
    (0.0, 50.0, 0, 50),
    (51.0, 100.0, 51, 100),
    (101.0, 168.0, 101, 200),
    (169.0, 208.0, 201, 300),
    (209.0, 748.0, 301, 400),
    (749.0, 1000.0, 401, 500),
)


def _interpolate_subindex(
    concentration: float,
    breakpoints: tuple[tuple[float, float, int, int], ...],
) -> int:
    """Compute CPCB sub-index using piecewise linear interpolation."""
    clamped = max(0.0, concentration)
    for c_low, c_high, i_low, i_high in breakpoints:
        if clamped <= c_high:
            ratio = (clamped - c_low) / max(c_high - c_low, 0.01)
            return round(max(i_low, i_low + ratio * (i_high - i_low)))
    return 500


_NAQI_BAND_THRESHOLDS: tuple[tuple[int, NAQIBand], ...] = (
    (50, NAQIBand.GOOD),
    (100, NAQIBand.SATISFACTORY),
    (200, NAQIBand.MODERATE),
    (300, NAQIBand.POOR),
    (400, NAQIBand.VERY_POOR),
)


def classify_naqi_band(naqi: int) -> NAQIBand:
    """Map numeric NAQI value (0-500+) to CPCB category band."""
    for upper_bound, band in _NAQI_BAND_THRESHOLDS:
        if naqi <= upper_bound:
            return band
    return NAQIBand.SEVERE


def compute_naqi_from_pm25(pm25: float) -> int:
    """Calculate sub-index NAQI strictly from PM2.5 (µg/m³)."""
    return _interpolate_subindex(pm25, PM25_BREAKPOINTS)


def compute_composite_naqi(
    pm25: float,
    pm10: float = 0.0,
    no2: float = 0.0,
    o3: float = 0.0,
) -> tuple[int, str, NAQIBand]:
    """Compute overall NAQI, dominant pollutant name, and health band."""
    sub_indices: dict[str, int] = {
        "PM2.5": _interpolate_subindex(pm25, PM25_BREAKPOINTS),
        "PM10": _interpolate_subindex(pm10, PM10_BREAKPOINTS),
        "NO2": _interpolate_subindex(no2, NO2_BREAKPOINTS),
        "O3": _interpolate_subindex(o3, O3_BREAKPOINTS),
    }
    dominant = max(sub_indices, key=lambda key: sub_indices[key])
    naqi = sub_indices[dominant]
    return naqi, dominant, classify_naqi_band(naqi)
