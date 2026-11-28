import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import GlobalError from "@/app/error";
import NotFound from "@/app/not-found";
import HomePage from "@/app/page";
import { AqiForecastPanel } from "@/features/aqi/AqiForecastPanel";
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  buildVoronoiCellPaths,
  projectLatLon,
  unprojectSvgPoint,
} from "@/features/aqi/indiaMapGeometry";
import { AuthProvider } from "@/features/auth/AuthContext";
import { TopNav } from "@/shared/components/TopNav";
import type { AQIForecastResponse } from "@/shared/contracts";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

const SAMPLE_48H: AQIForecastResponse = {
  city: "Bengaluru",
  latitude: 12.9716,
  longitude: 77.5946,
  source: "google_air_quality+open_meteo",
  fetched_at: "2026-11-27T01:00:00Z",
  current_naqi: 75,
  current_band: "Satisfactory",
  dominant_pollutant: "PM2.5",
  current_pm25: 45.0,
  current_pm10: 67.5,
  health_advisory: "Acceptable air quality.",
  hourly: Array.from({ length: 48 }, (_, idx) => ({
    timestamp: `2026-11-${idx < 24 ? "27" : "28"}T${String(idx % 24).padStart(2, "0")}:00:00Z`,
    hour_label: `${String(idx % 24).padStart(2, "0")}:00`,
    pm25: 40 + (idx % 10),
    pm10: 65,
    no2: 30,
    o3: 32,
    naqi: 68 + (idx % 15),
    dominant_pollutant: "PM2.5",
    band: "Satisfactory",
  })),
};

describe("Navigation, Forecast Keyboard A11y, Error Boundaries, and HomePage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockPush.mockReset();
  });

  it("marks active route with aria-current on TopNav and passes axe", async () => {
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
        <TopNav activeRoute="login" />
      </AuthProvider>,
    );

    const signInLink = await screen.findByRole("link", { name: "Sign in" });
    expect(signInLink).toHaveAttribute("aria-current", "page");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("supports keyboard arrow inspection and day tabs in AqiForecastPanel", () => {
    render(<AqiForecastPanel forecast={SAMPLE_48H} />);
    expect(screen.getByText(/Google AQ \+ Open-Meteo/i)).toBeInTheDocument();

    const firstBar = screen.getByRole("button", { name: /^00:00 NAQI/i });
    fireEvent.keyDown(firstBar, { key: "ArrowRight" });
    expect(screen.getByText(/01:00: Satisfactory/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Tomorrow \(25–48h\)/i }));
    expect(screen.getByText(/00:00: Satisfactory/i)).toBeInTheDocument();
  });

  it("round-trips India map projection and builds Voronoi cells", () => {
    const pt = projectLatLon(28.6139, 77.209);
    expect(pt.x).toBeGreaterThan(0);
    expect(pt.x).toBeLessThan(MAP_WIDTH);
    expect(pt.y).toBeGreaterThan(0);
    expect(pt.y).toBeLessThan(MAP_HEIGHT);

    const unprojected = unprojectSvgPoint(pt.x, pt.y);
    expect(Math.abs(unprojected.latitude - 28.6139)).toBeLessThan(0.15);
    expect(Math.abs(unprojected.longitude - 77.209)).toBeLessThan(0.15);

    const cells = buildVoronoiCellPaths([
      { id: "Delhi NCR", point: projectLatLon(28.6139, 77.209) },
      { id: "Bengaluru", point: projectLatLon(12.9716, 77.5946) },
    ]);
    expect(cells["Delhi NCR"]).toContain("M");
    expect(cells["Bengaluru"]).toContain("Z");
  });

  it("loads live city preview on HomePage and switches cities with zero axe violations", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        const s = String(url);
        if (s.includes("/auth/refresh")) {
          return { ok: false, status: 401, json: async () => ({ detail: "None" }) };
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
        const city = s.includes("Mumbai") ? "Mumbai" : "Delhi NCR";
        return {
          ok: true,
          status: 200,
          json: async () => ({
            city,
            latitude: 19.07,
            longitude: 72.87,
            source: "open_meteo",
            fetched_at: "2026-11-27T01:00:00Z",
            naqi: city === "Mumbai" ? 168 : 340,
            band: city === "Mumbai" ? "Moderate" : "Very Poor",
            dominant_pollutant: "PM2.5",
            pm25: city === "Mumbai" ? 80.4 : 170.2,
            pm10: 120.0,
            cleanest_window: "13:00 – 15:00",
            indoor_with_hepa: 32,
            metro_co2e_year: 680,
          }),
        };
      }),
    );

    const { container } = render(
      <AuthProvider>
        <HomePage />
      </AuthProvider>,
    );

    expect(await screen.findByText("340")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mumbai" }));
    await waitFor(() => expect(screen.getByText("168")).toBeInTheDocument());
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders accessible GlobalError boundary with zero axe violations", async () => {
    const resetFn = vi.fn();
    const { container } = render(
      <GlobalError error={new Error("Telemetry down")} reset={resetFn} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Try again/i }));
    expect(resetFn).toHaveBeenCalled();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders accessible NotFound page with zero axe violations", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ detail: "None" }),
      }),
    );
    const { container } = render(
      <AuthProvider>
        <NotFound />
      </AuthProvider>,
    );
    expect(await screen.findByRole("heading", { name: /Page not found/i })).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});
