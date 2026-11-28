"""Full end-to-end integration tests for auth, profiles, telemetry, and advisor."""

from __future__ import annotations

import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_health_and_security_headers(async_client: AsyncClient) -> None:
    resp = await async_client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"
    assert resp.headers["x-content-type-options"] == "nosniff"
    assert resp.headers["x-frame-options"] == "DENY"
    assert "max-age=31536000" in resp.headers["strict-transport-security"]
    assert resp.headers["cross-origin-resource-policy"] == "cross-origin"
    assert "server" not in resp.headers


@pytest.mark.asyncio
async def test_auth_lifecycle_and_demo_household(async_client: AsyncClient) -> None:
    # 1. Signup + duplicate 409 check
    signup_body = {
        "email": "family@example.com",
        "password": "StrongPassword123!",
        "full_name": "Aarav Family",
    }
    r1 = await async_client.post("/auth/signup", json=signup_body)
    assert r1.status_code == 201
    r_dup = await async_client.post("/auth/signup", json=signup_body)
    assert r_dup.status_code == 409

    # 2. Invalid login 401 then valid login 200
    r_bad = await async_client.post(
        "/auth/login",
        json={"email": "family@example.com", "password": "WrongPassword!"},
    )
    assert r_bad.status_code == 401
    r_ok = await async_client.post(
        "/auth/login",
        json={"email": "family@example.com", "password": "StrongPassword123!"},
    )
    assert r_ok.status_code == 200
    assert r_ok.json()["user"]["email"] == "family@example.com"

    # 3. 1-click Demo Household login
    r_demo = await async_client.post("/auth/demo")
    assert r_demo.status_code == 200
    tokens = r_demo.json()["tokens"]
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}

    # 4. Authenticated /auth/me & unauthenticated 401
    assert (await async_client.get("/auth/me")).status_code == 401
    me = await async_client.get("/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["is_demo"] is True

    # 5. Refresh & Logout (with double-submit CSRF header)
    ref = await async_client.post(
        "/auth/refresh",
        json={"refresh_token": tokens["refresh_token"]},
    )
    assert ref.status_code == 200
    csrf_hdr = {"X-CSRF-Token": ref.cookies.get("csrf_token") or ""}
    logout_res = await async_client.post("/auth/logout", headers=csrf_hdr)
    assert logout_res.status_code == 200


@pytest.mark.asyncio
async def test_profile_onboarding_and_live_aqi_endpoints(
    async_client: AsyncClient,
) -> None:
    auth_resp = await async_client.post("/auth/demo")
    headers = {"Authorization": f"Bearer {auth_resp.json()['tokens']['access_token']}"}

    # Cities & Profile onboarding + XSS sanitization
    cities = await async_client.get("/profiles/cities")
    assert cities.status_code == 200
    assert len(cities.json()) >= 8

    put_prof = await async_client.put(
        "/profiles/me",
        json={
            "household_name": "<b>Clean Home</b>",
            "city": "Gurugram",
            "family_size": 4,
            "has_kids": True,
            "has_elderly": True,
            "commute_mode": "car_petrol",
            "commute_distance_km": 16.0,
            "cooking_fuel": "lpg",
            "budget_tier": "under_500",
        },
        headers=headers,
    )
    assert put_prof.status_code == 200
    assert put_prof.json()["household_name"] == "Clean Home"
    assert put_prof.json()["city"] == "Gurugram"
    assert put_prof.json()["latitude"] == 28.4595

    # Changing city even with stale coords must switch coordinates to Bengaluru
    put_blr = await async_client.put(
        "/profiles/me",
        json={
            "household_name": "Clean Home",
            "city": "Bengaluru",
            "latitude": 28.4595,
            "longitude": 77.0266,
            "family_size": 4,
            "has_kids": True,
            "has_elderly": True,
            "commute_mode": "car_petrol",
            "commute_distance_km": 16.0,
            "cooking_fuel": "lpg",
            "budget_tier": "under_500",
        },
        headers=headers,
    )
    assert put_blr.status_code == 200
    assert put_blr.json()["city"] == "Bengaluru"
    assert put_blr.json()["latitude"] == 12.9716
    assert put_blr.json()["longitude"] == 77.5946

    # Public live preview should reflect distinct city airsheds dynamically
    preview_del = await async_client.get("/aqi/preview?city=Delhi%20NCR")
    preview_blr = await async_client.get("/aqi/preview?city=Bengaluru")
    assert preview_del.status_code == 200
    assert preview_blr.status_code == 200
    assert preview_del.json()["source"] == "open_meteo"
    assert preview_del.json()["naqi"] != preview_blr.json()["naqi"]

    # Live multi-city India map & arbitrary coordinate point endpoints
    map_resp = await async_client.get("/aqi/india-map")
    assert map_resp.status_code == 200
    assert map_resp.json()["source"] == "open_meteo"
    assert len(map_resp.json()["cities"]) >= 30

    point_resp = await async_client.get("/aqi/point?lat=21.1458&lon=79.0882")
    assert point_resp.status_code == 200
    assert point_resp.json()["naqi"] > 0


@pytest.mark.asyncio
async def test_all_six_features_and_what_if(async_client: AsyncClient) -> None:
    auth_resp = await async_client.post("/auth/demo")
    headers = {"Authorization": f"Bearer {auth_resp.json()['tokens']['access_token']}"}
    put_blr = await async_client.put(
        "/profiles/me",
        json={
            "household_name": "Clean Home",
            "city": "Bengaluru",
            "family_size": 4,
            "has_kids": True,
            "has_elderly": True,
            "commute_mode": "car_petrol",
            "commute_distance_km": 16.0,
            "cooking_fuel": "lpg",
            "budget_tier": "under_500",
        },
        headers=headers,
    )
    assert put_blr.status_code == 200

    # AQI Forecast
    aqi_resp = await async_client.get("/aqi/forecast?refresh=true", headers=headers)
    assert aqi_resp.status_code == 200
    assert aqi_resp.json()["source"] == "open_meteo"
    assert len(aqi_resp.json()["hourly"]) == 48

    # Daily Air Plan + Cleanest Window Finder
    plan_resp = await async_client.get("/routines/daily-plan", headers=headers)
    assert plan_resp.status_code == 200
    assert len(plan_resp.json()["slots"]) == 4
    assert "cleanest_window" in plan_resp.json()

    # Indoor Air Lab
    indoor_resp = await async_client.post(
        "/indoor/simulate",
        json={"window_state": "closed", "purifier_level": "high"},
        headers=headers,
    )
    assert indoor_resp.status_code == 200
    assert indoor_resp.json()["pm25_avoided_ugm3"] > 0

    # Emission Swaps
    swap_resp = await async_client.post(
        "/swaps/compare",
        json={
            "current_commute": "car_petrol",
            "target_commute": "metro",
            "daily_distance_km": 16.0,
            "current_cooking": "lpg",
            "target_cooking": "induction",
        },
        headers=headers,
    )
    assert swap_resp.status_code == 200
    assert swap_resp.json()["total_co2e_saved_kg_per_year"] > 0

    # AI Air Advisor Chat
    chat_resp = await async_client.post(
        "/advisor/chat",
        json={"message": "Is it safe for my toddler outside today?"},
        headers=headers,
    )
    assert chat_resp.status_code == 200
    assert "Health Disclaimer:" in chat_resp.json()["disclaimer"]
    assert "Bengaluru" in chat_resp.json()["reply"]

    # What-If Simulator
    what_if_resp = await async_client.post(
        "/simulator/what-if",
        json={"purifier_level": "high", "target_commute": "metro"},
        headers=headers,
    )
    assert what_if_resp.status_code == 200
    assert (
        what_if_resp.json()["simulated_indoor_naqi"]
        <= what_if_resp.json()["baseline_indoor_naqi"]
    )
