"use client";

import { isDateKey } from "@/lib/dates";
import { inputClass } from "@/lib/styles";

function digits(value: string, max: number) {
  return value.replace(/\D/g, "").slice(0, max);
}

export function dateKeyFromParts(day: string, month: string, year: string): string | null {
  if (!day || !month || year.length !== 4) return null;
  const key = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  return isDateKey(key) ? key : null;
}

export function partsFromDateKey(dateKey: string) {
  const [year, month, day] = dateKey.split("-");
  return {
    day: String(Number(day)),
    month: String(Number(month)),
    year,
  };
}

export function DatePartsField({
  day,
  month,
  year,
  onDay,
  onMonth,
  onYear,
}: {
  day: string;
  month: string;
  year: string;
  onDay: (value: string) => void;
  onMonth: (value: string) => void;
  onYear: (value: string) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Día
        <input
          inputMode="numeric"
          autoComplete="off"
          value={day}
          onChange={(event) => onDay(digits(event.target.value, 2))}
          placeholder="28"
          aria-label="Día"
          className={`${inputClass} h-14 text-center`}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Mes
        <input
          inputMode="numeric"
          autoComplete="off"
          value={month}
          onChange={(event) => onMonth(digits(event.target.value, 2))}
          placeholder="12"
          aria-label="Mes"
          className={`${inputClass} h-14 text-center`}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Año
        <input
          inputMode="numeric"
          autoComplete="off"
          value={year}
          onChange={(event) => onYear(digits(event.target.value, 4))}
          placeholder="2026"
          aria-label="Año"
          className={`${inputClass} h-14 text-center`}
        />
      </label>
    </div>
  );
}
