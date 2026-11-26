"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AdvisorChatPanel } from "@/features/advisor/AdvisorChatPanel";
import { AqiForecastPanel } from "@/features/aqi/AqiForecastPanel";
import { IndiaAqiMapPanel } from "@/features/aqi/IndiaAqiMapPanel";
import { useAuth } from "@/features/auth/AuthContext";
import { useDashboardData } from "@/features/dashboard/hooks/useDashboardData";
import { IndoorLabPanel } from "@/features/indoor-lab/IndoorLabPanel";
import { DailyPlanPanel } from "@/features/routines/DailyPlanPanel";
import { WhatIfSimulatorPanel } from "@/features/simulator/WhatIfSimulatorPanel";
import { SwapAdvisorPanel } from "@/features/swaps/SwapAdvisorPanel";
import { TopNav } from "@/shared/components/TopNav";
import type { CityOption, NAQIBand, PurifierLevel, WindowState } from "@/shared/contracts";
import { getBandStyle } from "@/shared/naqiStyles";

type WorkspaceTab = "today" | "room" | "swaps" | "advisor" | "all";

const SUMMARY_CARD_CLASS = "rounded border border-hairline bg-surface p-4";

const WORKSPACE_TABS: readonly {
  readonly id: WorkspaceTab;
  readonly label: string;
  readonly guide: string;
}[] = [
  {
    id: "today",
    label: "1. Today's Air & Schedule",
    guide: "Check this every morning: see live outdoor air quality and the exact hours to open windows, commute, or exercise.",
  },
  {
    id: "room",
    label: "2. Clean Your Room",
    guide: "Use this when outdoor air is poor: test closing windows, purifier speed, cooking exhaust, and low-cost home hacks.",
  },
  {
    id: "swaps",
    label: "3. Commute & Stove Swaps",
    guide: "Use this for longer-term changes: compare metro vs car and induction vs LPG savings in smoke, carbon, and rupees.",
  },
  {
    id: "advisor",
    label: "4. Ask Air Advisor",
    guide: "Ask everyday questions like whether it is safe for kids outside right now, backed by your live numbers.",
  },
  {
    id: "all",
    label: "Show Everything",
    guide: "Full view showing all tools together on one page.",
  },
];

function RightNowActionStrip({
  outdoorNaqi,
  outdoorBand,
  cleanestWindow,
  indoorNaqi,
  windowState,
  purifierLevel,
  onJumpTab,
}: {
  readonly outdoorNaqi: number | undefined;
  readonly outdoorBand: NAQIBand | undefined;
  readonly cleanestWindow: string | undefined;
  readonly indoorNaqi: number | undefined;
  readonly windowState: WindowState;
  readonly purifierLevel: PurifierLevel;
  readonly onJumpTab: (tab: WorkspaceTab) => void;
}): React.JSX.Element {
  const bandStyle = outdoorBand ? getBandStyle(outdoorBand) : null;
  const outdoorAction =
    outdoorNaqi !== undefined && outdoorNaqi > 200
      ? "Limit outdoor exertion; keep kids inside."
      : "Brief outdoor walks are acceptable.";

  return (
    <div className="grid gap-3 md:grid-cols-3">
      <div className={SUMMARY_CARD_CLASS}>
        <div className="text-xs font-medium text-muted">Right Now Outside</div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="font-mono text-2xl font-semibold tabular-nums text-ink">
            {outdoorNaqi ?? "—"}
          </span>
          {outdoorBand && bandStyle && (
            <span className={`rounded border px-2 py-0.5 text-xs font-medium ${bandStyle.badge}`}>
              {outdoorBand}
            </span>
          )}
        </div>
        <p className="mt-1.5 text-xs text-muted">{outdoorAction}</p>
      </div>

      <div className={SUMMARY_CARD_CLASS}>
        <div className="text-xs font-medium text-muted">Best Time to Open Windows Today</div>
        <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-ink">
          {cleanestWindow ?? "—"}
        </div>
        <p className="mt-1.5 text-xs text-muted">
          Open opposite windows for 20–25 mins here, then close before evening smog rises.
        </p>
      </div>

      <div className={SUMMARY_CARD_CLASS}>
        <div className="text-xs font-medium text-muted">Projected Indoor Air</div>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <span className="font-mono text-2xl font-semibold tabular-nums text-pine">
            NAQI {indoorNaqi ?? "—"}
          </span>
          <button
            type="button"
            onClick={() => onJumpTab("room")}
            className="text-xs font-medium text-pine underline underline-offset-4 hover:text-ink"
          >
            Test room fixes →
          </button>
        </div>
        <p className="mt-1.5 text-xs text-muted">
          Estimate for {windowState} windows &amp; {purifierLevel} filtration.
        </p>
      </div>
    </div>
  );
}

function DashboardHeader({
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
}: {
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
}): React.JSX.Element {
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
          className="rounded-md border border-[#c8c2b4] bg-surface px-3 py-1.5 text-sm font-medium text-ink disabled:opacity-60"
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
            className="w-36 rounded-md border border-[#c8c2b4] bg-white px-2.5 py-1.5 text-sm text-ink disabled:opacity-60"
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

function WorkspaceTabsBar({
  activeTab,
  onSelectTab,
}: {
  readonly activeTab: WorkspaceTab;
  readonly onSelectTab: (tab: WorkspaceTab) => void;
}): React.JSX.Element {
  const currentTabMeta =
    WORKSPACE_TABS.find((t) => t.id === activeTab) ?? WORKSPACE_TABS[0];

  return (
    <div className="space-y-2 border-b border-hairline pb-3">
      <nav aria-label="Choose what you want to do" className="flex flex-wrap gap-1.5">
        {WORKSPACE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={activeTab === tab.id}
            onClick={() => onSelectTab(tab.id)}
            className={`btn-tab ${
              activeTab === tab.id
                ? "border-ink bg-ink text-white shadow-sm"
                : "border-hairline bg-surface text-ink hover:border-zinc-400 hover:bg-well/60"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>
      {currentTabMeta && <p className="text-xs text-muted">{currentTabMeta.guide}</p>}
    </div>
  );
}

export default function DashboardPage(): React.JSX.Element {
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("today");
  const authReady = !authLoading && Boolean(user);
  const data = useDashboardData(authReady);

  useEffect(() => {
    if (!authLoading && !user) router.push("/login");
  }, [authLoading, user, router]);

  if (authLoading || !user || (data.loading && !data.profile)) {
    return (
      <div className="min-h-screen bg-canvas">
        <TopNav activeRoute="dashboard" />
        <main id="main-content" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <p className="text-sm text-muted">Fetching live Open-Meteo air telemetry...</p>
        </main>
      </div>
    );
  }

  const show = (tab: WorkspaceTab): boolean => activeTab === "all" || activeTab === tab;
  const cleanestWindow = data.routine
    ? `${data.routine.cleanest_window.start_hour} – ${data.routine.cleanest_window.end_hour}`
    : undefined;

  return (
    <div className="min-h-screen bg-canvas">
      <TopNav activeRoute="dashboard" />

      <main id="main-content" className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <DashboardHeader
          householdName={data.profile?.household_name ?? "Your Home Air Plan"}
          city={data.profile?.city ?? "Delhi NCR"}
          cities={data.cities}
          familySize={data.profile?.family_size ?? 4}
          commuteMode={data.profile?.commute_mode ?? "car_petrol"}
          cookingFuel={data.profile?.cooking_fuel ?? "lpg"}
          fetchedAt={data.forecast?.fetched_at}
          refreshing={data.refreshing}
          pendingCity={data.pendingCity}
          onSwitchCity={(c) => {
            data.switchCity(c).catch(() => undefined);
          }}
          onReload={() => {
            data.reload(true).catch(() => undefined);
          }}
        />

        {data.refreshing && (
          <div
            role="status"
            aria-live="polite"
            className="rounded border border-hairline bg-well/70 px-3 py-2 text-xs font-medium text-pine"
          >
            Updating city air telemetry for {data.pendingCity ?? data.profile?.city ?? "selected city"}...
          </div>
        )}

        <div
          aria-busy={data.refreshing}
          className={`space-y-6 transition-opacity duration-150 ${
            data.refreshing ? "opacity-65" : "opacity-100"
          }`}
        >
          <RightNowActionStrip
            outdoorNaqi={data.forecast?.current_naqi}
            outdoorBand={data.forecast?.current_band}
            cleanestWindow={cleanestWindow}
            indoorNaqi={data.indoor?.projected_indoor_naqi}
            windowState={data.indoorControls.window_state}
            purifierLevel={data.indoorControls.purifier_level}
            onJumpTab={setActiveTab}
          />

          <WorkspaceTabsBar activeTab={activeTab} onSelectTab={setActiveTab} />

          {data.error && (
            <div role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-900">
              {data.error}
            </div>
          )}

          {show("today") && data.routine && <DailyPlanPanel routine={data.routine} />}
          {show("today") && data.indiaMap && (
            <IndiaAqiMapPanel
              indiaMap={data.indiaMap}
              activeCity={data.profile?.city ?? "Delhi NCR"}
              refreshing={data.mapRefreshing}
              onSelectCity={(c) => {
                data.switchCity(c).catch(() => undefined);
              }}
              onRefreshMap={() => {
                data.refreshIndiaMap(true).catch(() => undefined);
              }}
            />
          )}
          {show("today") && data.forecast && <AqiForecastPanel forecast={data.forecast} />}
          {show("room") && data.indoor && (
            <IndoorLabPanel
              indoor={data.indoor}
              controls={data.indoorControls}
              onChange={(next) => {
                data.runIndoorSimulation(next).catch(() => undefined);
              }}
            />
          )}
          {show("swaps") && data.swaps && (
            <SwapAdvisorPanel
              swaps={data.swaps}
              controls={data.swapControls}
              onChange={(next) => {
                data.runSwapComparison(next).catch(() => undefined);
              }}
            />
          )}
          {show("swaps") && data.whatIf && (
            <WhatIfSimulatorPanel whatIf={data.whatIf} onSimulate={data.runWhatIf} />
          )}
        </div>
        {show("advisor") && <AdvisorChatPanel />}
      </main>
    </div>
  );
}
