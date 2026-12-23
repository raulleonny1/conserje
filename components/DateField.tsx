"use client";

import { isDateKey } from "@/lib/dates";

export function DateField({
  value,
  syncKey,
  min,
  onCommit,
  className,
}: {
  value: string;
  syncKey: string | number;
  min?: string;
  onCommit: (value: string) => void;
  className: string;
}) {
  return (
    <input
      key={syncKey}
      type="date"
      defaultValue={value}
      min={min}
      onChange={(event) => {
        const next = event.target.value;
        if (isDateKey(next)) onCommit(next);
      }}
      onBlur={(event) => {
        if (!isDateKey(event.target.value)) event.target.value = value;
      }}
      className={className}
    />
  );
}
