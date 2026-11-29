import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdvisorChatPanel } from "@/features/advisor/AdvisorChatPanel";
import { CityPreviewInstrument } from "@/features/aqi/CityPreviewInstrument";
import { AuthProvider, useAuth } from "@/features/auth/AuthContext";
import { DashboardClientPage } from "@/features/dashboard/DashboardClientPage";
import { DashboardHeader } from "@/features/dashboard/components/DashboardHeader";
import { HomeClientPage } from "@/features/home/HomeClientPage";
import { IndoorLabPanel } from "@/features/indoor-lab/IndoorLabPanel";
import { HouseholdProfileForm } from "@/features/profile/HouseholdProfileForm";
import { WhatIfSimulatorPanel } from "@/features/simulator/WhatIfSimulatorPanel";
import { SwapAdvisorPanel } from "@/features/swaps/SwapAdvisorPanel";
import type {
  IndoorSimulationResponse,
  SwapComparisonResponse,
  WhatIfResponse,
} from "@/shared/contracts";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

function BrokenAuthConsumer(): React.JSX.Element {
  const { user } = useAuth();
  return <div>{user?.email}</div>;
}

describe("Full Frontend Branch, Error Handling, Landmark & Accessibility Flows", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockPush.mockReset();
  });

  it("enforces useAuth provider boundary and handles demo launch error alert", async () => {
    const consoleErr = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => render(<BrokenAuthConsumer />)).toThrow(
      "useAuth must be used inside AuthProvider",
    );
    consoleErr.mockRestore();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        const s = String(url);
        if (s.includes("/auth/demo")) {
          return { ok: false, status: 503, json: async () => ({ detail: "Demo unavailable" }) };
        }
        if (s.includes("/profiles/cities")) {
          return { ok: true, status: 200, json: async () => [] };
        }
        if (s.includes("/aqi/preview")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              city: "Delhi NCR",
              latitude: 28.61,
              longitude: 77.2,
              source: "open_meteo",
              fetched_at: "2026-11-27T01:00:00Z",
              naqi: 332,
              band: "Very Poor",
              dominant_pollutant: "PM2.5",
              pm25: 162.4,
              pm10: 235.0,
              cleanest_window: "14:00 – 16:00",
              indoor_with_hepa: 35,
              metro_co2e_year: 680,
            }),
          };
        }
        return { ok: false, status: 401, json: async () => ({ detail: "None" }) };
      }),
    );

    const { container } = render(
      <AuthProvider>
        <HomeClientPage />
      </AuthProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Try Demo Household/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Demo unavailable");
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("redirects unauthenticated DashboardClientPage to /login and exposes heading + footer", async () => {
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
        <DashboardClientPage />
      </AuthProvider>,
    );

    expect(screen.getByRole("heading", { name: /Your Home Air Plan/i })).toBeInTheDocument();
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/login"));
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("supports custom city search, live refresh, and error recovery in CityPreviewInstrument", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        const s = String(url);
        if (s.includes("/profiles/cities")) {
          return { ok: true, status: 200, json: async () => [] };
        }
        if (s.includes("Jaipur")) {
          return { ok: false, status: 502, json: async () => ({ detail: "Upstream timeout" }) };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            city: "Delhi NCR",
            latitude: 28.61,
            longitude: 77.2,
            source: "open_meteo",
            fetched_at: "2026-11-27T01:00:00Z",
            naqi: 332,
            band: "Very Poor",
            dominant_pollutant: "PM2.5",
            pm25: 162.4,
            pm10: 235.0,
            cleanest_window: "14:00 – 16:00",
            indoor_with_hepa: 35,
            metro_co2e_year: 680,
          }),
        };
      }),
    );

    const { container } = render(<CityPreviewInstrument />);
    expect(await screen.findByText("332")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Refresh live/i }));
    await waitFor(() => expect(screen.getByText("332")).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/Search any city live air score/i), {
      target: { value: "Jaipur" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Check live/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Upstream timeout");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("handles DashboardHeader custom city submit and manual reload button", async () => {
    const onSwitchCity = vi.fn();
    const onReload = vi.fn();
    const { container } = render(
      <DashboardHeader
        householdName="Sharma Residence"
        city="Delhi NCR"
        cities={[{ name: "Delhi NCR", state: "Delhi", latitude: 28.61, longitude: 77.2 }]}
        familySize={4}
        commuteMode="car_petrol"
        cookingFuel="lpg"
        fetchedAt="2026-11-27T01:00:00Z"
        refreshing={false}
        pendingCity={null}
        onSwitchCity={onSwitchCity}
        onReload={onReload}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Enter any city name/i), {
      target: { value: "Pune" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Go$/i }));
    expect(onSwitchCity).toHaveBeenCalledWith("Pune");

    fireEvent.click(screen.getByRole("button", { name: /Refresh live data/i }));
    expect(onReload).toHaveBeenCalledTimes(1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("handles AdvisorChatPanel sample prompts, clearing thread, and error alert", async () => {
    let shouldFail = false;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => {
        if (shouldFail) {
          return { ok: false, status: 500, json: async () => ({ detail: "Advisor busy" }) };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            reply: "Avoid outdoor toddler play.",
            mode: "deterministic_grounded",
            disclaimer: "Health Disclaimer: Informational only.",
            telemetry: {
              city: "Delhi NCR",
              outdoor_naqi: 340,
              outdoor_band: "Very Poor",
              cleanest_window: "14:00 - 16:00",
              projected_indoor_naqi: 54,
              pm25_avoided_ugm3: 112,
              co2e_saved_kg_per_year: 680,
            },
          }),
        };
      }),
    );

    const { container } = render(<AdvisorChatPanel />);
    fireEvent.click(
      screen.getByRole("button", { name: /Is it safe for my toddler outside today\?/i }),
    );
    expect(await screen.findByText(/Avoid outdoor toddler play/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Clear conversation history/i }));
    expect(screen.queryByText(/Avoid outdoor toddler play/i)).not.toBeInTheDocument();

    shouldFail = true;
    fireEvent.change(screen.getByLabelText(/Ask the AI Air Advisor/i), {
      target: { value: "When to air out?" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Ask$/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Advisor busy");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("supports IndoorLabPanel select/checkbox controls, Swap positive delta, and WhatIf controls", async () => {
    const indoorChange = vi.fn();
    const sampleIndoor: IndoorSimulationResponse = {
      city: "Delhi NCR",
      outdoor_pm25: 170,
      outdoor_naqi: 336,
      baseline_indoor_pm25: 140,
      projected_indoor_pm25: 40,
      projected_indoor_naqi: 67,
      naqi_band: "Satisfactory",
      pm25_avoided_ugm3: 100,
      hacks: [
        {
          title: "True-HEPA",
          tier: "premium",
          cost_inr: 8990,
          pm25_reduction_ugm3: 68,
          explanation: "High CADR.",
        },
      ],
    };

    const { container } = render(
      <div>
        <IndoorLabPanel
          indoor={sampleIndoor}
          controls={{
            window_state: "closed",
            purifier_level: "low",
            cooking_fuel: "lpg",
            incense_usage: "none",
            exhaust_fan_on: true,
          }}
          onChange={indoorChange}
        />
        <SwapAdvisorPanel
          swaps={
            {
              city: "Delhi NCR",
              baseline_outdoor_pm25: 170,
              swaps: [
                {
                  category: "commute",
                  from_option: "cycle",
                  to_option: "bus",
                  co2e_saved_kg_per_day: 0,
                  co2e_saved_kg_per_year: 0,
                  pm25_avoided_ugm3: 12,
                  monthly_cost_delta_inr: 350,
                  projected_naqi_impact: 180,
                  naqi_band: "Moderate",
                },
              ],
              total_co2e_saved_kg_per_year: 0,
              total_pm25_avoided_ugm3: 12,
              total_monthly_cost_delta_inr: 350,
            } satisfies SwapComparisonResponse
          }
          controls={{ target_commute: "bus", target_cooking: "lpg" }}
          onChange={vi.fn()}
        />
        <WhatIfSimulatorPanel
          whatIf={
            {
              city: "Delhi NCR",
              outdoor_naqi: 336,
              baseline_indoor_naqi: 310,
              simulated_indoor_naqi: 190,
              simulated_band: "Moderate",
              pm25_avoided_ugm3: 90,
              annual_co2e_saved_kg: 400,
              monthly_cost_delta_inr: 150,
            } satisfies WhatIfResponse
          }
          onSimulate={vi.fn().mockResolvedValue(undefined)}
        />
      </div>,
    );

    fireEvent.change(screen.getByLabelText(/Cooking Fuel/i), {
      target: { value: "induction" },
    });
    expect(indoorChange).toHaveBeenCalledWith(
      expect.objectContaining({ cooking_fuel: "induction" }),
    );
    fireEvent.click(screen.getByLabelText(/Kitchen exhaust on/i));
    expect(indoorChange).toHaveBeenCalledWith(
      expect.objectContaining({ exhaust_fan_on: false }),
    );
    expect(screen.getAllByText(/\+₹350\/mo/).length).toBeGreaterThan(0);
    expect(screen.getByText("+₹150")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("saves updated HouseholdProfileForm fields and navigates to /dashboard", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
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
            household_name: init?.method === "PUT" ? "Updated Residence" : "My Household",
            city: "Mumbai",
            family_size: 3,
            has_kids: false,
            has_elderly: true,
            commute_mode: "metro",
            commute_distance_km: 12,
            cooking_fuel: "induction",
            budget_tier: "free",
          }),
        };
      }),
    );

    const { container } = render(<HouseholdProfileForm />);
    expect(await screen.findByDisplayValue("My Household")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/Children under 12 in household/i));
    fireEvent.change(screen.getByLabelText(/Family Size/i), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: /Save household/i }));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/dashboard"));
    expect(await axe(container)).toHaveNoViolations();
  });
});
