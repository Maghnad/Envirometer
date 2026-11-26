"use client";

import React from "react";
import type { SwapControlsState } from "@/features/dashboard/hooks/useDashboardData";
import { SegmentedControl } from "@/shared/components/FormFields";
import type {
  CommuteMode,
  CookingFuel,
  SwapComparisonResponse,
} from "@/shared/contracts";
import { getBandStyle } from "@/shared/naqiStyles";

interface SwapAdvisorPanelProps {
  readonly swaps: SwapComparisonResponse;
  readonly controls: SwapControlsState;
  readonly onChange: (next: SwapControlsState) => void;
}

const COMMUTE_TARGETS = [
  { value: "metro", label: "Metro" },
  { value: "bus", label: "Bus" },
  { value: "cycle", label: "Cycle" },
  { value: "walk", label: "Walk" },
  { value: "two_wheeler", label: "2-Wheeler" },
];

const COOKING_TARGETS = [
  { value: "induction", label: "Induction" },
  { value: "png", label: "PNG Gas" },
  { value: "lpg", label: "LPG" },
];

export function SwapAdvisorPanel({
  swaps,
  controls,
  onChange,
}: SwapAdvisorPanelProps): React.JSX.Element {
  return (
    <section
      aria-labelledby="swap-advisor-heading"
      className="rounded border border-hairline bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-4">
        <div>
          <h2
            id="swap-advisor-heading"
            className="font-serif text-2xl font-semibold text-ink"
          >
            Compare Travel & Cooking Swaps
          </h2>
          <p className="mt-1 text-sm text-muted">
            Use this for long-term decisions: pick a cleaner commute or stove below to see
            yearly carbon reduction, smoke avoided, and monthly rupee savings.
          </p>
        </div>

        <div aria-live="polite" className="text-right font-mono tabular-nums">
          <div className="text-2xl font-semibold text-pine">
            -{swaps.total_co2e_saved_kg_per_year.toFixed(1)} kg CO2e/yr
          </div>
          <div className="text-xs text-muted">
            -{swaps.total_pm25_avoided_ugm3.toFixed(1)} µg/m³ |{" "}
            {swaps.total_monthly_cost_delta_inr <= 0
              ? `Saves ₹${Math.abs(swaps.total_monthly_cost_delta_inr)}/mo`
              : `+₹${swaps.total_monthly_cost_delta_inr}/mo`}
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <SegmentedControl
          label="Target Commute Mode"
          value={controls.target_commute}
          options={COMMUTE_TARGETS}
          onChange={(v) =>
            onChange({ ...controls, target_commute: v as CommuteMode })
          }
        />
        <SegmentedControl
          label="Target Cooking Fuel"
          value={controls.target_cooking}
          options={COOKING_TARGETS}
          onChange={(v) =>
            onChange({ ...controls, target_cooking: v as CookingFuel })
          }
        />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {swaps.swaps.map((item) => {
          const bandStyle = getBandStyle(item.naqi_band);
          return (
            <div
              key={item.category}
              className={`rounded border border-hairline border-l-4 bg-canvas/70 p-4 ${bandStyle.accentBorder}`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <div className="text-sm font-semibold capitalize text-ink">
                  {item.category}: {item.from_option} → {item.to_option}
                </div>
                <span className={`rounded border px-2 py-0.5 font-mono text-xs ${bandStyle.badge}`}>
                  NAQI {item.projected_naqi_impact}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-3 font-mono text-xs tabular-nums text-muted">
                <span>-{item.co2e_saved_kg_per_year.toFixed(0)} kg CO2e/yr</span>
                <span>-{item.pm25_avoided_ugm3.toFixed(1)} µg/m³</span>
                <span>
                  {item.monthly_cost_delta_inr <= 0
                    ? `Saves ₹${Math.abs(item.monthly_cost_delta_inr)}/mo`
                    : `+₹${item.monthly_cost_delta_inr}/mo`}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-xs text-muted">
        <span>Verify local transit stations and commute times before switching mode.</span>
        <a
          href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
            swaps.city,
          )}&travelmode=${controls.target_commute === "cycle" ? "bicycling" : "transit"}`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-pine underline underline-offset-4 hover:text-ink"
        >
          View live route on Google Maps →
        </a>
      </div>
    </section>
  );
}
