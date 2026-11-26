"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/shared/api";
import {
  CheckboxField,
  SelectField,
  TextInputField,
} from "@/shared/components/FormFields";
import type {
  BudgetTier,
  CityOption,
  CommuteMode,
  CookingFuel,
  HouseholdProfile,
  HouseholdProfileUpsert,
} from "@/shared/contracts";

const COMMUTE_OPTIONS = [
  { value: "car_petrol", label: "Car (Petrol)" },
  { value: "car_diesel", label: "Car (Diesel)" },
  { value: "two_wheeler", label: "Two-Wheeler" },
  { value: "metro", label: "Metro" },
  { value: "bus", label: "Bus" },
  { value: "cycle", label: "Cycle" },
  { value: "walk", label: "Walk" },
];

const FUEL_OPTIONS = [
  { value: "lpg", label: "LPG Cylinder" },
  { value: "png", label: "Piped Natural Gas (PNG)" },
  { value: "induction", label: "Induction" },
  { value: "kerosene", label: "Kerosene" },
  { value: "biomass", label: "Biomass / Firewood" },
];

const BUDGET_OPTIONS = [
  { value: "free", label: "Zero Cost Hacks Only" },
  { value: "under_500", label: "Under ₹500 DIY Filters" },
  { value: "premium", label: "Premium HEPA Purifiers" },
];

const DEFAULT_FORM: HouseholdProfileUpsert = {
  household_name: "My Household",
  city: "Delhi NCR",
  family_size: 4,
  has_kids: true,
  has_elderly: false,
  commute_mode: "car_petrol",
  commute_distance_km: 14,
  cooking_fuel: "lpg",
  budget_tier: "under_500",
};

function useHouseholdProfileForm() {
  const router = useRouter();
  const [cities, setCities] = useState<CityOption[]>([]);
  const [form, setForm] = useState<HouseholdProfileUpsert>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiRequest<CityOption[]>("/profiles/cities"),
      apiRequest<HouseholdProfile>("/profiles/me").catch(() => null),
    ])
      .then(([cityList, existing]) => {
        setCities(cityList);
        if (existing) {
          setForm({
            household_name: existing.household_name,
            city: existing.city,
            family_size: existing.family_size,
            has_kids: existing.has_kids,
            has_elderly: existing.has_elderly,
            commute_mode: existing.commute_mode,
            commute_distance_km: existing.commute_distance_km,
            cooking_fuel: existing.cooking_fuel,
            budget_tier: existing.budget_tier,
          });
        }
      })
      .catch(() => undefined);
  }, []);

  async function handleSave(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await apiRequest<HouseholdProfile>("/profiles/me", {
        method: "PUT",
        body: JSON.stringify(form),
      });
      setMessage("Household profile saved.");
      router.push("/dashboard");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }

  return { cities, form, setForm, saving, message, handleSave };
}

export function HouseholdProfileForm(): React.JSX.Element {
  const { cities, form, setForm, saving, message, handleSave } =
    useHouseholdProfileForm();

  return (
    <form
      aria-busy={saving}
      onSubmit={(e) => {
        handleSave(e).catch(() => undefined);
      }}
      className="max-w-2xl space-y-5 border border-hairline bg-surface p-6"
    >
      <div>
        <h1 className="font-serif text-2xl font-semibold text-ink">
          Household Profile Setup
        </h1>
        <p className="mt-1 text-sm text-muted">
          Configure location, household members, commute, cooking fuel, and budget tier.
        </p>
      </div>

      {message && (
        <div
          role="status"
          aria-live="polite"
          className="rounded border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
        >
          {message}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <TextInputField
          id="prof-name"
          label="Household Name"
          required
          value={form.household_name}
          onChange={(v) => setForm({ ...form, household_name: v })}
        />
        <div>
          <TextInputField
            id="prof-city"
            label="City / Airshed (Any City)"
            required
            minLength={2}
            list="prof-city-presets"
            placeholder="e.g. Delhi NCR, Pune, Bengaluru, Mumbai"
            value={form.city}
            onChange={(v) => setForm({ ...form, city: v })}
          />
          <datalist id="prof-city-presets">
            {cities.map((c) => (
              <option key={c.name} value={c.name}>
                {c.state}
              </option>
            ))}
          </datalist>
        </div>
        <TextInputField
          id="prof-size"
          label="Family Size"
          type="number"
          min={1}
          max={20}
          value={form.family_size}
          onChange={(v) => setForm({ ...form, family_size: Number(v) || 1 })}
        />
        <TextInputField
          id="prof-dist"
          label="Daily Commute Distance (km)"
          type="number"
          min={0}
          max={200}
          value={form.commute_distance_km}
          onChange={(v) => setForm({ ...form, commute_distance_km: Number(v) || 0 })}
        />
        <SelectField
          id="prof-commute"
          label="Primary Commute Mode"
          value={form.commute_mode}
          options={COMMUTE_OPTIONS}
          onChange={(v) => setForm({ ...form, commute_mode: v as CommuteMode })}
        />
        <SelectField
          id="prof-fuel"
          label="Primary Cooking Fuel"
          value={form.cooking_fuel}
          options={FUEL_OPTIONS}
          onChange={(v) => setForm({ ...form, cooking_fuel: v as CookingFuel })}
        />
        <SelectField
          id="prof-budget"
          label="Clean-Air Intervention Budget"
          value={form.budget_tier}
          options={BUDGET_OPTIONS}
          onChange={(v) => setForm({ ...form, budget_tier: v as BudgetTier })}
        />
        <div className="flex flex-col justify-end gap-2 pt-2">
          <CheckboxField
            label="Children under 12 in household"
            checked={form.has_kids}
            onChange={(v) => setForm({ ...form, has_kids: v })}
          />
          <CheckboxField
            label="Seniors / respiratory sensitivity"
            checked={form.has_elderly}
            onChange={(v) => setForm({ ...form, has_elderly: v })}
          />
        </div>
      </div>

      <button type="submit" disabled={saving} className="btn-primary">
        {saving ? "Saving..." : "Save household & open dashboard"}
      </button>
    </form>
  );
}
