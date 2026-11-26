"use client";

import React, { useState } from "react";
import { SegmentedControl } from "@/shared/components/FormFields";
import type {
  CommuteMode,
  CookingFuel,
  PurifierLevel,
  WhatIfResponse,
  WindowState,
} from "@/shared/contracts";
import { getBandStyle } from "@/shared/naqiStyles";

interface WhatIfSimulatorPanelProps {
  readonly whatIf: WhatIfResponse;
  readonly onSimulate: (payload: {
    window_state: WindowState;
    purifier_level: PurifierLevel;
    target_commute: CommuteMode;
    target_cooking: CookingFuel;
  }) => Promise<void>;
}

const METRIC_BOX_CLASS = "rounded border border-hairline bg-canvas p-3";

const WINDOW_OPTIONS = [
  { value: "closed", label: "Sealed" },
  { value: "cracked", label: "Cracked" },
  { value: "open", label: "Open" },
];

const PURIFIER_OPTIONS = [
  { value: "off", label: "None" },
  { value: "low", label: "DIY / Low" },
  { value: "high", label: "HEPA High" },
];

const COMMUTE_OPTIONS = [
  { value: "metro", label: "Metro" },
  { value: "bus", label: "Bus" },
  { value: "cycle", label: "Cycle" },
  { value: "car_petrol", label: "Car" },
];

const COOKING_OPTIONS = [
  { value: "induction", label: "Induction" },
  { value: "png", label: "PNG" },
  { value: "lpg", label: "LPG" },
  { value: "biomass", label: "Biomass" },
];

function WhatIfMetricsGrid({
  whatIf,
}: {
  readonly whatIf: WhatIfResponse;
}): React.JSX.Element {
  const bandStyle = getBandStyle(whatIf.simulated_band);
  const maxNaqi = Math.max(whatIf.baseline_indoor_naqi, whatIf.simulated_indoor_naqi, 100);
  const simPct = Math.round((whatIf.simulated_indoor_naqi / maxNaqi) * 100);

  return (
    <>
      <div className="mt-4 rounded border border-hairline bg-well/60 p-3">
        <div className="flex justify-between font-mono text-xs text-muted">
          <span>Indoor NAQI Ripple Reduction</span>
          <span>
            {whatIf.baseline_indoor_naqi} → {whatIf.simulated_indoor_naqi}
          </span>
        </div>
        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-sm bg-well">
          <div
            style={{ width: `${simPct}%` }}
            className={`h-full transition-all duration-300 ${bandStyle.bar}`}
          />
        </div>
      </div>

      <div aria-live="polite" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className={METRIC_BOX_CLASS}>
          <div className="text-xs text-muted">Indoor NAQI Shift</div>
          <div className="mt-0.5 font-mono text-lg font-medium tabular-nums text-ink">
            {whatIf.baseline_indoor_naqi} → {whatIf.simulated_indoor_naqi}
          </div>
        </div>
        <div className={METRIC_BOX_CLASS}>
          <div className="text-xs text-muted">PM2.5 Avoided</div>
          <div className="mt-0.5 font-mono text-lg font-medium tabular-nums text-pine">
            {whatIf.pm25_avoided_ugm3.toFixed(1)} µg/m³
          </div>
        </div>
        <div className={METRIC_BOX_CLASS}>
          <div className="text-xs text-muted">Annual CO2e Saved</div>
          <div className="mt-0.5 font-mono text-lg font-medium tabular-nums text-pine">
            {whatIf.annual_co2e_saved_kg.toFixed(0)} kg
          </div>
        </div>
        <div className={METRIC_BOX_CLASS}>
          <div className="text-xs text-muted">Monthly Cost Delta</div>
          <div className="mt-0.5 font-mono text-lg font-medium tabular-nums text-ink">
            {whatIf.monthly_cost_delta_inr <= 0
              ? `-₹${Math.abs(whatIf.monthly_cost_delta_inr)}`
              : `+₹${whatIf.monthly_cost_delta_inr}`}
          </div>
        </div>
      </div>
    </>
  );
}

export function WhatIfSimulatorPanel({
  whatIf,
  onSimulate,
}: WhatIfSimulatorPanelProps): React.JSX.Element {
  const [windowState, setWindowState] = useState<WindowState>("closed");
  const [purifier, setPurifier] = useState<PurifierLevel>("high");
  const [commute, setCommute] = useState<CommuteMode>("metro");
  const [cooking, setCooking] = useState<CookingFuel>("induction");
  const bandStyle = getBandStyle(whatIf.simulated_band);

  function trigger(next: {
    window_state?: WindowState;
    purifier_level?: PurifierLevel;
    target_commute?: CommuteMode;
    target_cooking?: CookingFuel;
  }): void {
    onSimulate({
      window_state: next.window_state ?? windowState,
      purifier_level: next.purifier_level ?? purifier,
      target_commute: next.target_commute ?? commute,
      target_cooking: next.target_cooking ?? cooking,
    }).catch(() => undefined);
  }

  return (
    <section
      aria-labelledby="what-if-heading"
      className="rounded border border-hairline bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-4">
        <div>
          <h2 id="what-if-heading" className="font-serif text-2xl font-semibold text-ink">
            Test Combined Household Changes (What-If)
          </h2>
          <p className="mt-1 text-sm text-muted">
            See the combined effect on indoor air quality, carbon footprint, and monthly
            budget when you pair home fixes with travel or cooking swaps.
          </p>
        </div>
        <span className={`rounded border px-2.5 py-1 text-xs font-medium ${bandStyle.badge}`}>
          Simulated Indoor: {whatIf.simulated_band} ({whatIf.simulated_indoor_naqi})
        </span>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SegmentedControl
          label="Window Strategy"
          value={windowState}
          options={WINDOW_OPTIONS}
          onChange={(v) => {
            const val = v as WindowState;
            setWindowState(val);
            trigger({ window_state: val });
          }}
        />
        <SegmentedControl
          label="Air Purifier"
          value={purifier}
          options={PURIFIER_OPTIONS}
          onChange={(v) => {
            const val = v as PurifierLevel;
            setPurifier(val);
            trigger({ purifier_level: val });
          }}
        />
        <SegmentedControl
          label="Commute Mode"
          value={commute}
          options={COMMUTE_OPTIONS}
          onChange={(v) => {
            const val = v as CommuteMode;
            setCommute(val);
            trigger({ target_commute: val });
          }}
        />
        <SegmentedControl
          label="Cooking Fuel"
          value={cooking}
          options={COOKING_OPTIONS}
          onChange={(v) => {
            const val = v as CookingFuel;
            setCooking(val);
            trigger({ target_cooking: val });
          }}
        />
      </div>

      <WhatIfMetricsGrid whatIf={whatIf} />
    </section>
  );
}
