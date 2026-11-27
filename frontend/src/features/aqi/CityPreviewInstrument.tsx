"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ApiClientError, apiRequest } from "@/shared/api";
import { NaqiMeter } from "@/shared/components/NaqiMeter";
import type { AQIPreviewResponse, CityOption } from "@/shared/contracts";
import { getBandStyle } from "@/shared/naqiStyles";

const PREVIEW_TILE_CLASS = "rounded border border-hairline bg-canvas p-3";
const DEFAULT_CITY = "Delhi NCR";
const QUICK_CITY_NAMES = [DEFAULT_CITY, "Gurugram", "Lucknow", "Mumbai", "Bengaluru"];

function useLiveCityPreview() {
  const [cityList, setCityList] = useState<string[]>(QUICK_CITY_NAMES);
  const [selectedCity, setSelectedCity] = useState(DEFAULT_CITY);
  const [preview, setPreview] = useState<AQIPreviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPreview = useCallback(
    async (city: string, refresh = false): Promise<void> => {
      const target = city.trim() || DEFAULT_CITY;
      setSelectedCity(target);
      setLoading(true);
      setError(null);
      try {
        const query = `city=${encodeURIComponent(target)}&refresh=${refresh ? "true" : "false"}`;
        const data = await apiRequest<AQIPreviewResponse>(`/aqi/preview?${query}`);
        setPreview(data);
        setSelectedCity(data.city);
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Could not load live Open-Meteo telemetry.",
        );
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    apiRequest<CityOption[]>("/profiles/cities")
      .then((rows) => {
        if (rows.length > 0) {
          setCityList(rows.slice(0, 5).map((item) => item.name));
        }
      })
      .catch(() => undefined);
    loadPreview(DEFAULT_CITY, false).catch(() => undefined);
  }, [loadPreview]);

  return { cityList, selectedCity, preview, loading, error, loadPreview };
}

function PreviewMetricsGrid({
  preview,
  updating,
}: {
  readonly preview: AQIPreviewResponse;
  readonly updating: boolean;
}): React.JSX.Element {
  const bandStyle = getBandStyle(preview.band);

  return (
    <div
      aria-live="polite"
      aria-busy={updating}
      className={`mt-5 space-y-4 transition-opacity duration-150 ${
        updating ? "opacity-60" : "opacity-100"
      }`}
    >
      <div className="flex items-end justify-between">
        <div>
          <div className="text-xs text-muted">
            Outside Air Score (NAQI) • {preview.city}
          </div>
          <div className="font-mono text-4xl font-semibold tabular-nums text-ink">
            {preview.naqi}
          </div>
        </div>
        <span className={`rounded border px-2.5 py-1 text-xs font-medium ${bandStyle.badge}`}>
          {preview.band}
        </span>
      </div>

      <NaqiMeter naqi={preview.naqi} band={preview.band} />

      <div className="grid grid-cols-2 gap-2.5 border-t border-hairline pt-4">
        <div className={PREVIEW_TILE_CLASS}>
          <div className="text-xs text-muted">Fine Dust Outside (PM2.5)</div>
          <div className="mt-0.5 font-mono text-base font-medium tabular-nums text-ink">
            {preview.pm25.toFixed(1)} µg/m³
          </div>
        </div>
        <div className={PREVIEW_TILE_CLASS}>
          <div className="text-xs text-muted">Best Time to Open Windows</div>
          <div className="mt-0.5 font-mono text-base font-medium tabular-nums text-ink">
            {preview.cleanest_window}
          </div>
        </div>
        <div className={PREVIEW_TILE_CLASS}>
          <div className="text-xs text-muted">Room Air With Purifier</div>
          <div className="mt-0.5 font-mono text-base font-medium tabular-nums text-pine">
            Score {preview.indoor_with_hepa} (Safer)
          </div>
        </div>
        <div className={PREVIEW_TILE_CLASS}>
          <div className="text-xs text-muted">If You Switch Car to Metro</div>
          <div className="mt-0.5 font-mono text-base font-medium tabular-nums text-pine">
            -{preview.metro_co2e_year} kg CO2e/yr
          </div>
        </div>
      </div>

      <div className="font-mono text-[11px] text-muted">
        Source: Open-Meteo Live • Updated {new Date(preview.fetched_at).toLocaleTimeString()}
      </div>
    </div>
  );
}

export function CityPreviewInstrument(): React.JSX.Element {
  const { cityList, selectedCity, preview, loading, error, loadPreview } =
    useLiveCityPreview();
  const [cityQuery, setCityQuery] = useState("");

  return (
    <section
      aria-label="Live City Air Preview"
      className="rounded border border-hairline bg-surface p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
        <div>
          <h2 className="font-serif text-lg font-semibold text-ink">
            Live City Air Preview
          </h2>
          <p className="text-xs text-muted">
            Real-time Open-Meteo readings compute window, room, and travel guidance
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => {
            loadPreview(selectedCity, true).catch(() => undefined);
          }}
          className="btn-secondary !px-2.5 !py-1 !text-xs"
        >
          {loading ? "Syncing..." : "Refresh live"}
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Sample cities">
        {cityList.map((cityName) => {
          const active = cityName.toLowerCase() === selectedCity.toLowerCase();
          return (
            <button
              key={cityName}
              type="button"
              aria-pressed={active}
              onClick={() => {
                loadPreview(cityName, false).catch(() => undefined);
              }}
              className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                active
                  ? "border-ink bg-ink text-white"
                  : "border-hairline bg-canvas text-ink hover:bg-well"
              }`}
            >
              {cityName}
            </button>
          );
        })}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (cityQuery.trim().length >= 2) {
            loadPreview(cityQuery.trim(), false).catch(() => undefined);
          }
        }}
        className="mt-3 flex gap-2"
      >
        <label htmlFor="landing-city-search" className="sr-only">
          Search any city live air score
        </label>
        <input
          id="landing-city-search"
          type="text"
          value={cityQuery}
          onChange={(e) => setCityQuery(e.target.value)}
          placeholder="Search any city (e.g. Pune, Jaipur, London)"
          className="flex-1 rounded border border-hairline bg-white px-2.5 py-1.5 text-xs text-ink"
        />
        <button type="submit" disabled={loading} className="btn-secondary !px-3 !py-1.5 !text-xs">
          Check live
        </button>
      </form>

      {error && (
        <div role="alert" className="mt-4 rounded border border-red-300 bg-red-50 p-3 text-xs text-red-900">
          {error}
        </div>
      )}

      {!error && loading && !preview && (
        <p className="mt-6 text-sm text-muted">Fetching live Open-Meteo reading...</p>
      )}

      {preview && <PreviewMetricsGrid preview={preview} updating={loading} />}
    </section>
  );
}
