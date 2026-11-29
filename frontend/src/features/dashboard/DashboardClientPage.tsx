"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdvisorChatPanel } from "@/features/advisor/AdvisorChatPanel";
import { AqiForecastPanel } from "@/features/aqi/AqiForecastPanel";
import { IndiaAqiMapPanel } from "@/features/aqi/IndiaAqiMapPanel";
import { useAuth } from "@/features/auth/AuthContext";
import { DashboardHeader } from "@/features/dashboard/components/DashboardHeader";
import { RightNowActionStrip } from "@/features/dashboard/components/RightNowActionStrip";
import {
  type WorkspaceTab,
  WorkspaceTabsBar,
} from "@/features/dashboard/components/WorkspaceTabsBar";
import { useDashboardData } from "@/features/dashboard/hooks/useDashboardData";
import { IndoorLabPanel } from "@/features/indoor-lab/IndoorLabPanel";
import { DailyPlanPanel } from "@/features/routines/DailyPlanPanel";
import { WhatIfSimulatorPanel } from "@/features/simulator/WhatIfSimulatorPanel";
import { SwapAdvisorPanel } from "@/features/swaps/SwapAdvisorPanel";
import { SiteFooter } from "@/shared/components/SiteFooter";
import { TopNav } from "@/shared/components/TopNav";

export function DashboardClientPage(): React.JSX.Element {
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
      <div className="flex min-h-screen flex-col bg-canvas">
        <TopNav activeRoute="dashboard" />
        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 focus:outline-none sm:px-6">
          <h1 className="font-serif text-2xl font-semibold text-ink">
            Your Home Air Plan
          </h1>
          <p className="mt-2 text-sm text-muted">
            Fetching live Open-Meteo air telemetry...
          </p>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const show = (tab: WorkspaceTab): boolean => activeTab === "all" || activeTab === tab;
  const cleanestWindow = data.routine
    ? `${data.routine.cleanest_window.start_hour} – ${data.routine.cleanest_window.end_hour}`
    : undefined;

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <TopNav activeRoute="dashboard" />

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 focus:outline-none sm:px-6">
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
            data.switchCity(c);
          }}
          onReload={() => {
            data.reload(true);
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
          id="workspace-panels"
          role="tabpanel"
          aria-labelledby={`workspace-tab-${activeTab}`}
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
                data.switchCity(c);
              }}
              onRefreshMap={() => {
                data.refreshIndiaMap(true);
              }}
            />
          )}
          {show("today") && data.forecast && <AqiForecastPanel forecast={data.forecast} />}
          {show("room") && data.indoor && (
            <IndoorLabPanel
              indoor={data.indoor}
              controls={data.indoorControls}
              onChange={(next) => {
                data.runIndoorSimulation(next);
              }}
            />
          )}
          {show("swaps") && data.swaps && (
            <SwapAdvisorPanel
              swaps={data.swaps}
              controls={data.swapControls}
              onChange={(next) => {
                data.runSwapComparison(next);
              }}
            />
          )}
          {show("swaps") && data.whatIf && (
            <WhatIfSimulatorPanel whatIf={data.whatIf} onSimulate={data.runWhatIf} />
          )}
          {show("advisor") && <AdvisorChatPanel />}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
