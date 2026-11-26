export type NAQIBand =
  | "Good"
  | "Satisfactory"
  | "Moderate"
  | "Poor"
  | "Very Poor"
  | "Severe";

export type CommuteMode =
  | "car_petrol"
  | "car_diesel"
  | "two_wheeler"
  | "metro"
  | "bus"
  | "cycle"
  | "walk";

export type CookingFuel = "biomass" | "kerosene" | "lpg" | "png" | "induction";
export type BudgetTier = "free" | "under_500" | "premium";
export type WindowState = "closed" | "cracked" | "open";
export type PurifierLevel = "off" | "low" | "high";
export type IncenseUsage = "none" | "occasional" | "daily";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  is_demo: boolean;
  created_at: string;
}

export interface AuthResponse {
  user: UserProfile;
  tokens: {
    access_token: string;
    refresh_token: string;
    token_type: string;
    expires_in: number;
  };
}

export interface CityOption {
  name: string;
  state: string;
  latitude: number;
  longitude: number;
}

export interface HouseholdProfile {
  id: string;
  owner_id: string;
  household_name: string;
  city: string;
  latitude: number;
  longitude: number;
  family_size: number;
  has_kids: boolean;
  has_elderly: boolean;
  commute_mode: CommuteMode;
  commute_distance_km: number;
  cooking_fuel: CookingFuel;
  budget_tier: BudgetTier;
}

export interface HouseholdProfileUpsert {
  household_name: string;
  city: string;
  family_size: number;
  has_kids: boolean;
  has_elderly: boolean;
  commute_mode: CommuteMode;
  commute_distance_km: number;
  cooking_fuel: CookingFuel;
  budget_tier: BudgetTier;
}

export interface HourlyForecastPoint {
  timestamp: string;
  hour_label: string;
  pm25: number;
  pm10: number;
  no2: number;
  o3: number;
  naqi: number;
  dominant_pollutant: string;
  band: NAQIBand;
}

export interface AQIForecastResponse {
  city: string;
  latitude: number;
  longitude: number;
  source: string;
  fetched_at: string;
  current_naqi: number;
  current_band: NAQIBand;
  dominant_pollutant: string;
  current_pm25: number;
  current_pm10: number;
  health_advisory: string;
  hourly: HourlyForecastPoint[];
}

export interface AQIPreviewResponse {
  city: string;
  latitude: number;
  longitude: number;
  source: string;
  fetched_at: string;
  naqi: number;
  band: NAQIBand;
  dominant_pollutant: string;
  pm25: number;
  pm10: number;
  cleanest_window: string;
  indoor_with_hepa: number;
  metro_co2e_year: number;
}

export interface IndiaMapCityReading {
  city: string;
  state: string;
  latitude: number;
  longitude: number;
  naqi: number;
  band: NAQIBand;
  dominant_pollutant: string;
  pm25: number;
  pm10: number;
}

export interface IndiaMapResponse {
  source: string;
  fetched_at: string;
  cities: IndiaMapCityReading[];
}

interface CleanestWindow {
  start_hour: string;
  end_hour: string;
  avg_pm25: number;
  avg_naqi: number;
  band: NAQIBand;
  pm25_avoided_vs_peak_ugm3: number;
}

interface RoutineSlot {
  slot_label: string;
  time_window: string;
  activity: string;
  recommendation: string;
  expected_naqi: number;
  band: NAQIBand;
  pm25_avoided_ugm3: number;
  co2e_saved_kg: number;
  cost_delta_inr: number;
}

export interface DailyAirPlanResponse {
  city: string;
  current_naqi: number;
  current_band: NAQIBand;
  cleanest_window: CleanestWindow;
  slots: RoutineSlot[];
  total_pm25_avoided_ugm3: number;
  total_co2e_saved_kg: number;
  narrative_summary: string;
}

export interface IndoorHack {
  title: string;
  tier: BudgetTier;
  cost_inr: number;
  pm25_reduction_ugm3: number;
  explanation: string;
}

export interface IndoorSimulationResponse {
  city: string;
  outdoor_pm25: number;
  outdoor_naqi: number;
  baseline_indoor_pm25: number;
  projected_indoor_pm25: number;
  projected_indoor_naqi: number;
  naqi_band: NAQIBand;
  pm25_avoided_ugm3: number;
  hacks: IndoorHack[];
}

interface SwapOptionImpact {
  category: string;
  from_option: string;
  to_option: string;
  co2e_saved_kg_per_day: number;
  co2e_saved_kg_per_year: number;
  pm25_avoided_ugm3: number;
  monthly_cost_delta_inr: number;
  projected_naqi_impact: number;
  naqi_band: NAQIBand;
}

export interface SwapComparisonResponse {
  city: string;
  baseline_outdoor_pm25: number;
  swaps: SwapOptionImpact[];
  total_co2e_saved_kg_per_year: number;
  total_pm25_avoided_ugm3: number;
  total_monthly_cost_delta_inr: number;
}

export interface AdvisorChatResponse {
  reply: string;
  mode: string;
  disclaimer: string;
  telemetry: {
    city: string;
    outdoor_naqi: number;
    outdoor_band: NAQIBand;
    cleanest_window: string;
    projected_indoor_naqi: number;
    pm25_avoided_ugm3: number;
    co2e_saved_kg_per_year: number;
  };
}

export interface WhatIfResponse {
  city: string;
  outdoor_naqi: number;
  baseline_indoor_naqi: number;
  simulated_indoor_naqi: number;
  simulated_band: NAQIBand;
  pm25_avoided_ugm3: number;
  annual_co2e_saved_kg: number;
  monthly_cost_delta_inr: number;
}
