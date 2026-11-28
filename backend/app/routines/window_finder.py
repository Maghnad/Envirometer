"""Deterministic Cleanest Window Finder and daily slot scheduler."""

from __future__ import annotations

from app.aqi.schemas import HourlyForecastPoint
from app.profiles.models import HouseholdProfile
from app.routines.schemas import CleanestWindow, RoutineSlot
from app.shared.naqi import classify_naqi_band

DAYLIGHT_START_HOUR = 6
DAYLIGHT_END_HOUR = 20
KIDS_SAFE_NAQI_LIMIT = 150
_ELDERLY_EXERCISE_NAQI_LIMIT = 150
_GENERAL_EXERCISE_NAQI_LIMIT = 200
_TRANSIT_CO2E_SAVED_PER_KM = 0.145
_TRANSIT_INR_SAVED_PER_KM = 4.5
_COMMUTE_WINDOW_HOURS = (7, 10)
_EXERCISE_WINDOW_HOURS = (11, 17)
_PLAY_WINDOW_HOURS = (12, 17)
_MOTORIZED_MODES = frozenset({"car_petrol", "car_diesel", "two_wheeler"})


def find_cleanest_ventilation_window(
    hourly: list[HourlyForecastPoint],
) -> CleanestWindow:
    """Locate the 2-hour daytime window with the lowest average PM2.5."""
    next_24 = hourly[:24]
    daylight_indices = [
        idx
        for idx in range(len(next_24) - 1)
        if DAYLIGHT_START_HOUR <= next_24[idx].timestamp.hour <= DAYLIGHT_END_HOUR
    ]
    if not daylight_indices:
        daylight_indices = list(range(max(len(next_24) - 1, 1)))

    best_idx = min(
        daylight_indices,
        key=lambda i: (
            next_24[i].pm25 + next_24[min(i + 1, len(next_24) - 1)].pm25
        )
        / 2,
    )
    first = next_24[best_idx]
    second = next_24[min(best_idx + 1, len(next_24) - 1)]
    avg_pm25 = round((first.pm25 + second.pm25) / 2.0, 1)
    avg_naqi = round((first.naqi + second.naqi) / 2)
    peak_pm25 = max(pt.pm25 for pt in next_24)
    end_hour = f"{(second.timestamp.hour + 1) % 24:02d}:00"

    return CleanestWindow(
        start_hour=first.hour_label,
        end_hour=end_hour,
        avg_pm25=avg_pm25,
        avg_naqi=avg_naqi,
        band=classify_naqi_band(avg_naqi),
        pm25_avoided_vs_peak_ugm3=round(max(0.0, peak_pm25 - avg_pm25), 1),
    )


def _best_hour_in_range(
    next_24: list[HourlyForecastPoint],
    start_h: int,
    end_h: int,
) -> HourlyForecastPoint:
    """Return the lowest-PM2.5 hour within [start_h, end_h], or overall minimum."""
    candidates = [pt for pt in next_24 if start_h <= pt.timestamp.hour <= end_h]
    pool = candidates or next_24
    return min(pool, key=lambda pt: pt.pm25)


def build_daily_slots(
    hourly: list[HourlyForecastPoint],
    profile: HouseholdProfile,
    cleanest_window: CleanestWindow,
) -> list[RoutineSlot]:
    """Generate personalized ventilation, exercise, commute, and play slots."""
    next_24 = hourly[:24]
    peak_pm25 = max(pt.pm25 for pt in next_24)
    morning_commute = _best_hour_in_range(next_24, *_COMMUTE_WINDOW_HOURS)
    exercise_hour = _best_hour_in_range(next_24, *_EXERCISE_WINDOW_HOURS)
    play_hour = _best_hour_in_range(next_24, *_PLAY_WINDOW_HOURS)

    exercise_limit = (
        _ELDERLY_EXERCISE_NAQI_LIMIT
        if profile.has_elderly
        else _GENERAL_EXERCISE_NAQI_LIMIT
    )
    safe_exercise = exercise_hour.naqi <= exercise_limit
    exercise_advice = (
        f"Low-impact outdoor walk/run safe at {exercise_hour.hour_label}."
        if safe_exercise
        else f"NAQI {exercise_hour.naqi} exceeds safe threshold; keep exercise indoors."
    )

    kid_safe = play_hour.naqi <= KIDS_SAFE_NAQI_LIMIT
    play_activity = "Kids Outdoor Play" if profile.has_kids else "Outdoor Errands"
    play_advice = (
        f"Brief 30-min outdoor window at {play_hour.hour_label}."
        if kid_safe
        else "Keep children indoors with filtration; use active indoor games."
    )

    if profile.commute_mode in _MOTORIZED_MODES:
        commute_action = (
            f"Shift {profile.commute_distance_km:.0f} km commute to Metro/transit "
            f"at {morning_commute.hour_label} and wear an N95 outdoors."
        )
        commute_co2e = round(
            profile.commute_distance_km * _TRANSIT_CO2E_SAVED_PER_KM, 2
        )
    else:
        commute_action = (
            f"Continue {profile.commute_mode} at {morning_commute.hour_label}; "
            "avoid main-road idling junctions."
        )
        commute_co2e = 0.0

    cost_delta = (
        -round(profile.commute_distance_km * _TRANSIT_INR_SAVED_PER_KM, 0)
        if commute_co2e > 0
        else 0.0
    )

    return [
        RoutineSlot(
            slot_label="Cleanest Ventilation Window",
            time_window=f"{cleanest_window.start_hour} - {cleanest_window.end_hour}",
            activity="Cross-Ventilate Home",
            recommendation=(
                f"Open opposite windows for 25 mins ({cleanest_window.avg_pm25} "
                "µg/m³), then seal perimeter drafts before evening inversion."
            ),
            expected_naqi=cleanest_window.avg_naqi,
            band=cleanest_window.band,
            pm25_avoided_ugm3=cleanest_window.pm25_avoided_vs_peak_ugm3,
            co2e_saved_kg=0.0,
            cost_delta_inr=0.0,
        ),
        RoutineSlot(
            slot_label="Exercise Guidance",
            time_window=exercise_hour.hour_label,
            activity="Physical Activity",
            recommendation=exercise_advice,
            expected_naqi=exercise_hour.naqi,
            band=exercise_hour.band,
            pm25_avoided_ugm3=round(max(0.0, peak_pm25 - exercise_hour.pm25), 1),
            co2e_saved_kg=0.0,
            cost_delta_inr=0.0,
        ),
        RoutineSlot(
            slot_label="Commute Timing & Mode",
            time_window=morning_commute.hour_label,
            activity="Daily Transit",
            recommendation=commute_action,
            expected_naqi=morning_commute.naqi,
            band=morning_commute.band,
            pm25_avoided_ugm3=round(max(0.0, peak_pm25 - morning_commute.pm25), 1),
            co2e_saved_kg=commute_co2e,
            cost_delta_inr=cost_delta,
        ),
        RoutineSlot(
            slot_label=play_activity,
            time_window=play_hour.hour_label,
            activity="Family Outdoor Check",
            recommendation=play_advice,
            expected_naqi=play_hour.naqi,
            band=play_hour.band,
            pm25_avoided_ugm3=round(max(0.0, peak_pm25 - play_hour.pm25), 1),
            co2e_saved_kg=0.0,
            cost_delta_inr=0.0,
        ),
    ]
