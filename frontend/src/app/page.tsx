"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/features/auth/AuthContext";
import { ApiClientError, apiRequest } from "@/shared/api";
import { NaqiMeter } from "@/shared/components/NaqiMeter";
import { TopNav } from "@/shared/components/TopNav";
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
        Source: Open-Meteo Live • Updated{" "}
        {new Date(preview.fetched_at).toLocaleTimeString()}
      </div>
    </div>
  );
}

function CityPreviewInstrument(): React.JSX.Element {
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

function ArrowRightIcon(): React.JSX.Element {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      fill="none"
      className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
    >
      <path
        d="M3.5 8h9m0 0L9 4.5M12.5 8 9 11.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HowItWorksSteps(): React.JSX.Element {
  return (
    <ol className="mt-10 grid grid-cols-1 gap-4 border-t border-hairline pt-6 sm:grid-cols-3">
      <li>
        <div className="font-mono text-xs font-medium text-pine">Step 1 • Setup</div>
        <div className="mt-1 text-sm font-semibold text-ink">Describe your home</div>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Choose any city, kids or elders at home, commute mode, and cooking fuel.
        </p>
      </li>
      <li>
        <div className="font-mono text-xs font-medium text-pine">Step 2 • Morning</div>
        <div className="mt-1 text-sm font-semibold text-ink">Check live timings</div>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          See exact hours to air out rooms, commute, walk, or keep kids indoors.
        </p>
      </li>
      <li>
        <div className="font-mono text-xs font-medium text-pine">Step 3 • Improve</div>
        <div className="mt-1 text-sm font-semibold text-ink">Test room &amp; travel fixes</div>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Simulate purifiers, zero-cost hacks, and metro/induction savings before buying.
        </p>
      </li>
    </ol>
  );
}

export default function HomePage(): React.JSX.Element {
  const router = useRouter();
  const { user, loginDemo } = useAuth();
  const [startingDemo, setStartingDemo] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);

  async function handleDemoLaunch(): Promise<void> {
    setStartingDemo(true);
    setDemoError(null);
    try {
      await loginDemo();
      router.push("/dashboard");
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Could not start Demo Household. Ensure backend is running on port 8000.";
      setDemoError(msg);
    } finally {
      setStartingDemo(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas">
      <TopNav activeRoute="home" />
      <main id="main-content" className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-start">
          <div>
            <h1 className="font-serif text-4xl font-semibold leading-[1.12] tracking-tight text-ink sm:text-5xl">
              Know when to open windows, when to stay inside, and what actually cleans your air.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-muted">
              Built for families dealing with winter smog. Enter any city,
              family members, commute, and stove once to get live daily schedules,
              room-level air fixes, and travel swap savings.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              {user ? (
                <Link href="/dashboard" className="group btn-primary">
                  <span>Open my daily air plan</span>
                  <ArrowRightIcon />
                </Link>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={startingDemo}
                    onClick={() => {
                      handleDemoLaunch().catch(() => undefined);
                    }}
                    className="group btn-primary"
                  >
                    <span>
                      {startingDemo
                        ? "Loading demo household..."
                        : "Try Demo Household (Delhi NCR)"}
                    </span>
                    <ArrowRightIcon />
                  </button>
                  <Link href="/signup" className="btn-secondary">
                    Set up your own home
                  </Link>
                  <Link href="/login" className="btn-ghost">
                    Sign in
                  </Link>
                </>
              )}
            </div>

            {demoError && (
              <div
                role="alert"
                aria-live="polite"
                className="mt-4 max-w-xl rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900"
              >
                {demoError}
              </div>
            )}

            <HowItWorksSteps />
          </div>

          <CityPreviewInstrument />
        </div>
      </main>
    </div>
  );
}
