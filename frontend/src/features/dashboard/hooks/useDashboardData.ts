"use client";

import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { apiRequest } from "@/shared/api";
import type {
  AQIForecastResponse,
  CityOption,
  CommuteMode,
  CookingFuel,
  DailyAirPlanResponse,
  HouseholdProfile,
  IncenseUsage,
  IndiaMapResponse,
  IndoorSimulationResponse,
  PurifierLevel,
  SwapComparisonResponse,
  WhatIfResponse,
  WindowState,
} from "@/shared/contracts";

export interface IndoorControlsState {
  window_state: WindowState;
  purifier_level: PurifierLevel;
  cooking_fuel: CookingFuel;
  incense_usage: IncenseUsage;
  exhaust_fan_on: boolean;
}

export interface SwapControlsState {
  target_commute: CommuteMode;
  target_cooking: CookingFuel;
}

interface DashboardState {
  cities: CityOption[];
  indiaMap: IndiaMapResponse | null;
  profile: HouseholdProfile | null;
  forecast: AQIForecastResponse | null;
  routine: DailyAirPlanResponse | null;
  indoor: IndoorSimulationResponse | null;
  swaps: SwapComparisonResponse | null;
  whatIf: WhatIfResponse | null;
  loading: boolean;
  refreshing: boolean;
  mapRefreshing: boolean;
  pendingCity: string | null;
  error: string | null;
}

const LIVE_POLL_INTERVAL_MS = 300_000;

const INITIAL_DASHBOARD_STATE: DashboardState = {
  cities: [],
  indiaMap: null,
  profile: null,
  forecast: null,
  routine: null,
  indoor: null,
  swaps: null,
  whatIf: null,
  loading: true,
  refreshing: false,
  mapRefreshing: false,
  pendingCity: null,
  error: null,
};

const INITIAL_INDOOR_CONTROLS: IndoorControlsState = {
  window_state: "closed",
  purifier_level: "low",
  cooking_fuel: "lpg",
  incense_usage: "none",
  exhaust_fan_on: true,
};

const INITIAL_SWAP_CONTROLS: SwapControlsState = {
  target_commute: "metro",
  target_cooking: "induction",
};

async function persistCityChange(
  profile: HouseholdProfile,
  city: string,
): Promise<HouseholdProfile> {
  return apiRequest<HouseholdProfile>("/profiles/me", {
    method: "PUT",
    body: JSON.stringify({
      household_name: profile.household_name,
      city,
      family_size: profile.family_size,
      has_kids: profile.has_kids,
      has_elderly: profile.has_elderly,
      commute_mode: profile.commute_mode,
      commute_distance_km: profile.commute_distance_km,
      cooking_fuel: profile.cooking_fuel,
      budget_tier: profile.budget_tier,
    }),
  });
}

async function fetchTelemetrySnapshot(
  forceRefresh: boolean,
  indoorInput: IndoorControlsState,
  swapInput: SwapControlsState,
  useProfileFuel: boolean,
) {
  const refreshQuery = forceRefresh ? "?refresh=true" : "";
  const [cities, profile] = await Promise.all([
    apiRequest<CityOption[]>("/profiles/cities").catch(() => []),
    apiRequest<HouseholdProfile>("/profiles/me"),
  ]);
  const effectiveCooking = useProfileFuel
    ? profile.cooking_fuel
    : indoorInput.cooking_fuel;

  const [forecast, routine, indoor, swaps, whatIf] = await Promise.all([
    apiRequest<AQIForecastResponse>(`/aqi/forecast${refreshQuery}`),
    apiRequest<DailyAirPlanResponse>("/routines/daily-plan"),
    apiRequest<IndoorSimulationResponse>("/indoor/simulate", {
      method: "POST",
      body: JSON.stringify({ ...indoorInput, cooking_fuel: effectiveCooking }),
    }),
    apiRequest<SwapComparisonResponse>("/swaps/compare", {
      method: "POST",
      body: JSON.stringify({
        current_commute: profile.commute_mode,
        target_commute: swapInput.target_commute,
        daily_distance_km: profile.commute_distance_km,
        current_cooking: profile.cooking_fuel,
        target_cooking: swapInput.target_cooking,
      }),
    }),
    apiRequest<WhatIfResponse>("/simulator/what-if", {
      method: "POST",
      body: JSON.stringify({
        window_state: indoorInput.window_state,
        purifier_level: "high",
        target_commute: swapInput.target_commute,
        target_cooking: swapInput.target_cooking,
      }),
    }),
  ]);
  return { cities, profile, forecast, routine, indoor, swaps, whatIf };
}

function useDashboardMutations({
  profile,
  setState,
  setIndoorControls,
  setSwapControls,
  loadAll,
}: {
  profile: HouseholdProfile | null;
  setState: Dispatch<SetStateAction<DashboardState>>;
  setIndoorControls: Dispatch<SetStateAction<IndoorControlsState>>;
  setSwapControls: Dispatch<SetStateAction<SwapControlsState>>;
  loadAll: (forceRefresh?: boolean) => Promise<void>;
}) {
  const runIndoorSimulation = useCallback(
    async (next: IndoorControlsState): Promise<void> => {
      setIndoorControls(next);
      try {
        const indoor = await apiRequest<IndoorSimulationResponse>("/indoor/simulate", {
          method: "POST",
          body: JSON.stringify(next),
        });
        setState((prev) => ({ ...prev, indoor, error: null }));
      } catch (err) {
        setState((prev) => ({
          ...prev,
          error: err instanceof Error ? err.message : "Could not update room simulation.",
        }));
      }
    },
    [setIndoorControls, setState],
  );

  const runSwapComparison = useCallback(
    async (next: SwapControlsState): Promise<void> => {
      setSwapControls(next);
      try {
        const swaps = await apiRequest<SwapComparisonResponse>("/swaps/compare", {
          method: "POST",
          body: JSON.stringify({
            current_commute: profile?.commute_mode ?? "car_petrol",
            target_commute: next.target_commute,
            daily_distance_km: profile?.commute_distance_km ?? 14,
            current_cooking: profile?.cooking_fuel ?? "lpg",
            target_cooking: next.target_cooking,
          }),
        });
        setState((prev) => ({ ...prev, swaps, error: null }));
      } catch (err) {
        setState((prev) => ({
          ...prev,
          error: err instanceof Error ? err.message : "Could not compare swap options.",
        }));
      }
    },
    [profile, setState, setSwapControls],
  );

  const runWhatIf = useCallback(
    async (payload: {
      window_state: WindowState;
      purifier_level: PurifierLevel;
      target_commute: CommuteMode;
      target_cooking: CookingFuel;
    }): Promise<void> => {
      try {
        const whatIf = await apiRequest<WhatIfResponse>("/simulator/what-if", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setState((prev) => ({ ...prev, whatIf, error: null }));
      } catch (err) {
        setState((prev) => ({
          ...prev,
          error: err instanceof Error ? err.message : "Could not run What-If simulation.",
        }));
      }
    },
    [setState],
  );

  const switchCity = useCallback(
    async (city: string): Promise<void> => {
      const trimmed = city.trim();
      if (!profile || trimmed.length < 2) return;
      setState((prev) => ({
        ...prev,
        refreshing: true,
        pendingCity: trimmed,
        error: null,
      }));
      try {
        const updatedProfile = await persistCityChange(profile, trimmed);
        setState((prev) => ({ ...prev, profile: updatedProfile }));
        await loadAll(true);
      } catch (err) {
        setState((prev) => ({
          ...prev,
          refreshing: false,
          pendingCity: null,
          error: err instanceof Error ? err.message : "Could not switch city.",
        }));
      }
    },
    [profile, loadAll, setState],
  );

  return { runIndoorSimulation, runSwapComparison, runWhatIf, switchCity };
}

export function useDashboardData(authReady = true) {
  const [state, setState] = useState<DashboardState>(INITIAL_DASHBOARD_STATE);
  const [indoorControls, setIndoorControls] = useState<IndoorControlsState>(
    INITIAL_INDOOR_CONTROLS,
  );
  const [swapControls, setSwapControls] = useState<SwapControlsState>(
    INITIAL_SWAP_CONTROLS,
  );

  const controlsRef = useRef({ indoor: indoorControls, swaps: swapControls });
  controlsRef.current = { indoor: indoorControls, swaps: swapControls };
  const loadSeqRef = useRef(0);

  const loadAll = useCallback(async (forceRefresh = false): Promise<void> => {
    const seq = loadSeqRef.current + 1;
    loadSeqRef.current = seq;
    let isInitialLoad = false;
    setState((prev) => {
      isInitialLoad = prev.profile === null;
      return {
        ...prev,
        loading: isInitialLoad,
        refreshing: !isInitialLoad,
        error: null,
      };
    });
    try {
      const { indoor, swaps } = controlsRef.current;
      const snapshot = await fetchTelemetrySnapshot(
        forceRefresh,
        indoor,
        swaps,
        isInitialLoad,
      );
      if (seq !== loadSeqRef.current) return;
      if (isInitialLoad && snapshot.profile) {
        const fuel = snapshot.profile.cooking_fuel;
        setIndoorControls((prev) => ({ ...prev, cooking_fuel: fuel }));
      }
      setState((prev) => ({
        ...prev,
        ...snapshot,
        loading: false,
        refreshing: false,
        pendingCity: null,
        error: null,
      }));
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setState((prev) => ({
        ...prev,
        loading: false,
        refreshing: false,
        pendingCity: null,
        error: err instanceof Error ? err.message : "Failed to load live telemetry.",
      }));
    }
  }, []);

  const refreshIndiaMap = useCallback(async (forceRefresh = false): Promise<void> => {
    setState((prev) => ({ ...prev, mapRefreshing: true }));
    try {
      const query = forceRefresh ? "?refresh=true" : "";
      const indiaMap = await apiRequest<IndiaMapResponse>(`/aqi/india-map${query}`);
      setState((prev) => ({ ...prev, indiaMap, mapRefreshing: false }));
    } catch (err) {
      setState((prev) => ({
        ...prev,
        mapRefreshing: false,
        error:
          prev.error ??
          (err instanceof Error ? err.message : "Could not refresh India AQI map."),
      }));
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    loadAll(false).catch(() => undefined);
    refreshIndiaMap(false).catch(() => undefined);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadAll(true).catch(() => undefined);
        refreshIndiaMap(true).catch(() => undefined);
      }
    }, LIVE_POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [authReady, loadAll, refreshIndiaMap]);

  const mutations = useDashboardMutations({
    profile: state.profile,
    setState,
    setIndoorControls,
    setSwapControls,
    loadAll,
  });

  return {
    ...state,
    indoorControls,
    swapControls,
    reload: loadAll,
    refreshIndiaMap,
    ...mutations,
  };
}
