import type {
  BudgetTier,
  CommuteMode,
  CookingFuel,
  IncenseUsage,
  PurifierLevel,
  WindowState,
} from "./contracts";

export interface SelectOption<T extends string = string> {
  readonly value: T;
  readonly label: string;
}

export const WINDOW_OPTIONS: readonly SelectOption<WindowState>[] = [
  { value: "closed", label: "Sealed" },
  { value: "cracked", label: "Cracked" },
  { value: "open", label: "Open" },
];

export const PURIFIER_CONTROL_OPTIONS: readonly SelectOption<PurifierLevel>[] = [
  { value: "off", label: "Off" },
  { value: "low", label: "Low" },
  { value: "high", label: "High HEPA" },
];

export const WHAT_IF_PURIFIER_OPTIONS: readonly SelectOption<PurifierLevel>[] = [
  { value: "off", label: "None" },
  { value: "low", label: "DIY / Low" },
  { value: "high", label: "HEPA High" },
];

export const INDOOR_FUEL_OPTIONS: readonly SelectOption<CookingFuel>[] = [
  { value: "induction", label: "Induction" },
  { value: "png", label: "Piped Gas (PNG)" },
  { value: "lpg", label: "LPG Cylinder" },
  { value: "kerosene", label: "Kerosene" },
  { value: "biomass", label: "Biomass / Wood" },
];

export const PROFILE_FUEL_OPTIONS: readonly SelectOption<CookingFuel>[] = [
  { value: "lpg", label: "LPG Cylinder" },
  { value: "png", label: "Piped Natural Gas (PNG)" },
  { value: "induction", label: "Induction" },
  { value: "kerosene", label: "Kerosene" },
  { value: "biomass", label: "Biomass / Firewood" },
];

export const SWAP_COOKING_OPTIONS: readonly SelectOption<CookingFuel>[] = [
  { value: "induction", label: "Induction" },
  { value: "png", label: "PNG" },
  { value: "lpg", label: "LPG" },
];

export const WHAT_IF_COOKING_OPTIONS: readonly SelectOption<CookingFuel>[] = [
  ...SWAP_COOKING_OPTIONS,
  { value: "biomass", label: "Biomass" },
];

export const INCENSE_OPTIONS: readonly SelectOption<IncenseUsage>[] = [
  { value: "none", label: "None" },
  { value: "occasional", label: "Occasional" },
  { value: "daily", label: "Daily" },
];

export const COMMUTE_PROFILE_OPTIONS: readonly SelectOption<CommuteMode>[] = [
  { value: "car_petrol", label: "Car (Petrol)" },
  { value: "car_diesel", label: "Car (Diesel)" },
  { value: "two_wheeler", label: "Two-Wheeler" },
  { value: "metro", label: "Metro" },
  { value: "bus", label: "Bus" },
  { value: "cycle", label: "Cycle" },
  { value: "walk", label: "Walk" },
];

export const SWAP_COMMUTE_OPTIONS: readonly SelectOption<CommuteMode>[] = [
  { value: "metro", label: "Metro" },
  { value: "bus", label: "Bus" },
  { value: "cycle", label: "Cycle" },
  { value: "walk", label: "Walk" },
  { value: "two_wheeler", label: "2-Wheeler" },
];

export const WHAT_IF_COMMUTE_OPTIONS: readonly SelectOption<CommuteMode>[] = [
  { value: "metro", label: "Metro" },
  { value: "bus", label: "Bus" },
  { value: "cycle", label: "Cycle" },
  { value: "car_petrol", label: "Car" },
];

export const BUDGET_OPTIONS: readonly SelectOption<BudgetTier>[] = [
  { value: "free", label: "Zero Cost Hacks Only" },
  { value: "under_500", label: "Under ₹500 DIY Filters" },
  { value: "premium", label: "Premium HEPA Purifiers" },
];
