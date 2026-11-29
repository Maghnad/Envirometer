import React, { useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AqiForecastPanel } from "@/features/aqi/AqiForecastPanel";
import { IndiaAqiMapPanel } from "@/features/aqi/IndiaAqiMapPanel";
import { AuthProvider, useAuth } from "@/features/auth/AuthContext";
import { AuthFormCard } from "@/features/auth/AuthFormCard";
import {
  type WorkspaceTab,
  WorkspaceTabsBar,
} from "@/features/dashboard/components/WorkspaceTabsBar";
import { useDashboardData } from "@/features/dashboard/hooks/useDashboardData";
import { NaqiMeter } from "@/shared/components/NaqiMeter";
import { SkipLink } from "@/shared/components/SkipLink";
import type { AQIForecastResponse, IndiaMapResponse, NAQIBand } from "@/shared/contracts";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

const SAMPLE_FORECAST: AQIForecastResponse = {
  city: "Delhi NCR",
  latitude: 28.6139,
  longitude: 77.209,
  source: "open_meteo",
  fetched_at: "2026-11-27T01:00:00Z",
  current_naqi: 340,
  current_band: "Very Poor",
  dominant_pollutant: "PM2.5",
  current_pm25: 170.0,
  current_pm10: 245.0,
  health_advisory: "Seal windows during peak winter smog.",
  hourly: Array.from({ length: 24 }, (_, idx) => ({
    timestamp: `2026-11-27T${String(idx).padStart(2, "0")}:00:00Z`,
    hour_label: `${String(idx).padStart(2, "0")}:00`,
    pm25: 100 + idx,
    pm10: 150 + idx,
    no2: 32,
    o3: 28,
    naqi: 240 + idx,
    dominant_pollutant: "PM2.5",
    band: "Poor",
  })),
};

const SAMPLE_MAP: IndiaMapResponse = {
  source: "open_meteo",
  fetched_at: "2026-11-27T01:00:00Z",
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
      city: "Bengaluru",
      state: "Karnataka",
      latitude: 12.9716,
      longitude: 77.5946,
      naqi: 72,
      band: "Satisfactory",
      dominant_pollutant: "PM2.5",
      pm25: 43,
      pm10: 62,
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

function TabsHarness(): React.JSX.Element {
  const [tab, setTab] = useState<WorkspaceTab>("today");
  return (
    <div>
      <WorkspaceTabsBar activeTab={tab} onSelectTab={setTab} />
      <div id="workspace-panels" role="tabpanel" aria-labelledby={`workspace-tab-${tab}`}>
        Active panel: {tab}
      </div>
    </div>
  );
}

function AuthSessionHarness(): React.JSX.Element {
  const { user, login, logout } = useAuth();
  return (
    <div>
      <span data-testid="auth-user">{user?.email ?? "signed-out"}</span>
      <button
        type="button"
        onClick={() => {
          login("family@example.com", "StrongPassword123!");
        }}
      >
        Trigger Login
      </button>
      <button
        type="button"
        onClick={() => {
          logout();
        }}
      >
        Trigger Logout
      </button>
    </div>
  );
}

function DashboardErrorHarness(): React.JSX.Element {
  const data = useDashboardData(true);
  return (
    <div>
      <div role="alert">{data.error ?? "no-error"}</div>
      <button
        type="button"
        onClick={() => {
          data.runIndoorSimulation(data.indoorControls);
        }}
      >
        Run Indoor Error
      </button>
      <button
        type="button"
        onClick={() => {
          data.runSwapComparison(data.swapControls);
        }}
      >
        Run Swap Error
      </button>
      <button
        type="button"
        onClick={() => {
          data.runWhatIf({
            window_state: "closed",
            purifier_level: "high",
            target_commute: "metro",
            target_cooking: "induction",
          });
        }}
      >
        Run WhatIf Error
      </button>
    </div>
  );
}

describe("Deep Accessibility, Keyboard Navigation, Contrast Bounds & Error Suites", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockPush.mockReset();
  });

  it("renders accessible SkipLink targeting #main-content landmark with zero axe violations", async () => {
    const { container } = render(
      <div>
        <SkipLink />
        <main id="main-content" tabIndex={-1}>
          <h1>Main Landmark</h1>
        </main>
      </div>,
    );

    const skip = screen.getByRole("link", { name: /Skip to main content/i });
    expect(skip).toHaveAttribute("href", "#main-content");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("navigates WAI-ARIA tablist with ArrowRight, ArrowLeft, Home, and End keys", async () => {
    const { container } = render(<TabsHarness />);
    const firstTab = screen.getByRole("tab", { name: /1\. Today's Air & Schedule/i });
    const lastTab = screen.getByRole("tab", { name: /Show Everything/i });
    const secondTab = screen.getByRole("tab", { name: /2\. Clean Your Room/i });

    firstTab.focus();
    expect(firstTab).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(firstTab, { key: "ArrowRight" });
    expect(document.activeElement).toBe(secondTab);
    expect(secondTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Active panel: room")).toBeInTheDocument();

    fireEvent.keyDown(secondTab, { key: "End" });
    expect(document.activeElement).toBe(lastTab);
    expect(lastTab).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(lastTab, { key: "Home" });
    expect(document.activeElement).toBe(firstTab);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders accessible expandable hourly table in AqiForecastPanel with zero axe violations", async () => {
    const { container } = render(<AqiForecastPanel forecast={SAMPLE_FORECAST} />);
    const summary = screen.getByText(/View 24-hour accessible air-quality data table/i);
    fireEvent.click(summary);

    const table = screen.getByRole("table");
    expect(table).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "PM2.5" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "00:00" })).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("supports Arrow/Home/End keyboard navigation and Space activation on Voronoi IndiaMapSvg", async () => {
    const onSelectCity = vi.fn();
    const { container } = render(
      <IndiaAqiMapPanel
        indiaMap={SAMPLE_MAP}
        activeCity="Delhi NCR"
        onSelectCity={onSelectCity}
        onRefreshMap={vi.fn()}
      />,
    );

    const delhiBtn = screen.getByRole("button", { name: /Delhi NCR, Delhi/i });
    const bengaluruBtn = screen.getByRole("button", { name: /Bengaluru, Karnataka/i });
    const mumbaiBtn = screen.getByRole("button", { name: /Mumbai, Maharashtra/i });

    act(() => {
      delhiBtn.focus();
    });
    fireEvent.keyDown(delhiBtn, { key: "ArrowRight" });
    expect(document.activeElement).toBe(bengaluruBtn);

    fireEvent.keyDown(bengaluruBtn, { key: "End" });
    expect(document.activeElement).toBe(mumbaiBtn);

    fireEvent.keyDown(mumbaiBtn, { key: "Home" });
    expect(document.activeElement).toBe(delhiBtn);

    fireEvent.keyDown(bengaluruBtn, { key: " " });
    expect(onSelectCity).toHaveBeenCalledWith("Bengaluru");

    fireEvent.change(screen.getByLabelText(/Filter cities in list/i), {
      target: { value: "Kar" },
    });
    expect(screen.getByText(/City Divisions \(1\/3\)/i)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("binds aria-invalid and aria-describedby on AuthFormCard credential errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (String(url).includes("/auth/refresh")) {
          return { ok: false, status: 401, json: async () => ({ detail: "No session" }) };
        }
        return {
          ok: false,
          status: 401,
          json: async () => ({ detail: "Invalid email or password." }),
        };
      }),
    );

    const { container } = render(
      <AuthProvider>
        <AuthFormCard mode="login" />
      </AuthProvider>,
    );

    const email = screen.getByLabelText(/Email address/i);
    const pwd = screen.getByLabelText(/^Password$/i);
    fireEvent.change(email, { target: { value: "family@example.com" } });
    fireEvent.change(pwd, { target: { value: "WrongPassword!" } });
    fireEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password.");
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(email).toHaveAttribute("aria-describedby", "auth-error-banner");
    expect(pwd).toHaveAttribute("aria-invalid", "true");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("exercises AuthContext login/logout and useDashboardData mutation error recovery", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        const s = String(url);
        if (s.includes("/auth/login")) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              user: {
                id: "u1",
                email: "family@example.com",
                full_name: "Sharma",
                is_active: true,
                is_demo: false,
                created_at: "2026-11-27T00:00:00Z",
              },
              tokens: { access_token: "t1", refresh_token: "r1", expires_in: 1800 },
            }),
          };
        }
        if (s.includes("/auth/logout")) {
          return Promise.reject(new Error("offline logout"));
        }
        return { ok: false, status: 500, json: async () => ({ detail: "Backend error" }) };
      }),
    );

    render(
      <AuthProvider>
        <AuthSessionHarness />
        <DashboardErrorHarness />
      </AuthProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Trigger Login" }));
    expect(await screen.findByText("family@example.com")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Trigger Logout" }));
    expect(await screen.findByText("signed-out")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Run Indoor Error" }));
    await waitFor(() => expect(screen.getByRole("alert")).not.toHaveTextContent("no-error"));
    fireEvent.click(screen.getByRole("button", { name: "Run Swap Error" }));
    fireEvent.click(screen.getByRole("button", { name: "Run WhatIf Error" }));
  });

  it("clamps NaqiMeter ARIA bounds across all six CPCB NAQI health bands", async () => {
    const bands: readonly NAQIBand[] = [
      "Good",
      "Satisfactory",
      "Moderate",
      "Poor",
      "Very Poor",
      "Severe",
    ];
    const { container } = render(
      <div>
        <NaqiMeter naqi={-15} band="Good" compact />
        <NaqiMeter naqi={820} band="Severe" />
        {bands.map((b, i) => (
          <NaqiMeter key={b} naqi={40 + i * 80} band={b} />
        ))}
      </div>,
    );
    const meters = screen.getAllByRole("meter");
    expect(meters[0]).toHaveAttribute("aria-valuenow", "0");
    expect(meters[1]).toHaveAttribute("aria-valuenow", "500");
    expect(await axe(container)).toHaveNoViolations();
  });
});
