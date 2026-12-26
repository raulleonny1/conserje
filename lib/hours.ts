import { toDateKey } from "@/lib/dates";
import type { WorkSpan } from "@/lib/types";

export const MAX_SPAN_MS = 36 * 60 * 60 * 1000;

export function spanMinutes(span: Pick<WorkSpan, "startAt" | "endAt">, now: number): number {
  const end = span.endAt ?? now;
  if (end <= span.startAt) return 0;
  return Math.round((end - span.startAt) / 60000);
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function formatClock(timestamp: number): string {
  const date = new Date(timestamp);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function minutesByDate(spans: WorkSpan[], now: number): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const span of spans) {
    totals[span.date] = (totals[span.date] ?? 0) + spanMinutes(span, now);
  }
  return totals;
}

export function monthMinutes(totals: Record<string, number>, monthKey: string): number {
  return Object.entries(totals).reduce(
    (sum, [date, minutes]) => (date.startsWith(`${monthKey}-`) ? sum + minutes : sum),
    0,
  );
}

export function spanLabel(span: WorkSpan): string {
  const start = formatClock(span.startAt);
  if (span.endAt === null) return `${start} · dentro`;
  const end = formatClock(span.endAt);
  const nextDay = toDateKey(new Date(span.endAt)) !== span.date;
  return nextDay ? `${start}–${end} del día siguiente` : `${start}–${end}`;
}

export function spansOverlap(
  startAt: number,
  endAt: number | null,
  other: Pick<WorkSpan, "startAt" | "endAt">,
  now: number,
): boolean {
  const end = endAt ?? now;
  const otherEnd = other.endAt ?? now;
  return startAt < otherEnd && other.startAt < end;
}
