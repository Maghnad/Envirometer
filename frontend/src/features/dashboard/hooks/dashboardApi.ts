import { apiRequest } from "@/shared/api";
import type {
  AQIForecastResponse,
  CityOption,
  CommuteMode,
  CookingFuel,
  DailyAirPlanResponse,
  HouseholdProfile,
  IndiaMapResponse,
  IndoorSimulationResponse,
  PurifierLevel,
  SwapComparisonResponse,
  WhatIfResponse,
  WindowState,
} from "@/shared/contracts";
import type { IndoorControlsState, SwapControlsState } from "./useDashboardData";

export interface DashboardState {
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

export async function persistCityChange(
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

export async function simulateIndoorRequest(
  payload: IndoorControlsState,
): Promise<IndoorSimulationResponse> {
  return apiRequest<IndoorSimulationResponse>("/indoor/simulate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function compareSwapsRequest(
  profile: HouseholdProfile | null,
  next: SwapControlsState,
): Promise<SwapComparisonResponse> {
  return apiRequest<SwapComparisonResponse>("/swaps/compare", {
    method: "POST",
    body: JSON.stringify({
      current_commute: profile?.commute_mode ?? "car_petrol",
      target_commute: next.target_commute,
      daily_distance_km: profile?.commute_distance_km ?? 14,
      current_cooking: profile?.cooking_fuel ?? "lpg",
      target_cooking: next.target_cooking,
    }),
  });
}

export async function simulateWhatIfRequest(payload: {
  window_state: WindowState;
  purifier_level: PurifierLevel;
  target_commute: CommuteMode;
  target_cooking: CookingFuel;
}): Promise<WhatIfResponse> {
  return apiRequest<WhatIfResponse>("/simulator/what-if", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchTelemetrySnapshot(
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
    simulateIndoorRequest({ ...indoorInput, cooking_fuel: effectiveCooking }),
    compareSwapsRequest(profile, swapInput),
    simulateWhatIfRequest({
      window_state: indoorInput.window_state,
      purifier_level: "high",
      target_commute: swapInput.target_commute,
      target_cooking: swapInput.target_cooking,
    }),
  ]);
  return { cities, profile, forecast, routine, indoor, swaps, whatIf };
}
