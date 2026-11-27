"use client";

import { useMemo, useState } from "react";
import { ApiClientError, apiRequest } from "@/shared/api";
import type { AQIPreviewResponse, IndiaMapCityReading } from "@/shared/contracts";

export const CUSTOM_PIN_STATE = "Custom Pin";

export function useDynamicMapPins(baseCities: readonly IndiaMapCityReading[]) {
  const [pinnedCities, setPinnedCities] = useState<IndiaMapCityReading[]>([]);
  const [pinning, setPinning] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinAnnouncement, setPinAnnouncement] = useState<string | null>(null);
  const [hoveredCity, setHoveredCity] = useState<string | null>(null);

  const mergedCities = useMemo(() => {
    const byName = new Map<string, IndiaMapCityReading>();
    for (const item of baseCities) {
      byName.set(item.city.toLowerCase(), item);
    }
    for (const custom of pinnedCities) {
      byName.set(custom.city.toLowerCase(), custom);
    }
    return Array.from(byName.values());
  }, [baseCities, pinnedCities]);

  async function pinCityByName(query: string): Promise<void> {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    setPinning(true);
    setPinError(null);
    try {
      const data = await apiRequest<AQIPreviewResponse>(
        `/aqi/preview?city=${encodeURIComponent(trimmed)}`,
      );
      const reading: IndiaMapCityReading = {
        city: data.city,
        state: "Live Pin",
        latitude: data.latitude,
        longitude: data.longitude,
        naqi: data.naqi,
        band: data.band,
        dominant_pollutant: data.dominant_pollutant,
        pm25: data.pm25,
        pm10: data.pm10,
      };
      setPinnedCities((prev) => [
        ...prev.filter((c) => c.city.toLowerCase() !== reading.city.toLowerCase()),
        reading,
      ]);
      setHoveredCity(reading.city);
      setPinAnnouncement(`Pinned ${reading.city} (${reading.band}, NAQI ${reading.naqi}) to map.`);
    } catch (err) {
      setPinError(err instanceof ApiClientError ? err.message : "Could not locate city.");
    } finally {
      setPinning(false);
    }
  }

  async function sampleCoordinate(lat: number, lon: number): Promise<void> {
    setPinning(true);
    setPinError(null);
    try {
      const pointReading = await apiRequest<IndiaMapCityReading>(
        `/aqi/point?lat=${lat}&lon=${lon}`,
      );
      setPinnedCities((prev) => [
        ...prev.filter((c) => c.city !== pointReading.city),
        pointReading,
      ]);
      setHoveredCity(pointReading.city);
      setPinAnnouncement(
        `Sampled ${pointReading.city}: NAQI ${pointReading.naqi} (${pointReading.band}).`,
      );
    } catch (err) {
      setPinError(
        err instanceof ApiClientError ? err.message : "Could not sample coordinate.",
      );
    } finally {
      setPinning(false);
    }
  }

  return {
    mergedCities,
    hoveredCity,
    setHoveredCity,
    pinning,
    pinError,
    pinAnnouncement,
    pinCityByName,
    sampleCoordinate,
  };
}
