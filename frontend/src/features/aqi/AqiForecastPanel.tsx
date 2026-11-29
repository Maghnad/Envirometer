"use client";

import React, { useRef, useState } from "react";
import { MetricTile } from "@/shared/components/MetricTile";
import { NaqiMeter } from "@/shared/components/NaqiMeter";
import type { AQIForecastResponse, HourlyForecastPoint } from "@/shared/contracts";
import { getBandStyle } from "@/shared/naqiStyles";

interface AqiForecastPanelProps {
  readonly forecast: AQIForecastResponse;
}

function HourlyDataTable({
  series,
}: {
  readonly series: readonly HourlyForecastPoint[];
}): React.JSX.Element {
  return (
    <details className="mt-3 rounded border border-hairline bg-canvas/70 px-3 py-2">
      <summary className="cursor-pointer py-1 text-xs font-medium text-pine hover:text-ink">
        View 24-hour accessible air-quality data table
      </summary>
      <div className="mt-2 max-h-60 overflow-auto">
        <table className="w-full border-collapse text-left font-mono text-xs tabular-nums">
          <caption className="sr-only">
            Hourly CPCB NAQI and pollutant forecast values
          </caption>
          <thead>
            <tr className="border-b border-hairline text-muted">
              <th scope="col" className="py-1.5 pr-3 font-medium">Hour</th>
              <th scope="col" className="py-1.5 pr-3 font-medium">NAQI</th>
              <th scope="col" className="py-1.5 pr-3 font-medium">Band</th>
              <th scope="col" className="py-1.5 pr-3 font-medium">PM2.5</th>
              <th scope="col" className="py-1.5 pr-3 font-medium">PM10</th>
              <th scope="col" className="py-1.5 font-medium">NO2</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {series.map((pt) => (
              <tr key={pt.timestamp}>
                <th scope="row" className="py-1 pr-3 font-medium text-ink">
                  {pt.hour_label}
                </th>
                <td className="py-1 pr-3">{pt.naqi}</td>
                <td className="py-1 pr-3 font-sans">{pt.band}</td>
                <td className="py-1 pr-3">{pt.pm25.toFixed(1)}</td>
                <td className="py-1 pr-3">{pt.pm10.toFixed(1)}</td>
                <td className="py-1">{pt.no2.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function HourlyTrajectoryChart({
  hourly,
}: {
  readonly hourly: readonly HourlyForecastPoint[];
}): React.JSX.Element {
  const [dayTab, setDayTab] = useState<0 | 1>(0);
  const [selectedHourIdx, setSelectedHourIdx] = useState<number>(0);
  const barRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const windowSlice = dayTab === 0 ? hourly.slice(0, 24) : hourly.slice(24, 48);
  const activeSeries = windowSlice.length > 0 ? windowSlice : hourly.slice(0, 24);
  const maxNaqi = Math.max(...activeSeries.map((pt) => pt.naqi), 100);
  const inspected = activeSeries[selectedHourIdx] ?? activeSeries[0];

  function selectAndFocusHour(nextIdx: number): void {
    const clamped = Math.max(0, Math.min(activeSeries.length - 1, nextIdx));
    setSelectedHourIdx(clamped);
    barRefs.current[clamped]?.focus();
  }

  function handleBarKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, idx: number): void {
    const keyOffsets: Record<string, number> = {
      ArrowRight: idx + 1,
      ArrowLeft: idx - 1,
      Home: 0,
      End: activeSeries.length - 1,
    };
    const nextIdx = keyOffsets[e.key];
    if (nextIdx !== undefined) {
      e.preventDefault();
      selectAndFocusHour(nextIdx);
    }
  }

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
            className={`min-h-[36px] rounded-sm px-2.5 py-1 text-xs font-medium ${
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
            className={`min-h-[36px] rounded-sm px-2.5 py-1 text-xs font-medium ${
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
              ref={(el) => {
                barRefs.current[idx] = el;
              }}
              type="button"
              onClick={() => setSelectedHourIdx(idx)}
              onKeyDown={(e) => handleBarKeyDown(e, idx)}
              aria-label={`${point.hour_label} NAQI ${point.naqi} ${point.band}`}
              aria-pressed={selected}
              title={`${point.hour_label} — NAQI ${point.naqi} (${point.pm25} µg/m³)`}
              className={`flex h-full min-w-[8px] flex-1 flex-col items-center justify-end rounded-t-sm transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3527] ${
                selected ? "ring-1 ring-ink" : "opacity-85 hover:opacity-100"
              }`}
            >
              <span
                aria-hidden="true"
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

      <HourlyDataTable series={activeSeries} />
    </div>
  );
}

export function AqiForecastPanel({
  forecast,
}: AqiForecastPanelProps): React.JSX.Element {
  const style = getBandStyle(forecast.current_band);
  const updatedTime = new Date(forecast.fetched_at).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <section
      aria-labelledby="aqi-panel-heading"
      className="rounded border border-hairline bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-4">
        <div>
          <h2 id="aqi-panel-heading" className="font-serif text-2xl font-semibold text-ink">
            {forecast.city} — Outside Air Quality &amp; 48-Hour Forecast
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
        <MetricTile label="Fine Dust (PM2.5)" value={`${forecast.current_pm25.toFixed(1)} µg/m³`} />
        <MetricTile label="Coarse Dust (PM10)" value={`${forecast.current_pm10.toFixed(1)} µg/m³`} />
        <MetricTile label="Main Pollutant" value={forecast.dominant_pollutant} />
        <MetricTile
          label="Live Source"
          valueSizeClass="text-sm"
          value={
            forecast.source.includes("google_air_quality")
              ? "Google AQ + Open-Meteo"
              : "Open-Meteo Live"
          }
          subtext={`Updated ${updatedTime}`}
        />
      </div>

      <HourlyTrajectoryChart hourly={forecast.hourly} />
    </section>
  );
}
