"use client";

import React, { useMemo, useState } from "react";
import { ApiClientError, apiRequest } from "@/shared/api";
import { NaqiMeter } from "@/shared/components/NaqiMeter";
import type {
  AQIPreviewResponse,
  IndiaMapCityReading,
  IndiaMapResponse,
  NAQIBand,
} from "@/shared/contracts";
import { getBandStyle } from "@/shared/naqiStyles";
import {
  INDIA_OUTLINE_PATH,
  MAP_HEIGHT,
  MAP_WIDTH,
  type Point2D,
  buildVoronoiCellPaths,
  projectLatLon,
  unprojectSvgPoint,
} from "./indiaMapGeometry";

interface IndiaAqiMapPanelProps {
  readonly indiaMap: IndiaMapResponse;
  readonly activeCity: string;
  readonly onSelectCity: (city: string) => void;
  readonly onRefreshMap: () => void;
  readonly refreshing?: boolean;
}

const NAQI_LEGEND: readonly { readonly band: NAQIBand; readonly range: string }[] = [
  { band: "Good", range: "0–50" },
  { band: "Satisfactory", range: "51–100" },
  { band: "Moderate", range: "101–200" },
  { band: "Poor", range: "201–300" },
  { band: "Very Poor", range: "301–400" },
  { band: "Severe", range: "401+" },
];

const ANCHOR_LABELS = new Set([
  "Leh",
  "Srinagar",
  "Jaipur",
  "Delhi NCR",
  "Lucknow",
  "Patna",
  "Guwahati",
  "Ahmedabad",
  "Bhopal",
  "Kolkata",
  "Mumbai",
  "Hyderabad",
  "Bengaluru",
  "Chennai",
  "Kochi",
]);

const PANEL_CARD_CLASS = "rounded border border-hairline bg-canvas p-3";
const CUSTOM_PIN_STATE = "Custom Pin";

function resolveSvgCoords(
  svg: SVGSVGElement | null,
  event: React.SyntheticEvent<SVGPathElement>,
): { latitude: number; longitude: number } | null {
  if (!svg || !("clientX" in event)) return null;
  const mouseEvent = event as unknown as React.MouseEvent<SVGPathElement>;
  const rect = svg.getBoundingClientRect();
  const svgX = ((mouseEvent.clientX - rect.left) / rect.width) * MAP_WIDTH;
  const svgY = ((mouseEvent.clientY - rect.top) / rect.height) * MAP_HEIGHT;
  return unprojectSvgPoint(svgX, svgY);
}

function useDynamicMapPins(baseCities: readonly IndiaMapCityReading[]) {
  const [pinnedCities, setPinnedCities] = useState<IndiaMapCityReading[]>([]);
  const [pinning, setPinning] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [hoveredCity, setHoveredCity] = useState<string | null>(null);

  const mergedCities = useMemo(() => {
    const byName = new Map<string, IndiaMapCityReading>();
    for (const item of baseCities) {
      byName.set(item.city.toLowerCase(), item);
    }
    for (const custom of pinnedCities) {
      byName.set(custom.city.toLowerCase(), custom);
    }
    return Array.from(byName.values());
  }, [baseCities, pinnedCities]);

  async function pinCityByName(query: string): Promise<void> {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    setPinning(true);
    setPinError(null);
    try {
      const data = await apiRequest<AQIPreviewResponse>(
        `/aqi/preview?city=${encodeURIComponent(trimmed)}`,
      );
      const reading: IndiaMapCityReading = {
        city: data.city,
        state: "Live Pin",
        latitude: data.latitude,
        longitude: data.longitude,
        naqi: data.naqi,
        band: data.band,
        dominant_pollutant: data.dominant_pollutant,
        pm25: data.pm25,
        pm10: data.pm10,
      };
      setPinnedCities((prev) => [
        ...prev.filter((c) => c.city.toLowerCase() !== reading.city.toLowerCase()),
        reading,
      ]);
      setHoveredCity(reading.city);
    } catch (err) {
      setPinError(err instanceof ApiClientError ? err.message : "Could not locate city.");
    } finally {
      setPinning(false);
    }
  }

  async function sampleCoordinate(lat: number, lon: number): Promise<void> {
    setPinning(true);
    setPinError(null);
    try {
      const pointReading = await apiRequest<IndiaMapCityReading>(
        `/aqi/point?lat=${lat}&lon=${lon}`,
      );
      setPinnedCities((prev) => [
        ...prev.filter((c) => c.city !== pointReading.city),
        pointReading,
      ]);
      setHoveredCity(pointReading.city);
    } catch (err) {
      setPinError(
        err instanceof ApiClientError ? err.message : "Could not sample coordinate.",
      );
    } finally {
      setPinning(false);
    }
  }

  return {
    mergedCities,
    hoveredCity,
    setHoveredCity,
    pinning,
    pinError,
    pinCityByName,
    sampleCoordinate,
  };
}

function CityInspectorCard({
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

function ColorGradingLegend(): React.JSX.Element {
  return (
    <div className={PANEL_CARD_CLASS}>
      <div className="text-xs font-medium text-ink">CPCB NAQI Color Grading</div>
      <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {NAQI_LEGEND.map((entry) => {
          const style = getBandStyle(entry.band);
          return (
            <div key={entry.band} className="flex items-center gap-1.5 text-[11px] text-muted">
              <span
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

function CityDivisionGrid({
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
      <div className="grid max-h-44 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
        {visible.map((item) => {
          const style = getBandStyle(item.band);
          const selected = item.city.toLowerCase() === activeCity.toLowerCase();
          return (
            <button
              key={item.city}
              type="button"
              onMouseEnter={() => onHoverCity(item.city)}
              onFocus={() => onHoverCity(item.city)}
              onClick={() => {
                if (item.state !== CUSTOM_PIN_STATE) {
                  onSelectCity(item.city);
                }
              }}
              className={`flex items-center justify-between rounded border px-2.5 py-1.5 text-left text-xs transition-colors ${
                selected
                  ? "border-ink bg-surface font-semibold text-ink"
                  : "border-hairline bg-surface/70 text-ink hover:border-zinc-400"
              }`}
            >
              <span className="flex items-center gap-1.5 truncate">
                <span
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

function IndiaMapSvg({
  projectedSites,
  cellPaths,
  inspectedCity,
  activeCity,
  sampleMode,
  onHoverCity,
  onDivisionClick,
}: {
  readonly projectedSites: readonly {
    readonly reading: IndiaMapCityReading;
    readonly id: string;
    readonly point: Point2D;
  }[];
  readonly cellPaths: Record<string, string>;
  readonly inspectedCity: string;
  readonly activeCity: string;
  readonly sampleMode: boolean;
  readonly onHoverCity: (city: string) => void;
  readonly onDivisionClick: (reading: IndiaMapCityReading, e: React.SyntheticEvent<SVGPathElement>) => void;
}): React.JSX.Element {
  const [focusedCity, setFocusedCity] = useState<string | null>(null);

  return (
    <div className="rounded border border-hairline bg-[#EBE7DC] p-3">
      <p className="sr-only">
        Use Tab to move across Indian city divisions and press Enter or Space to select.
      </p>
      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        role="group"
        aria-label="Interactive air quality map of India divided by city regions"
        className="mx-auto h-auto max-h-[450px] w-full"
      >
        <defs>
          <clipPath id="india-airshed-clip">
            <path d={INDIA_OUTLINE_PATH} />
          </clipPath>
        </defs>

        <g clipPath="url(#india-airshed-clip)">
          {projectedSites.map(({ reading, point }) => {
            const style = getBandStyle(reading.band);
            const isFocused = focusedCity === reading.city;
            const isInspected = inspectedCity === reading.city || isFocused;
            const isCurrent = reading.city.toLowerCase() === activeCity.toLowerCase();
            const showLabel =
              ANCHOR_LABELS.has(reading.city) ||
              reading.state === "Live Pin" ||
              reading.state === CUSTOM_PIN_STATE ||
              isInspected ||
              isCurrent;

            return (
              <g key={reading.city}>
                <path
                  d={cellPaths[reading.city] ?? ""}
                  tabIndex={0}
                  role="button"
                  aria-label={`${reading.city}, ${reading.state}: NAQI ${reading.naqi}, ${reading.band}`}
                  aria-pressed={isCurrent}
                  fill={style.hex}
                  fillOpacity={isInspected || isCurrent ? 0.86 : 0.48}
                  stroke={isInspected ? "#161616" : "#FFFFFF"}
                  strokeWidth={isInspected ? 1.8 : 0.9}
                  className={`${
                    sampleMode ? "cursor-crosshair" : "cursor-pointer"
                  } transition-opacity duration-150 focus-visible:stroke-[#0b3527]`}
                  onMouseEnter={() => onHoverCity(reading.city)}
                  onFocus={() => {
                    setFocusedCity(reading.city);
                    onHoverCity(reading.city);
                  }}
                  onBlur={() => setFocusedCity(null)}
                  onClick={(e) => onDivisionClick(reading, e)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onDivisionClick(reading, e);
                    }
                  }}
                />
                {isFocused && (
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r={7.5}
                    fill="none"
                    stroke="#0b3527"
                    strokeWidth="2"
                    className="pointer-events-none"
                  />
                )}
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={isInspected || isCurrent ? 4.2 : 2.6}
                  fill="#161616"
                  stroke="#FFFFFF"
                  strokeWidth="1"
                  className="pointer-events-none"
                />
                {showLabel && (
                  <text
                    x={point.x + 5}
                    y={point.y + 3}
                    fontSize="8.8"
                    fontWeight={isInspected || isCurrent ? "700" : "600"}
                    fill="#161616"
                    stroke="#FFFFFF"
                    strokeWidth="2.2"
                    paintOrder="stroke"
                    className="pointer-events-none select-none font-sans"
                  >
                    {reading.city} ({reading.naqi})
                  </text>
                )}
              </g>
            );
          })}
        </g>

        <path
          d={INDIA_OUTLINE_PATH}
          fill="none"
          stroke="#161616"
          strokeWidth="1.3"
          className="pointer-events-none"
        />
      </svg>
    </div>
  );
}

function IndiaMapToolbarAndPinForm({
  cityCount,
  sampleMode,
  onToggleSampleMode,
  refreshing,
  onRefreshMap,
  pinInput,
  onPinInputChange,
  pinning,
  pinError,
  onPinSubmit,
}: {
  readonly cityCount: number;
  readonly sampleMode: boolean;
  readonly onToggleSampleMode: () => void;
  readonly refreshing: boolean;
  readonly onRefreshMap: () => void;
  readonly pinInput: string;
  readonly onPinInputChange: (val: string) => void;
  readonly pinning: boolean;
  readonly pinError: string | null;
  readonly onPinSubmit: () => void;
}): React.JSX.Element {
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline pb-4">
        <div>
          <h2 id="india-map-heading" className="font-serif text-2xl font-semibold text-ink">
            India Air Quality Map ({cityCount} Live Divisions)
          </h2>
          <p className="mt-1 text-sm text-muted">
            Hover any division for live NAQI, search &amp; pin any Indian city, or sample exact coordinates.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={sampleMode}
            onClick={onToggleSampleMode}
            className={`rounded border px-3 py-1.5 text-xs font-medium transition-colors ${
              sampleMode
                ? "border-ink bg-ink text-white"
                : "border-[#c8c2b4] bg-surface text-ink hover:bg-well"
            }`}
          >
            {sampleMode ? "Mode: Sample Exact Spot" : "Mode: Switch City"}
          </button>
          <button
            type="button"
            disabled={refreshing}
            onClick={onRefreshMap}
            className="btn-secondary !px-3 !py-1.5 !text-xs"
          >
            {refreshing ? "Syncing..." : "Refresh map"}
          </button>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onPinSubmit();
        }}
        className="mt-4 flex flex-wrap items-center gap-2"
      >
        <label htmlFor="pin-indian-city" className="sr-only">
          Pin any Indian city onto the air quality map
        </label>
        <input
          id="pin-indian-city"
          type="text"
          value={pinInput}
          onChange={(e) => onPinInputChange(e.target.value)}
          placeholder="Pin any Indian city or town onto map (e.g. Coimbatore, Udaipur, Darbhanga)"
          className="min-w-[240px] flex-1 rounded border border-hairline bg-white px-3 py-1.5 text-xs text-ink"
        />
        <button type="submit" disabled={pinning} className="btn-primary !px-3.5 !py-1.5 !text-xs">
          {pinning ? "Pinning..." : "+ Pin City Live"}
        </button>
      </form>

      {pinError && (
        <div role="alert" className="mt-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900">
          {pinError}
        </div>
      )}
    </>
  );
}

export function IndiaAqiMapPanel({
  indiaMap,
  activeCity,
  onSelectCity,
  onRefreshMap,
  refreshing = false,
}: IndiaAqiMapPanelProps): React.JSX.Element {
  const [pinInput, setPinInput] = useState("");
  const [sampleMode, setSampleMode] = useState(false);
  const {
    mergedCities,
    hoveredCity,
    setHoveredCity,
    pinning,
    pinError,
    pinCityByName,
    sampleCoordinate,
  } = useDynamicMapPins(indiaMap.cities);

  const projectedSites = useMemo(
    () =>
      mergedCities.map((reading) => ({
        reading,
        id: reading.city,
        point: projectLatLon(reading.latitude, reading.longitude),
      })),
    [mergedCities],
  );

  const cellPaths = useMemo(
    () => buildVoronoiCellPaths(projectedSites),
    [projectedSites],
  );

  const targetName = hoveredCity ?? activeCity;
  const inspected =
    mergedCities.find((item) => item.city.toLowerCase() === targetName.toLowerCase()) ??
    mergedCities[0];

  function handleDivisionClick(
    reading: IndiaMapCityReading,
    e: React.SyntheticEvent<SVGPathElement>,
  ): void {
    if (!sampleMode) {
      if (reading.state !== CUSTOM_PIN_STATE) {
        onSelectCity(reading.city);
      }
      return;
    }
    const coords = resolveSvgCoords(e.currentTarget.ownerSVGElement, e);
    if (coords) {
      sampleCoordinate(coords.latitude, coords.longitude).catch(() => undefined);
    }
  }

  return (
    <section
      aria-labelledby="india-map-heading"
      className="rounded border border-hairline bg-surface p-5 sm:p-6"
    >
      <IndiaMapToolbarAndPinForm
        cityCount={mergedCities.length}
        sampleMode={sampleMode}
        onToggleSampleMode={() => setSampleMode((prev) => !prev)}
        refreshing={refreshing}
        onRefreshMap={onRefreshMap}
        pinInput={pinInput}
        onPinInputChange={setPinInput}
        pinning={pinning}
        pinError={pinError}
        onPinSubmit={() => {
          pinCityByName(pinInput).catch(() => undefined);
        }}
      />

      <div className="mt-4 grid gap-6 lg:grid-cols-[1.05fr_1fr] lg:items-start">
        <IndiaMapSvg
          projectedSites={projectedSites}
          cellPaths={cellPaths}
          inspectedCity={inspected?.city ?? ""}
          activeCity={activeCity}
          sampleMode={sampleMode}
          onHoverCity={setHoveredCity}
          onDivisionClick={handleDivisionClick}
        />

        <div className="space-y-4">
          {inspected && (
            <CityInspectorCard
              inspected={inspected}
              isCurrentCity={inspected.city.toLowerCase() === activeCity.toLowerCase()}
              onSelectCity={onSelectCity}
            />
          )}
          <ColorGradingLegend />
          <CityDivisionGrid
            cities={mergedCities}
            activeCity={activeCity}
            onHoverCity={setHoveredCity}
            onSelectCity={onSelectCity}
          />
        </div>
      </div>
    </section>
  );
}
