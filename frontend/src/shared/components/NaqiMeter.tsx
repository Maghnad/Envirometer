import React from "react";
import type { NAQIBand } from "@/shared/contracts";
import { getBandStyle } from "@/shared/naqiStyles";

interface NaqiMeterProps {
  readonly naqi: number;
  readonly band: NAQIBand;
  readonly compact?: boolean;
}

const SEGMENTS = [
  { label: "Good", width: "10%", color: "bg-emerald-700" },
  { label: "Satisfactory", width: "10%", color: "bg-lime-700" },
  { label: "Moderate", width: "20%", color: "bg-amber-600" },
  { label: "Poor", width: "20%", color: "bg-orange-600" },
  { label: "Very Poor", width: "20%", color: "bg-red-600" },
  { label: "Severe", width: "20%", color: "bg-rose-900" },
];

export function NaqiMeter({
  naqi,
  band,
  compact = false,
}: NaqiMeterProps): React.JSX.Element {
  const boundedNaqi = Math.min(500, Math.max(0, Math.round(naqi)));
  const clampedPct = Math.min(98, Math.max(2, (naqi / 500) * 100));
  const style = getBandStyle(band);

  return (
    <div
      role="meter"
      aria-label="CPCB NAQI Air Quality Meter"
      aria-valuemin={0}
      aria-valuemax={500}
      aria-valuenow={boundedNaqi}
      aria-valuetext={`${boundedNaqi} (${band})`}
    >
      <div className="relative pt-3" aria-hidden="true">
        <div
          style={{ left: `${clampedPct}%` }}
          className="absolute top-0 -translate-x-1/2"
        >
          <div className={`h-2.5 w-0.5 ${style.bar}`} />
        </div>
        <div className="flex h-2 w-full overflow-hidden rounded-sm">
          {SEGMENTS.map((seg) => (
            <div
              key={seg.label}
              style={{ width: seg.width }}
              title={seg.label}
              className={seg.color}
            />
          ))}
        </div>
      </div>

      {!compact && (
        <div className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-muted">
          <span>0</span>
          <span>100</span>
          <span>200</span>
          <span>300</span>
          <span>400</span>
          <span>500</span>
        </div>
      )}
    </div>
  );
}
