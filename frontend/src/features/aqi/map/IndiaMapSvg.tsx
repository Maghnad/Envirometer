"use client";

import React, { useRef, useState } from "react";
import type { IndiaMapCityReading } from "@/shared/contracts";
import { getBandStyle } from "@/shared/naqiStyles";
import {
  INDIA_OUTLINE_PATH,
  MAP_HEIGHT,
  MAP_WIDTH,
  type Point2D,
} from "../indiaMapGeometry";
import { CUSTOM_PIN_STATE } from "./useDynamicMapPins";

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

interface IndiaMapSvgProps {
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
  readonly onDivisionClick: (
    reading: IndiaMapCityReading,
    e: React.SyntheticEvent<SVGPathElement>,
  ) => void;
}

function VoronoiCityDivision({
  reading,
  point,
  pathD,
  isFocused,
  isInspected,
  isCurrent,
  sampleMode,
  setRef,
  onHoverCity,
  onFocusCity,
  onBlurCity,
  onClick,
  onKeyDown,
}: {
  readonly reading: IndiaMapCityReading;
  readonly point: Point2D;
  readonly pathD: string;
  readonly isFocused: boolean;
  readonly isInspected: boolean;
  readonly isCurrent: boolean;
  readonly sampleMode: boolean;
  readonly setRef: (el: SVGPathElement | null) => void;
  readonly onHoverCity: (city: string) => void;
  readonly onFocusCity: (city: string) => void;
  readonly onBlurCity: () => void;
  readonly onClick: (e: React.SyntheticEvent<SVGPathElement>) => void;
  readonly onKeyDown: (e: React.KeyboardEvent<SVGPathElement>) => void;
}): React.JSX.Element {
  const style = getBandStyle(reading.band);
  const showLabel =
    ANCHOR_LABELS.has(reading.city) ||
    reading.state === "Live Pin" ||
    reading.state === CUSTOM_PIN_STATE ||
    isInspected ||
    isCurrent;

  return (
    <g>
      <path
        ref={setRef}
        d={pathD}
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
        onFocus={() => onFocusCity(reading.city)}
        onBlur={onBlurCity}
        onClick={onClick}
        onKeyDown={onKeyDown}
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
}

export function IndiaMapSvg({
  projectedSites,
  cellPaths,
  inspectedCity,
  activeCity,
  sampleMode,
  onHoverCity,
  onDivisionClick,
}: IndiaMapSvgProps): React.JSX.Element {
  const [focusedCity, setFocusedCity] = useState<string | null>(null);
  const pathRefs = useRef<(SVGPathElement | null)[]>([]);

  function handleCityKeyDown(
    reading: IndiaMapCityReading,
    idx: number,
    e: React.KeyboardEvent<SVGPathElement>,
  ): void {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onDivisionClick(reading, e);
      return;
    }
    const offsets: Record<string, number> = {
      ArrowRight: idx + 1,
      ArrowDown: idx + 1,
      ArrowLeft: idx - 1,
      ArrowUp: idx - 1,
      Home: 0,
      End: projectedSites.length - 1,
    };
    const nextIdx = offsets[e.key];
    if (nextIdx !== undefined && projectedSites.length > 0) {
      e.preventDefault();
      const wrapped = (nextIdx + projectedSites.length) % projectedSites.length;
      pathRefs.current[wrapped]?.focus();
    }
  }

  return (
    <div className="rounded border border-hairline bg-[#EBE7DC] p-3">
      <p id="india-map-instructions" className="sr-only">
        Use Tab or Arrow keys to move across Indian city divisions and press Enter or Space to select.
      </p>
      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        role="group"
        aria-label="Interactive air quality map of India divided by city regions"
        aria-describedby="india-map-instructions"
        className="mx-auto h-auto max-h-[450px] w-full"
      >
        <title>India City-Wise Air Quality Map</title>
        <desc>
          Color-graded Voronoi airshed divisions colored by Indian CPCB NAQI health bands.
        </desc>
        <defs>
          <clipPath id="india-airshed-clip">
            <path d={INDIA_OUTLINE_PATH} />
          </clipPath>
        </defs>

        <g clipPath="url(#india-airshed-clip)">
          {projectedSites.map(({ reading, point }, idx) => {
            const isFocused = focusedCity === reading.city;
            return (
              <VoronoiCityDivision
                key={reading.city}
                reading={reading}
                point={point}
                pathD={cellPaths[reading.city] ?? ""}
                isFocused={isFocused}
                isInspected={inspectedCity === reading.city || isFocused}
                isCurrent={reading.city.toLowerCase() === activeCity.toLowerCase()}
                sampleMode={sampleMode}
                setRef={(el) => {
                  pathRefs.current[idx] = el;
                }}
                onHoverCity={onHoverCity}
                onFocusCity={(city) => {
                  setFocusedCity(city);
                  onHoverCity(city);
                }}
                onBlurCity={() => setFocusedCity(null)}
                onClick={(e) => onDivisionClick(reading, e)}
                onKeyDown={(e) => handleCityKeyDown(reading, idx, e)}
              />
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
