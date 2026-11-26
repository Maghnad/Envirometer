"use client";

import React, { useState } from "react";
import { NaqiMeter } from "@/shared/components/NaqiMeter";
import type { AQIForecastResponse, HourlyForecastPoint } from "@/shared/contracts";
import { getBandStyle } from "@/shared/naqiStyles";

interface AqiForecastPanelProps {
  readonly forecast: AQIForecastResponse;
}

const STAT_BOX_CLASS = "rounded border border-hairline bg-canvas p-3";

function HourlyTrajectoryChart({
  hourly,
}: {
  readonly hourly: readonly HourlyForecastPoint[];
}): React.JSX.Element {
  const [dayTab, setDayTab] = useState<0 | 1>(0);
  const [selectedHourIdx, setSelectedHourIdx] = useState<number>(0);

  const windowSlice = dayTab === 0 ? hourly.slice(0, 24) : hourly.slice(24, 48);
  const activeSeries = windowSlice.length > 0 ? windowSlice : hourly.slice(0, 24);
  const maxNaqi = Math.max(...activeSeries.map((pt) => pt.naqi), 100);
  const inspected = activeSeries[selectedHourIdx] ?? activeSeries[0];

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-ink">
          Hour-by-Hour Pollution Forecast (Click any bar to check that hour)
        </h3>
        <div
          className="flex rounded border border-hairline bg-well p-0.5"
          role="group"
          aria-label="Forecast day window"
        >
          <button
            type="button"
            aria-pressed={dayTab === 0}
            onClick={() => {
              setDayTab(0);
              setSelectedHourIdx(0);
            }}
            className={`rounded-sm px-2.5 py-1 text-xs font-medium ${
              dayTab === 0 ? "bg-surface text-ink shadow-sm" : "text-muted"
            }`}
          >
            Today (Next 24h)
          </button>
          <button
            type="button"
            aria-pressed={dayTab === 1}
            onClick={() => {
              setDayTab(1);
              setSelectedHourIdx(0);
            }}
            className={`rounded-sm px-2.5 py-1 text-xs font-medium ${
              dayTab === 1 ? "bg-surface text-ink shadow-sm" : "text-muted"
            }`}
          >
            Tomorrow (25–48h)
          </button>
        </div>
      </div>

      <div
        role="region"
        aria-label="Hourly pollution forecast bars"
        className="mt-2 flex h-32 items-end gap-1 rounded border border-hairline bg-canvas p-2.5"
      >
        {activeSeries.map((point, idx) => {
          const heightPct = Math.max(10, Math.round((point.naqi / maxNaqi) * 100));
          const barStyle = getBandStyle(point.band);
          const selected = idx === selectedHourIdx;
          return (
            <button
              key={point.timestamp}
              type="button"
              onClick={() => setSelectedHourIdx(idx)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") {
                  setSelectedHourIdx((prev) => Math.min(activeSeries.length - 1, prev + 1));
                } else if (e.key === "ArrowLeft") {
                  setSelectedHourIdx((prev) => Math.max(0, prev - 1));
                }
              }}
              aria-label={`${point.hour_label} NAQI ${point.naqi} ${point.band}`}
              aria-pressed={selected}
              title={`${point.hour_label} — NAQI ${point.naqi} (${point.pm25} µg/m³)`}
              className={`flex h-full flex-1 flex-col items-center justify-end rounded-t-sm transition-opacity ${
                selected ? "ring-1 ring-ink" : "opacity-85 hover:opacity-100"
              }`}
            >
              <span
                style={{ height: `${heightPct}%` }}
                className={`block w-full rounded-t-sm ${barStyle.bar}`}
              />
            </button>
          );
        })}
      </div>

      {inspected && (
        <div
          aria-live="polite"
          className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-hairline bg-well/60 px-3 py-2 font-mono text-xs tabular-nums text-ink"
        >
          <span>
            {inspected.hour_label}: {inspected.band} (NAQI {inspected.naqi})
          </span>
          <span>
            Fine Dust {inspected.pm25.toFixed(1)} • Coarse Dust {inspected.pm10.toFixed(1)} •
            Traffic Gas {inspected.no2.toFixed(1)} µg/m³
          </span>
        </div>
      )}
    </div>
  );
}

export function AqiForecastPanel({
  forecast,
}: AqiForecastPanelProps): React.JSX.Element {
  const style = getBandStyle(forecast.current_band);

  return (
    <section
      aria-labelledby="aqi-panel-heading"
      className="rounded border border-hairline bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-4">
        <div>
          <h2 id="aqi-panel-heading" className="font-serif text-2xl font-semibold text-ink">
            {forecast.city} — Outside Air Quality & 48-Hour Forecast
          </h2>
          <p className="mt-1 text-sm text-muted">{forecast.health_advisory}</p>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="font-mono text-3xl font-semibold tabular-nums text-ink">
              {forecast.current_naqi}
            </div>
            <div className="text-xs text-muted">
              Air Score ({forecast.dominant_pollutant})
            </div>
          </div>
          <span className={`rounded border px-2.5 py-1 text-xs font-medium ${style.badge}`}>
            {forecast.current_band}
          </span>
        </div>
      </div>

      <div className="mt-4">
        <NaqiMeter naqi={forecast.current_naqi} band={forecast.current_band} />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className={STAT_BOX_CLASS}>
          <div className="text-xs text-muted">Fine Dust (PM2.5)</div>
          <div className="mt-0.5 font-mono text-lg font-medium tabular-nums text-ink">
            {forecast.current_pm25.toFixed(1)} µg/m³
          </div>
        </div>
        <div className={STAT_BOX_CLASS}>
          <div className="text-xs text-muted">Coarse Dust (PM10)</div>
          <div className="mt-0.5 font-mono text-lg font-medium tabular-nums text-ink">
            {forecast.current_pm10.toFixed(1)} µg/m³
          </div>
        </div>
        <div className={STAT_BOX_CLASS}>
          <div className="text-xs text-muted">Main Pollutant</div>
          <div className="mt-0.5 font-mono text-lg font-medium text-ink">
            {forecast.dominant_pollutant}
          </div>
        </div>
        <div className={STAT_BOX_CLASS}>
          <div className="text-xs text-muted">Live Source</div>
          <div className="mt-0.5 font-mono text-sm font-medium text-ink">
            {forecast.source.includes("google_air_quality")
              ? "Google AQ + Open-Meteo"
              : "Open-Meteo Live"}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-muted">
            Updated{" "}
            {new Date(forecast.fetched_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </div>
        </div>
      </div>

      <HourlyTrajectoryChart hourly={forecast.hourly} />
    </section>
  );
}
