"use client";

import React, { useState } from "react";
import type { IndiaMapCityReading, NAQIBand } from "@/shared/contracts";
import { getBandStyle } from "@/shared/naqiStyles";
import { CUSTOM_PIN_STATE } from "./useDynamicMapPins";

const NAQI_LEGEND: readonly { readonly band: NAQIBand; readonly range: string }[] = [
  { band: "Good", range: "0–50" },
  { band: "Satisfactory", range: "51–100" },
  { band: "Moderate", range: "101–200" },
  { band: "Poor", range: "201–300" },
  { band: "Very Poor", range: "301–400" },
  { band: "Severe", range: "401+" },
];

const PANEL_CARD_CLASS = "rounded border border-hairline bg-canvas p-3";

export function ColorGradingLegend(): React.JSX.Element {
  return (
    <div className={PANEL_CARD_CLASS}>
      <div className="text-xs font-medium text-ink">CPCB NAQI Color Grading</div>
      <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {NAQI_LEGEND.map((entry) => {
          const style = getBandStyle(entry.band);
          return (
            <div key={entry.band} className="flex items-center gap-1.5 text-[11px] text-muted">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 shrink-0 rounded-sm border border-black/15"
                style={{ backgroundColor: style.hex }}
              />
              <span className="truncate font-medium text-ink">{entry.band}</span>
              <span className="font-mono text-[10px]">({entry.range})</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CityDivisionGrid({
  cities,
  activeCity,
  onHoverCity,
  onSelectCity,
}: {
  readonly cities: readonly IndiaMapCityReading[];
  readonly activeCity: string;
  readonly onHoverCity: (city: string) => void;
  readonly onSelectCity: (city: string) => void;
}): React.JSX.Element {
  const [filterText, setFilterText] = useState("");
  const needle = filterText.trim().toLowerCase();
  const visible = needle
    ? cities.filter(
        (c) =>
          c.city.toLowerCase().includes(needle) ||
          c.state.toLowerCase().includes(needle),
      )
    : cities;

  return (
    <div className={PANEL_CARD_CLASS}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink">
          City Divisions ({visible.length}/{cities.length})
        </span>
        <label htmlFor="map-grid-filter" className="sr-only">
          Filter cities in list
        </label>
        <input
          id="map-grid-filter"
          type="text"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          placeholder="Filter list..."
          className="w-32 rounded border border-hairline bg-white px-2 py-1 text-xs text-ink"
        />
      </div>
      <div
        role="region"
        aria-label="City divisions list"
        className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto pr-1"
      >
        {visible.map((item) => {
          const style = getBandStyle(item.band);
          const selected = item.city.toLowerCase() === activeCity.toLowerCase();
          return (
            <button
              key={item.city}
              type="button"
              aria-pressed={selected}
              onMouseEnter={() => onHoverCity(item.city)}
              onFocus={() => onHoverCity(item.city)}
              onClick={() => {
                if (item.state !== CUSTOM_PIN_STATE) {
                  onSelectCity(item.city);
                }
              }}
              className={`flex min-h-[36px] items-center justify-between rounded border px-2.5 py-1.5 text-left text-xs transition-colors ${
                selected
                  ? "border-ink bg-surface font-semibold text-ink"
                  : "border-hairline bg-surface/70 text-ink hover:border-zinc-400"
              }`}
            >
              <span className="flex items-center gap-1.5 truncate">
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
                  style={{ backgroundColor: style.hex }}
                />
                <span className="truncate">{item.city}</span>
              </span>
              <span className="ml-2 font-mono font-semibold tabular-nums">{item.naqi}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
