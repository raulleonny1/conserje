import type { Habit } from "@/lib/types";

export const ROUTINE_CONFIRMATIONS = 2;

export function noteKey(text: string): string {
  const base = text
    .trim()
    .toLocaleLowerCase("es-ES")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return base || "apunte";
}

export function sentence(text: string): string {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return "";
  return clean.charAt(0).toLocaleUpperCase("es-ES") + clean.slice(1);
}

export function shouldOfferRoutine(habit: Habit): boolean {
  return (
    habit.yesDates.length >= ROUTINE_CONFIRMATIONS &&
    !habit.routineId &&
    !habit.offerDismissed &&
    !habit.quiet
  );
}

export function reminderQuestion(text: string, forToday: boolean): string {
  const line = sentence(text);
  return forToday
    ? `Ayer apuntaste: ${line}. ¿Lo haces hoy?`
    : `El día anterior apuntaste: ${line}. ¿Lo haces este día?`;
}
