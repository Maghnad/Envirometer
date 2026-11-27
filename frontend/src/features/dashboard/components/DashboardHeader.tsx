"use client";

import React, { useState } from "react";
import Link from "next/link";
import type { CityOption } from "@/shared/contracts";

interface DashboardHeaderProps {
  readonly householdName: string;
  readonly city: string;
  readonly cities: readonly CityOption[];
  readonly familySize: number;
  readonly commuteMode: string;
  readonly cookingFuel: string;
  readonly fetchedAt: string | undefined;
  readonly refreshing: boolean;
  readonly pendingCity: string | null;
  readonly onSwitchCity: (city: string) => void;
  readonly onReload: () => void;
}

export function DashboardHeader({
  householdName,
  city,
  cities,
  familySize,
  commuteMode,
  cookingFuel,
  fetchedAt,
  refreshing,
  pendingCity,
  onSwitchCity,
  onReload,
}: DashboardHeaderProps): React.JSX.Element {
  const [customCity, setCustomCity] = useState("");
  const cityNames = cities.map((item) => item.name);
  const options = cityNames.includes(city) ? cityNames : [city, ...cityNames];
  const syncLabel = pendingCity ? `Loading ${pendingCity}...` : "Syncing...";
  const refreshLabel = refreshing ? syncLabel : "Refresh live data";

  return (
    <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-hairline pb-4">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-ink">{householdName}</h1>
        <p className="mt-1 text-sm text-muted">
          {city} • {familySize} members • Commute: {commuteMode} • Stove: {cookingFuel}
          {fetchedAt ? ` • Live: ${new Date(fetchedAt).toLocaleTimeString()}` : ""}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="quick-city-select" className="sr-only">
          Switch preset city location
        </label>
        <select
          id="quick-city-select"
          value={city}
          disabled={refreshing}
          onChange={(e) => onSwitchCity(e.target.value)}
          className="min-h-[40px] rounded-md border border-[#c8c2b4] bg-surface px-3 py-1.5 text-sm font-medium text-ink disabled:opacity-60"
        >
          {options.map((cityName) => (
            <option key={cityName} value={cityName}>
              {cityName}
            </option>
          ))}
        </select>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (customCity.trim().length >= 2) {
              onSwitchCity(customCity.trim());
              setCustomCity("");
            }
          }}
          className="flex items-center gap-1"
        >
          <label htmlFor="custom-city-input" className="sr-only">
            Enter any city name
          </label>
          <input
            id="custom-city-input"
            type="text"
            disabled={refreshing}
            value={customCity}
            onChange={(e) => setCustomCity(e.target.value)}
            placeholder="Any city (e.g. Pune)"
            className="min-h-[40px] w-36 rounded-md border border-[#c8c2b4] bg-white px-2.5 py-1.5 text-sm text-ink disabled:opacity-60"
          />
          <button type="submit" disabled={refreshing} className="btn-secondary !px-2.5 !py-1.5">
            Go
          </button>
        </form>
        <Link href="/onboarding" className="btn-secondary !px-3.5 !py-1.5">
          Change home details
        </Link>
        <button
          type="button"
          disabled={refreshing}
          onClick={onReload}
          className="btn-primary !px-3.5 !py-1.5"
        >
          {refreshLabel}
        </button>
      </div>
    </div>
  );
}
