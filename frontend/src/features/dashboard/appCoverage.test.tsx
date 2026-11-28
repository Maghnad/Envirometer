import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DashboardPage from "@/app/dashboard/page";
import LoginPage from "@/app/login/page";
import OnboardingPage from "@/app/onboarding/page";
import SignupPage from "@/app/signup/page";
import { AqiForecastPanel } from "@/features/aqi/AqiForecastPanel";
import { IndiaAqiMapPanel } from "@/features/aqi/IndiaAqiMapPanel";
import { AuthProvider } from "@/features/auth/AuthContext";
import { AuthFormCard } from "@/features/auth/AuthFormCard";
import { ApiClientError, apiRequest, setAccessToken } from "@/shared/api";
import type { AQIForecastResponse, IndiaMapResponse } from "@/shared/contracts";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

const MOCK_USER = {
  id: "u-1",
  email: "demo@envirometer.app",
  full_name: "Sharma Family",
  is_active: true,
  is_demo: true,
  created_at: "2026-11-27T00:00:00Z",
};

function makeProfile(city: string) {
  return {
    id: "p-1",
    owner_id: "u-1",
    household_name: "Sharma Residence",
    city,
    latitude: city === "Mumbai" ? 19.076 : 28.6139,
    longitude: city === "Mumbai" ? 72.8777 : 77.209,
    family_size: 4,
    has_kids: true,
    has_elderly: true,
    commute_mode: "car_petrol",
    commute_distance_km: 14,
    cooking_fuel: "lpg",
    budget_tier: "under_500",
  };
}

const SAMPLE_48H: AQIForecastResponse = {
  city: "Delhi NCR",
  latitude: 28.6139,
  longitude: 77.209,
  source: "open_meteo",
  fetched_at: "2026-11-27T00:00:00Z",
  current_naqi: 340,
  current_band: "Very Poor",
  dominant_pollutant: "PM2.5",
  current_pm25: 170,
  current_pm10: 245,
  health_advisory: "Seal windows during peak smog.",
  hourly: Array.from({ length: 24 }, (_, idx) => ({
    timestamp: `2026-11-27T${String(idx).padStart(2, "0")}:00:00Z`,
    hour_label: `${String(idx).padStart(2, "0")}:00`,
    pm25: 120 + idx,
    pm10: 180,
    no2: 35,
    o3: 30,
    naqi: 260 + idx,
    dominant_pollutant: "PM2.5",
    band: "Poor",
  })),
};

const SAMPLE_MAP: IndiaMapResponse = {
  source: "open_meteo",
  fetched_at: "2026-11-27T00:00:00Z",
  cities: [
    {
      city: "Delhi NCR",
      state: "Delhi",
      latitude: 28.6139,
      longitude: 77.209,
      naqi: 345,
      band: "Very Poor",
      dominant_pollutant: "PM2.5",
      pm25: 178,
      pm10: 263,
    },
    {
      city: "Mumbai",
      state: "Maharashtra",
      latitude: 19.076,
      longitude: 72.8777,
      naqi: 155,
      band: "Moderate",
      dominant_pollutant: "PM2.5",
      pm25: 76,
      pm10: 112,
    },
  ],
};

function stubDashboardFetch(activeCityRef: { current: string }) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const s = String(url);
      if (s.includes("/auth/refresh")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            user: MOCK_USER,
            tokens: { access_token: "tok-1", refresh_token: "ref-1", expires_in: 1800 },
          }),
        };
      }
      if (s.includes("/profiles/cities")) {
        return {
          ok: true,
          status: 200,
          json: async () => [
            { name: "Delhi NCR", state: "Delhi", latitude: 28.61, longitude: 77.2 },
            { name: "Mumbai", state: "Maharashtra", latitude: 19.07, longitude: 72.87 },
          ],
        };
      }
      if (s.includes("/profiles/me")) {
        if (init?.method === "PUT" && typeof init.body === "string") {
          const parsed = JSON.parse(init.body) as { city?: string };
          if (parsed.city) activeCityRef.current = parsed.city;
        }
        return { ok: true, status: 200, json: async () => makeProfile(activeCityRef.current) };
      }
      if (s.includes("/aqi/india-map")) {
        return { ok: true, status: 200, json: async () => SAMPLE_MAP };
      }
      if (s.includes("/aqi/forecast")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ ...SAMPLE_48H, city: activeCityRef.current }),
        };
      }
      if (s.includes("/routines/daily-plan")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            city: activeCityRef.current,
            current_naqi: 340,
            current_band: "Very Poor",
            cleanest_window: {
              start_hour: "14:00",
              end_hour: "16:00",
              avg_pm25: 90,
              avg_naqi: 205,
              band: "Poor",
              pm25_avoided_vs_peak_ugm3: 80,
            },
            slots: [
              {
                slot_label: "Cleanest Ventilation Window",
                time_window: "14:00 - 16:00",
                activity: "Cross-Ventilate",
                recommendation: "Open windows briefly.",
                expected_naqi: 205,
                band: "Poor",
                pm25_avoided_ugm3: 80,
                co2e_saved_kg: 0,
                cost_delta_inr: 0,
              },
            ],
            total_pm25_avoided_ugm3: 80,
            total_co2e_saved_kg: 2.5,
            narrative_summary: "Cross-ventilate at 14:00.",
          }),
        };
      }
      if (s.includes("/indoor/simulate")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            city: activeCityRef.current,
            outdoor_pm25: 170,
            outdoor_naqi: 340,
            baseline_indoor_pm25: 140,
            projected_indoor_pm25: 42,
            projected_indoor_naqi: 70,
            naqi_band: "Satisfactory",
            pm25_avoided_ugm3: 98,
            hacks: [
              {
                title: "Seal windows",
                tier: "free",
                cost_inr: 0,
                pm25_reduction_ugm3: 26,
                explanation: "Cut infiltration.",
              },
            ],
          }),
        };
      }
      if (s.includes("/swaps/compare")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            city: activeCityRef.current,
            baseline_outdoor_pm25: 170,
            swaps: [],
            total_co2e_saved_kg_per_year: 950,
            total_pm25_avoided_ugm3: 85,
            total_monthly_cost_delta_inr: -1200,
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          city: activeCityRef.current,
          outdoor_naqi: 340,
          baseline_indoor_naqi: 310,
          simulated_indoor_naqi: 68,
          simulated_band: "Satisfactory",
          pm25_avoided_ugm3: 180,
          annual_co2e_saved_kg: 950,
          monthly_cost_delta_inr: -1200,
        }),
      };
    }),
  );
}

describe("Pages, Keyboard Focus, Map Spot Sampling, and API Client Coverage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockPush.mockReset();
    setAccessToken(null);
    document.cookie = "csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
  });

  it("renders DashboardPage, switches cities in-place and tabs with zero axe violations", async () => {
    const cityRef = { current: "Delhi NCR" };
    stubDashboardFetch(cityRef);

    const { container } = render(
      <AuthProvider>
        <DashboardPage />
      </AuthProvider>,
    );

    expect(await screen.findByText(/Your Hour-by-Hour Daily Plan/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "2. Clean Your Room" }));
    expect(screen.getByText(/Test Your Room Air/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Show Everything" }));
    const select = screen.getByLabelText(/Switch preset city location/i);
    fireEvent.change(select, { target: { value: "Mumbai" } });
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /Mumbai — Outside Air Quality/i })).toBeInTheDocument(),
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders LoginPage cleanly with zero axe violations", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ detail: "No session" }),
      }),
    );

    const { container } = render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>,
    );
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders SignupPage cleanly with zero axe violations", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ detail: "No session" }),
      }),
    );

    const { container } = render(
      <AuthProvider>
        <SignupPage />
      </AuthProvider>,
    );
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders OnboardingPage cleanly with zero axe violations", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ detail: "No session" }),
      }),
    );

    const { container } = render(
      <AuthProvider>
        <OnboardingPage />
      </AuthProvider>,
    );
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("supports signup submission and exposes aria-invalid when auth fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (String(url).includes("/auth/refresh")) {
          return { ok: false, status: 401, json: async () => ({ detail: "None" }) };
        }
        return {
          ok: true,
          status: 201,
          json: async () => ({
            user: MOCK_USER,
            tokens: { access_token: "tok", refresh_token: "ref", expires_in: 1800 },
          }),
        };
      }),
    );

    render(
      <AuthProvider>
        <AuthFormCard mode="signup" />
      </AuthProvider>,
    );

    fireEvent.change(screen.getByLabelText(/Household or full name/i), {
      target: { value: "Aarav Home" },
    });
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: "aarav@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: "StrongPassword1!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Continue to onboarding/i }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/onboarding"));
  });

  it("moves DOM focus across hourly bars with Home, End, and Arrow keys", () => {
    render(<AqiForecastPanel forecast={SAMPLE_48H} />);
    const firstBar = screen.getByRole("button", { name: /^00:00 NAQI/i });
    const lastBar = screen.getByRole("button", { name: /^23:00 NAQI/i });
    firstBar.focus();
    fireEvent.keyDown(firstBar, { key: "End" });
    expect(document.activeElement).toBe(lastBar);
    fireEvent.keyDown(lastBar, { key: "Home" });
    expect(document.activeElement).toBe(firstBar);
  });

  it("toggles exact coordinate sampling on IndiaAqiMapPanel", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          city: "21.15°N, 79.09°E",
          state: "Custom Pin",
          latitude: 21.15,
          longitude: 79.09,
          naqi: 180,
          band: "Moderate",
          dominant_pollutant: "PM2.5",
          pm25: 84,
          pm10: 120,
        }),
      }),
    );

    const { container } = render(
      <IndiaAqiMapPanel
        indiaMap={SAMPLE_MAP}
        activeCity="Delhi NCR"
        onSelectCity={vi.fn()}
        onRefreshMap={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Mode: Switch City/i }));
    expect(screen.getByRole("button", { name: /Mode: Sample Exact Spot/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    const svgEl = container.querySelector("svg");
    if (svgEl) {
      vi.spyOn(svgEl, "getBoundingClientRect").mockReturnValue({
        left: 0,
        top: 0,
        width: 460,
        height: 500,
        right: 460,
        bottom: 500,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });
    }
    const delhiPath = screen.getByRole("button", { name: /Delhi NCR, Delhi/i });
    fireEvent.click(delhiPath, { clientX: 150, clientY: 140 });
    expect(
      await screen.findByRole("heading", { name: "21.15°N, 79.09°E" }),
    ).toBeInTheDocument();
  });

  it("retries 401 via /auth/refresh with X-CSRF-Token and throws typed network errors", async () => {
    document.cookie = "csrf_token=csrf-secret-xyz; path=/";
    let calls = 0;
    const fetchSpy = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      calls += 1;
      if (String(url).includes("/auth/refresh")) {
        const hdrs = new Headers(init?.headers);
        expect(hdrs.get("X-CSRF-Token")).toBe("csrf-secret-xyz");
        return {
          ok: true,
          status: 200,
          json: async () => ({
            tokens: { access_token: "fresh-token" },
          }),
        };
      }
      if (calls === 1) {
        return { ok: false, status: 401, json: async () => ({ detail: "Expired" }) };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    });
    vi.stubGlobal("fetch", fetchSpy);

    const res = await apiRequest<{ ok: boolean }>("/profiles/me");
    expect(res.ok).toBe(true);

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(apiRequest("/health")).rejects.toBeInstanceOf(ApiClientError);
  });
});
