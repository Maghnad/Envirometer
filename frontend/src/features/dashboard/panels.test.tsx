import React from "react";
import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it, vi } from "vitest";
import { AqiForecastPanel } from "@/features/aqi/AqiForecastPanel";
import { IndiaAqiMapPanel } from "@/features/aqi/IndiaAqiMapPanel";
import { DailyPlanPanel } from "@/features/routines/DailyPlanPanel";
import { SwapAdvisorPanel } from "@/features/swaps/SwapAdvisorPanel";
import type {
  AQIForecastResponse,
  DailyAirPlanResponse,
  IndiaMapResponse,
  SwapComparisonResponse,
} from "@/shared/contracts";

const SAMPLE_FORECAST: AQIForecastResponse = {
  city: "Delhi NCR",
  latitude: 28.6139,
  longitude: 77.209,
  source: "open_meteo",
  fetched_at: "2026-11-27T00:00:00Z",
  current_naqi: 345,
  current_band: "Very Poor",
  dominant_pollutant: "PM2.5",
  current_pm25: 178.0,
  current_pm10: 263.4,
  health_advisory: "Very Poor winter smog. Avoid outdoor exercise.",
  hourly: Array.from({ length: 24 }, (_, idx) => ({
    timestamp: `2026-11-26T${String(idx).padStart(2, "0")}:00:00Z`,
    hour_label: `${String(idx).padStart(2, "0")}:00`,
    pm25: 140,
    pm10: 200,
    no2: 40,
    o3: 32,
    naqi: 315,
    dominant_pollutant: "PM2.5",
    band: "Very Poor",
  })),
};

const SAMPLE_ROUTINE: DailyAirPlanResponse = {
  city: "Delhi NCR",
  current_naqi: 345,
  current_band: "Very Poor",
  cleanest_window: {
    start_hour: "14:00",
    end_hour: "16:00",
    avg_pm25: 98.0,
    avg_naqi: 227,
    band: "Poor",
    pm25_avoided_vs_peak_ugm3: 80.0,
  },
  slots: [
    {
      slot_label: "Cleanest Ventilation Window",
      time_window: "14:00 - 16:00",
      activity: "Cross-Ventilate Home",
      recommendation: "Open opposite windows for 25 mins.",
      expected_naqi: 227,
      band: "Poor",
      pm25_avoided_ugm3: 80.0,
      co2e_saved_kg: 0,
      cost_delta_inr: 0,
    },
  ],
  total_pm25_avoided_ugm3: 80.0,
  total_co2e_saved_kg: 2.6,
  narrative_summary: "Cross-ventilate strictly during 14:00 - 16:00.",
};

const SAMPLE_SWAPS: SwapComparisonResponse = {
  city: "Delhi NCR",
  baseline_outdoor_pm25: 178.0,
  swaps: [
    {
      category: "commute",
      from_option: "car_petrol",
      to_option: "metro",
      co2e_saved_kg_per_day: 2.62,
      co2e_saved_kg_per_year: 681.2,
      pm25_avoided_ugm3: 106.8,
      monthly_cost_delta_inr: -2217,
      projected_naqi_impact: 226,
      naqi_band: "Poor",
    },
  ],
  total_co2e_saved_kg_per_year: 1192.2,
  total_pm25_avoided_ugm3: 125.8,
  total_monthly_cost_delta_inr: -2577,
};

describe("Envirometer Panels Accessibility and Telemetry", () => {
  it("renders AQI forecast panel with zero axe violations", async () => {
    const { container } = render(<AqiForecastPanel forecast={SAMPLE_FORECAST} />);
    expect(screen.getByText(/Delhi NCR/i)).toBeInTheDocument();
    expect(screen.getByText("345")).toBeInTheDocument();
    expect(screen.getByRole("meter")).toHaveAttribute(
      "aria-valuetext",
      "345 (Very Poor)",
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders Daily Air Plan with Cleanest Window Finder and passes axe", async () => {
    const { container } = render(<DailyPlanPanel routine={SAMPLE_ROUTINE} />);
    expect(screen.getByText("14:00 – 16:00")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /\+ Google Calendar/i })).toHaveAttribute(
      "href",
      expect.stringContaining("calendar.google.com/calendar/render"),
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders Swap Advisor panel with quantified CO2e and passes axe", async () => {
    const onChange = vi.fn();
    const { container } = render(
      <SwapAdvisorPanel
        swaps={SAMPLE_SWAPS}
        controls={{ target_commute: "metro", target_cooking: "induction" }}
        onChange={onChange}
      />,
    );
    expect(screen.getByText(/-1192.2 kg CO2e\/yr/i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /View live route on Google Maps/i }),
    ).toHaveAttribute("href", expect.stringContaining("google.com/maps/dir"));
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders India AQI map with city divisions and zero axe violations", async () => {
    const sampleMap: IndiaMapResponse = {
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
    const { container } = render(
      <IndiaAqiMapPanel
        indiaMap={sampleMap}
        activeCity="Delhi NCR"
        onSelectCity={vi.fn()}
        onRefreshMap={vi.fn()}
      />,
    );
    expect(screen.getByText(/India Air Quality Map/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Bengaluru, Karnataka: NAQI 73/i }),
    ).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});
