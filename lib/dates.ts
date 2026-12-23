import { WEEKDAYS, type Routine } from "./types";

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function dateFromKey(dateKey: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return toDateKey(dateFromKey(value)) === value;
}

export function addDays(dateKey: string, amount: number): string {
  const date = dateFromKey(dateKey);
  date.setDate(date.getDate() + amount);
  return toDateKey(date);
}

export function formatSpanishDate(dateKey: string): string {
  const formatted = new Intl.DateTimeFormat("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(dateFromKey(dateKey));
  return formatted.charAt(0).toLocaleUpperCase("es-ES") + formatted.slice(1);
}

export function formatShortDate(dateKey: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "long",
  }).format(dateFromKey(dateKey));
}

export function nowTimeValue(date = new Date()): string {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function isTimeValue(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function combineDateTime(dateKey: string, time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  const date = dateFromKey(dateKey);
  date.setHours(hours, minutes, 0, 0);
  return date.getTime();
}

export function formatSpanishDateTime(dateKey: string, time: string): string {
  return `${formatShortDate(dateKey)} · ${time}`;
}

export function isDueOn(
  routine: Pick<Routine, "days" | "oneTimeDate">,
  dateKey: string,
): boolean {
  if (routine.oneTimeDate) return routine.oneTimeDate === dateKey;
  return routine.days.includes(dateFromKey(dateKey).getDay());
}

export function upcomingTaskDates(
  routines: Pick<Routine, "days" | "oneTimeDate">[],
  startKey: string,
  limit = 7,
): string[] {
  if (!startKey) return [];
  const dates: string[] = [];
  for (let offset = 0; offset < 90 && dates.length < limit; offset += 1) {
    const key = addDays(startKey, offset);
    if (routines.some((routine) => isDueOn(routine, key))) dates.push(key);
  }
  return dates;
}

export function describeSchedule(
  routine: Pick<Routine, "days" | "oneTimeDate">,
): string {
  if (routine.oneTimeDate) {
    return `Solo el ${formatShortDate(routine.oneTimeDate)}`;
  }
  if (routine.days.length === 7) return "Todos los días";
  return WEEKDAYS.filter((item) => routine.days.includes(item.day))
    .map((item) => item.label)
    .join(" ");
}

export function timeSlotLabel(slot: Routine["timeSlot"]): string | null {
  if (slot === "manana") return "Mañana";
  if (slot === "tarde") return "Tarde";
  return null;
}
