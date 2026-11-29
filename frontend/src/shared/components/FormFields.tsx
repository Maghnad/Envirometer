import React, { useId } from "react";
import type { SelectOption } from "@/shared/options";

const FIELD_CLASS =
  "mt-1 block w-full rounded border border-hairline bg-white px-3 py-2 text-sm text-ink transition-colors focus:border-pine";

interface TextInputFieldProps {
  readonly id: string;
  readonly label: string;
  readonly value: string | number;
  readonly onChange: (value: string) => void;
  readonly type?: "text" | "email" | "password" | "number";
  readonly required?: boolean;
  readonly minLength?: number;
  readonly min?: number;
  readonly max?: number;
  readonly placeholder?: string;
  readonly autoComplete?: string;
  readonly list?: string;
  readonly invalid?: boolean;
  readonly describedBy?: string;
}

export function TextInputField({
  id,
  label,
  value,
  onChange,
  type = "text",
  required = false,
  minLength,
  min,
  max,
  placeholder,
  autoComplete,
  list,
  invalid = false,
  describedBy,
}: TextInputFieldProps): React.JSX.Element {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <input
        id={id}
        type={type}
        required={required}
        minLength={minLength}
        min={min}
        max={max}
        placeholder={placeholder}
        autoComplete={autoComplete}
        list={list}
        inputMode={type === "number" ? "numeric" : undefined}
        aria-required={required || undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={FIELD_CLASS}
      />
    </div>
  );
}

interface SelectFieldProps<T extends string = string> {
  readonly id: string;
  readonly label: string;
  readonly value: T;
  readonly options: readonly SelectOption<T>[];
  readonly onChange: (value: T) => void;
}

export function SelectField<T extends string = string>({
  id,
  label,
  value,
  options,
  onChange,
}: SelectFieldProps<T>): React.JSX.Element {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => {
          const match = options.find((opt) => opt.value === e.target.value);
          if (match) onChange(match.value);
        }}
        className={FIELD_CLASS}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface CheckboxFieldProps {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}

export function CheckboxField({
  label,
  checked,
  onChange,
}: CheckboxFieldProps): React.JSX.Element {
  const inputId = useId();
  return (
    <label
      htmlFor={inputId}
      className="flex min-h-[36px] cursor-pointer items-center gap-2 text-sm text-ink"
    >
      <input
        id={inputId}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-hairline accent-pine"
      />
      {label}
    </label>
  );
}

interface SegmentedControlProps<T extends string = string> {
  readonly label: string;
  readonly value: T;
  readonly options: readonly SelectOption<T>[];
  readonly onChange: (value: T) => void;
}

export function SegmentedControl<T extends string = string>({
  label,
  value,
  options,
  onChange,
}: SegmentedControlProps<T>): React.JSX.Element {
  return (
    <fieldset>
      <legend className="block text-xs font-medium text-muted">{label}</legend>
      <div className="mt-1.5 flex rounded-md border border-hairline bg-well p-1">
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(opt.value)}
              className={`min-h-[36px] flex-1 rounded px-2.5 py-1.5 text-xs font-medium transition-all duration-150 ${
                active
                  ? "bg-surface text-ink shadow-[0_1px_2px_rgba(0,0,0,0.1)]"
                  : "text-muted hover:text-ink"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
