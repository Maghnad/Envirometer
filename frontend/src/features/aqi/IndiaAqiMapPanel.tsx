"use client";

import React, { useMemo, useState } from "react";
import type { IndiaMapCityReading, IndiaMapResponse } from "@/shared/contracts";
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  buildVoronoiCellPaths,
  projectLatLon,
  unprojectSvgPoint,
} from "./indiaMapGeometry";
import { CityDivisionGrid, ColorGradingLegend } from "./map/CityDivisionGrid";
import { CityInspectorCard } from "./map/CityInspectorCard";
import { IndiaMapSvg } from "./map/IndiaMapSvg";
import { CUSTOM_PIN_STATE, useDynamicMapPins } from "./map/useDynamicMapPins";

interface IndiaAqiMapPanelProps {
  readonly indiaMap: IndiaMapResponse;
  readonly activeCity: string;
  readonly onSelectCity: (city: string) => void;
  readonly onRefreshMap: () => void;
  readonly refreshing?: boolean;
}

function resolveSvgCoords(
  svg: SVGSVGElement | null,
  event: React.SyntheticEvent<SVGPathElement>,
): { latitude: number; longitude: number } | null {
  const native = event.nativeEvent;
  if (
    !svg ||
    !("clientX" in native) ||
    typeof native.clientX !== "number" ||
    !("clientY" in native) ||
    typeof native.clientY !== "number"
  ) {
    return null;
  }
  const rect = svg.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const svgX = ((native.clientX - rect.left) / rect.width) * MAP_WIDTH;
  const svgY = ((native.clientY - rect.top) / rect.height) * MAP_HEIGHT;
  return unprojectSvgPoint(svgX, svgY);
}

function IndiaMapHeader({
  cityCount,
  sampleMode,
  refreshing,
  onToggleSampleMode,
  onRefreshMap,
}: {
  readonly cityCount: number;
  readonly sampleMode: boolean;
  readonly refreshing: boolean;
  readonly onToggleSampleMode: () => void;
  readonly onRefreshMap: () => void;
}): React.JSX.Element {
  return (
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
          className={`min-h-[36px] rounded border px-3 py-1.5 text-xs font-medium transition-colors ${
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
          className="btn-secondary !min-h-[36px] !px-3 !py-1.5 !text-xs"
        >
          {refreshing ? "Syncing..." : "Refresh map"}
        </button>
      </div>
    </div>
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
    pinAnnouncement,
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
      <IndiaMapHeader
        cityCount={mergedCities.length}
        sampleMode={sampleMode}
        refreshing={refreshing}
        onToggleSampleMode={() => setSampleMode((prev) => !prev)}
        onRefreshMap={onRefreshMap}
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          pinCityByName(pinInput).catch(() => undefined);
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
          onChange={(e) => setPinInput(e.target.value)}
          placeholder="Pin any Indian city or town onto map (e.g. Coimbatore, Udaipur, Darbhanga)"
          className="min-h-[36px] min-w-[240px] flex-1 rounded border border-hairline bg-white px-3 py-1.5 text-xs text-ink"
        />
        <button type="submit" disabled={pinning} className="btn-primary !min-h-[36px] !px-3.5 !py-1.5 !text-xs">
          {pinning ? "Pinning..." : "+ Pin City Live"}
        </button>
      </form>

      {pinError && (
        <div role="alert" className="mt-2 rounded border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900">
          {pinError}
        </div>
      )}

      {pinAnnouncement && (
        <div role="status" aria-live="polite" className="sr-only">
          {pinAnnouncement}
        </div>
      )}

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
