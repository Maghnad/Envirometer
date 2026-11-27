import React from "react";
import { NaqiMeter } from "@/shared/components/NaqiMeter";
import type { IndiaMapCityReading } from "@/shared/contracts";
import { getBandStyle } from "@/shared/naqiStyles";
import { CUSTOM_PIN_STATE } from "./useDynamicMapPins";

export function CityInspectorCard({
  inspected,
  isCurrentCity,
  onSelectCity,
}: {
  readonly inspected: IndiaMapCityReading;
  readonly isCurrentCity: boolean;
  readonly onSelectCity: (city: string) => void;
}): React.JSX.Element {
  const style = getBandStyle(inspected.band);
  const canSwitch = inspected.state !== CUSTOM_PIN_STATE && !isCurrentCity;

  return (
    <div aria-live="polite" className="rounded border border-hairline bg-canvas p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-xs font-medium text-muted">{inspected.state}</div>
          <h3 className="font-serif text-xl font-semibold text-ink">{inspected.city}</h3>
        </div>
        <span className={`rounded border px-2.5 py-0.5 text-xs font-medium ${style.badge}`}>
          {inspected.band}
        </span>
      </div>

      <div className="mt-3 flex items-baseline gap-2">
        <span className="font-mono text-3xl font-semibold tabular-nums text-ink">
          {inspected.naqi}
        </span>
        <span className="text-xs text-muted">
          NAQI • Dominant: {inspected.dominant_pollutant}
        </span>
      </div>

      <div className="mt-2.5">
        <NaqiMeter naqi={inspected.naqi} band={inspected.band} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-xs text-ink">
        <div className="rounded border border-hairline bg-surface px-2.5 py-1.5">
          PM2.5: {inspected.pm25.toFixed(1)} µg/m³
        </div>
        <div className="rounded border border-hairline bg-surface px-2.5 py-1.5">
          PM10: {inspected.pm10.toFixed(1)} µg/m³
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${inspected.latitude},${inspected.longitude}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-medium text-pine underline underline-offset-4 hover:text-ink"
        >
          Open in Google Maps →
        </a>
        {canSwitch ? (
          <button
            type="button"
            onClick={() => onSelectCity(inspected.city)}
            className="btn-primary !px-3 !py-1.5 !text-xs"
          >
            Switch to {inspected.city}
          </button>
        ) : (
          <span className="text-xs text-muted">
            {isCurrentCity ? "Active on dashboard" : "Pinned coordinate"}
          </span>
        )}
      </div>
    </div>
  );
}
