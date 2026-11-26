"use client";

import React, { useState } from "react";
import type { IndoorControlsState } from "@/features/dashboard/hooks/useDashboardData";
import {
  CheckboxField,
  SegmentedControl,
  SelectField,
} from "@/shared/components/FormFields";
import type {
  BudgetTier,
  CookingFuel,
  IncenseUsage,
  IndoorHack,
  IndoorSimulationResponse,
  PurifierLevel,
  WindowState,
} from "@/shared/contracts";
import { getBandStyle } from "@/shared/naqiStyles";

interface IndoorLabPanelProps {
  readonly indoor: IndoorSimulationResponse;
  readonly controls: IndoorControlsState;
  readonly onChange: (next: IndoorControlsState) => void;
}

const WINDOW_OPTIONS = [
  { value: "closed", label: "Sealed" },
  { value: "cracked", label: "Cracked" },
  { value: "open", label: "Open" },
];

const PURIFIER_OPTIONS = [
  { value: "off", label: "Off" },
  { value: "low", label: "Low" },
  { value: "high", label: "High HEPA" },
];

const FUEL_OPTIONS = [
  { value: "induction", label: "Induction" },
  { value: "png", label: "Piped Gas (PNG)" },
  { value: "lpg", label: "LPG Cylinder" },
  { value: "kerosene", label: "Kerosene" },
  { value: "biomass", label: "Biomass / Wood" },
];

const INCENSE_OPTIONS = [
  { value: "none", label: "None" },
  { value: "occasional", label: "Occasional" },
  { value: "daily", label: "Daily" },
];

const TIER_FILTERS: readonly { value: "all" | BudgetTier; label: string }[] = [
  { value: "all", label: "All Hacks" },
  { value: "free", label: "Free" },
  { value: "under_500", label: "Under ₹500" },
  { value: "premium", label: "Premium HEPA" },
];

function MitigationHacksSection({
  hacks,
}: {
  readonly hacks: readonly IndoorHack[];
}): React.JSX.Element {
  const [tierFilter, setTierFilter] = useState<"all" | BudgetTier>("all");
  const visible =
    tierFilter === "all" ? hacks : hacks.filter((item) => item.tier === tierFilter);

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-ink">
          Tiered Indoor Mitigation Actions
        </h3>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter hacks by budget tier">
          {TIER_FILTERS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              aria-pressed={tierFilter === tab.value}
              onClick={() => setTierFilter(tab.value)}
              className={`btn-tab ${
                tierFilter === tab.value
                  ? "border-ink bg-ink text-white shadow-sm"
                  : "border-hairline bg-canvas text-ink hover:border-zinc-400 hover:bg-well"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2 divide-y divide-hairline rounded border border-hairline">
        {visible.map((hack) => (
          <div
            key={hack.title}
            className="flex flex-wrap items-center justify-between gap-2 bg-canvas/60 px-3.5 py-2.5"
          >
            <div>
              <div className="text-sm font-medium text-ink">{hack.title}</div>
              <div className="text-xs text-muted">{hack.explanation}</div>
            </div>
            <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
              <span className="rounded border border-hairline bg-white px-2 py-0.5 text-ink">
                {hack.cost_inr === 0 ? "Free" : `₹${hack.cost_inr}`}
              </span>
              <span className="rounded border border-hairline bg-white px-2 py-0.5 text-pine">
                -{hack.pm25_reduction_ugm3.toFixed(1)} µg/m³
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function IndoorLabPanel({
  indoor,
  controls,
  onChange,
}: IndoorLabPanelProps): React.JSX.Element {
  const bandStyle = getBandStyle(indoor.naqi_band);
  const maxPm25 = Math.max(indoor.baseline_indoor_pm25, indoor.projected_indoor_pm25, 1);
  const baseWidthPct = Math.round((indoor.baseline_indoor_pm25 / maxPm25) * 100);
  const projWidthPct = Math.round((indoor.projected_indoor_pm25 / maxPm25) * 100);
  const reductionPct = Math.round(
    (indoor.pm25_avoided_ugm3 / Math.max(indoor.baseline_indoor_pm25, 1)) * 100,
  );

  return (
    <section
      aria-labelledby="indoor-lab-heading"
      className="rounded border border-hairline bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-4">
        <div>
          <h2 id="indoor-lab-heading" className="font-serif text-2xl font-semibold text-ink">
            Test Your Room Air (Before Buying Anything)
          </h2>
          <p className="mt-1 text-sm text-muted">
            Use this when outside air is bad: change windows, purifier speed, stove fuel,
            or incense to see how clean your bedroom stays.
          </p>
        </div>

        <div aria-live="polite" className="flex items-center gap-3">
          <div className="text-right">
            <div className="font-mono text-2xl font-semibold tabular-nums text-ink">
              {indoor.projected_indoor_pm25.toFixed(1)} µg/m³
            </div>
            <div className="font-mono text-xs text-pine">
              Indoor NAQI {indoor.projected_indoor_naqi} ({reductionPct}% cleaner)
            </div>
          </div>
          <span className={`rounded border px-2.5 py-1 text-xs font-medium ${bandStyle.badge}`}>
            {indoor.naqi_band}
          </span>
        </div>
      </div>

      <div className="mt-4 grid gap-3 rounded border border-hairline bg-canvas p-3.5 sm:grid-cols-2">
        <div>
          <div className="flex justify-between font-mono text-xs text-muted">
            <span>If Windows Stay Open</span>
            <span>{indoor.baseline_indoor_pm25.toFixed(1)} µg/m³</span>
          </div>
          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-sm bg-well">
            <div
              style={{ width: `${baseWidthPct}%` }}
              className="h-full bg-zinc-500 transition-all duration-300"
            />
          </div>
        </div>
        <div>
          <div className="flex justify-between font-mono text-xs text-ink">
            <span>With Your Chosen Controls</span>
            <span>{indoor.projected_indoor_pm25.toFixed(1)} µg/m³</span>
          </div>
          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-sm bg-well">
            <div
              style={{ width: `${projWidthPct}%` }}
              className={`h-full transition-all duration-300 ${bandStyle.bar}`}
            />
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <SegmentedControl
          label="Windows"
          value={controls.window_state}
          options={WINDOW_OPTIONS}
          onChange={(v) => onChange({ ...controls, window_state: v as WindowState })}
        />
        <SegmentedControl
          label="HEPA Purifier"
          value={controls.purifier_level}
          options={PURIFIER_OPTIONS}
          onChange={(v) => onChange({ ...controls, purifier_level: v as PurifierLevel })}
        />
        <SelectField
          id="indoor-fuel"
          label="Cooking Fuel"
          value={controls.cooking_fuel}
          options={FUEL_OPTIONS}
          onChange={(v) => onChange({ ...controls, cooking_fuel: v as CookingFuel })}
        />
        <SelectField
          id="indoor-incense"
          label="Incense / Dhoop"
          value={controls.incense_usage}
          options={INCENSE_OPTIONS}
          onChange={(v) => onChange({ ...controls, incense_usage: v as IncenseUsage })}
        />
        <div className="flex items-end pb-2">
          <CheckboxField
            label="Kitchen exhaust on"
            checked={controls.exhaust_fan_on}
            onChange={(v) => onChange({ ...controls, exhaust_fan_on: v })}
          />
        </div>
      </div>

      <MitigationHacksSection hacks={indoor.hacks} />
    </section>
  );
}
