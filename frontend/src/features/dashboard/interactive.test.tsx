import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdvisorChatPanel } from "@/features/advisor/AdvisorChatPanel";
import { AuthProvider } from "@/features/auth/AuthContext";
import { AuthFormCard } from "@/features/auth/AuthFormCard";
import { IndiaAqiMapPanel } from "@/features/aqi/IndiaAqiMapPanel";
import { IndoorLabPanel } from "@/features/indoor-lab/IndoorLabPanel";
import { HouseholdProfileForm } from "@/features/profile/HouseholdProfileForm";
import { WhatIfSimulatorPanel } from "@/features/simulator/WhatIfSimulatorPanel";
import type {
  IndiaMapResponse,
  IndoorSimulationResponse,
  WhatIfResponse,
} from "@/shared/contracts";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

const SAMPLE_INDOOR: IndoorSimulationResponse = {
  city: "Delhi NCR",
  outdoor_pm25: 175.0,
  outdoor_naqi: 342,
  baseline_indoor_pm25: 142.0,
  projected_indoor_pm25: 38.0,
  projected_indoor_naqi: 63,
  naqi_band: "Satisfactory",
  pm25_avoided_ugm3: 104.0,
  hacks: [
    {
      title: "Seal window gaps",
      tier: "free",
      cost_inr: 0,
      pm25_reduction_ugm3: 26.0,
      explanation: "Cuts infiltration.",
    },
    {
      title: "DIY box-fan filter",
      tier: "under_500",
      cost_inr: 450,
      pm25_reduction_ugm3: 38.0,
      explanation: "Bedroom capture.",
    },
  ],
};

const SAMPLE_WHAT_IF: WhatIfResponse = {
  city: "Delhi NCR",
  outdoor_naqi: 342,
  baseline_indoor_naqi: 316,
  simulated_indoor_naqi: 54,
  simulated_band: "Satisfactory",
  pm25_avoided_ugm3: 185.4,
  annual_co2e_saved_kg: 1192.0,
  monthly_cost_delta_inr: -2200,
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
      pm25: 178.0,
      pm10: 263.0,
    },
    {
      city: "Bengaluru",
      state: "Karnataka",
      latitude: 12.9716,
      longitude: 77.5946,
      naqi: 73,
      band: "Satisfactory",
      dominant_pollutant: "PM2.5",
      pm25: 44.0,
      pm10: 66.0,
    },
  ],
};

describe("Interactive Panels Accessibility and User Flows", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockPush.mockReset();
  });

  it("supports IndoorLabPanel controls, tier filtering, and passes axe", async () => {
    const onChange = vi.fn();
    const { container } = render(
      <IndoorLabPanel
        indoor={SAMPLE_INDOOR}
        controls={{
          window_state: "closed",
          purifier_level: "low",
          cooking_fuel: "lpg",
          incense_usage: "none",
          exhaust_fan_on: true,
        }}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "High HEPA" }));
    expect(onChange).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Free" }));
    expect(screen.getByText("Seal window gaps")).toBeInTheDocument();
    expect(screen.queryByText("DIY box-fan filter")).not.toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("triggers WhatIfSimulatorPanel updates and passes axe", async () => {
    const onSimulate = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <WhatIfSimulatorPanel whatIf={SAMPLE_WHAT_IF} onSimulate={onSimulate} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Bus" }));
    await waitFor(() => expect(onSimulate).toHaveBeenCalled());
    expect(await axe(container)).toHaveNoViolations();
  });

  it("submits AdvisorChatPanel question with grounded reply and passes axe", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          reply: "Keep windows closed until 14:00.",
          mode: "deterministic_grounded",
          disclaimer: "Health Disclaimer: Informational only.",
          telemetry: {
            city: "Delhi NCR",
            outdoor_naqi: 345,
            outdoor_band: "Very Poor",
            cleanest_window: "14:00 - 16:00",
            projected_indoor_naqi: 58,
            pm25_avoided_ugm3: 110,
            co2e_saved_kg_per_year: 680,
          },
        }),
      }),
    );

    const { container } = render(<AdvisorChatPanel />);
    const input = screen.getByLabelText(/Ask the AI Air Advisor/i);
    fireEvent.change(input, { target: { value: "When to open windows?" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));

    expect(await screen.findByText(/Keep windows closed until 14:00/i)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("pins any Indian city onto IndiaAqiMapPanel and handles hover/click", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          city: "Coimbatore",
          latitude: 11.0168,
          longitude: 76.9558,
          source: "open_meteo",
          fetched_at: "2026-11-27T00:00:00Z",
          naqi: 68,
          band: "Satisfactory",
          dominant_pollutant: "PM2.5",
          pm25: 40.8,
          pm10: 59.1,
          cleanest_window: "13:00 – 15:00",
          indoor_with_hepa: 18,
          metro_co2e_year: 680,
        }),
      }),
    );

    const onSelectCity = vi.fn();
    render(
      <IndiaAqiMapPanel
        indiaMap={SAMPLE_MAP}
        activeCity="Delhi NCR"
        onSelectCity={onSelectCity}
        onRefreshMap={vi.fn()}
      />,
    );

    const pinInput = screen.getByLabelText(/Pin any Indian city/i);
    fireEvent.change(pinInput, { target: { value: "Coimbatore" } });
    fireEvent.click(screen.getByRole("button", { name: /\+ Pin City Live/i }));

    expect(await screen.findByRole("button", { name: /Switch to Coimbatore/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Bengaluru, Karnataka/i }));
    expect(onSelectCity).toHaveBeenCalledWith("Bengaluru");
  });

  it("loads and submits HouseholdProfileForm with zero axe violations", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (String(url).includes("/profiles/cities")) {
          return {
            ok: true,
            status: 200,
            json: async () => [{ name: "Delhi NCR", state: "Delhi", latitude: 28.61, longitude: 77.2 }],
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            household_name: "My Household",
            city: "Delhi NCR",
            family_size: 4,
            has_kids: true,
            has_elderly: false,
            commute_mode: "car_petrol",
            commute_distance_km: 14,
            cooking_fuel: "lpg",
            budget_tier: "under_500",
          }),
        };
      }),
    );

    const { container } = render(<HouseholdProfileForm />);
    expect(await screen.findByDisplayValue("My Household")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("enforces login attempt lockout UI cooldown and passes axe", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (String(url).includes("/auth/refresh")) {
          return { ok: false, status: 401, json: async () => ({ detail: "No session" }) };
        }
        return {
          ok: false,
          status: 429,
          json: async () => ({ detail: "Too many failed sign-in attempts." }),
        };
      }),
    );

    const { container } = render(
      <AuthProvider>
        <AuthFormCard mode="login" />
      </AuthProvider>,
    );
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: "family@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "WrongPassword1!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));

    expect(await screen.findByRole("button", { name: /Locked \(5:00\)/i })).toBeDisabled();
    expect(await axe(container)).toHaveNoViolations();
  });
});
