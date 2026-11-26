import type { NAQIBand } from "./contracts";

interface BandVisualStyle {
  badge: string;
  bar: string;
  text: string;
  accentBorder: string;
  hex: string;
}

const BAND_STYLES: Record<NAQIBand, BandVisualStyle> = {
  Good: {
    badge: "border-emerald-800/30 bg-emerald-50 text-emerald-900",
    bar: "bg-emerald-700",
    text: "text-emerald-800",
    accentBorder: "border-l-emerald-700",
    hex: "#047857",
  },
  Satisfactory: {
    badge: "border-lime-800/30 bg-lime-50 text-lime-900",
    bar: "bg-lime-700",
    text: "text-lime-800",
    accentBorder: "border-l-lime-700",
    hex: "#4D7C0F",
  },
  Moderate: {
    badge: "border-amber-800/30 bg-amber-50 text-amber-950",
    bar: "bg-amber-600",
    text: "text-amber-900",
    accentBorder: "border-l-amber-600",
    hex: "#D97706",
  },
  Poor: {
    badge: "border-orange-800/30 bg-orange-50 text-orange-950",
    bar: "bg-orange-600",
    text: "text-orange-900",
    accentBorder: "border-l-orange-600",
    hex: "#EA580C",
  },
  "Very Poor": {
    badge: "border-red-800/30 bg-red-50 text-red-950",
    bar: "bg-red-600",
    text: "text-red-800",
    accentBorder: "border-l-red-600",
    hex: "#DC2626",
  },
  Severe: {
    badge: "border-rose-950/40 bg-rose-100 text-rose-950",
    bar: "bg-rose-900",
    text: "text-rose-950",
    accentBorder: "border-l-rose-900",
    hex: "#881337",
  },
};

export function getBandStyle(band: NAQIBand): BandVisualStyle {
  return BAND_STYLES[band];
}
