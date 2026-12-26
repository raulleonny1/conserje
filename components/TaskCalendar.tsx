"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  addMonths,
  calendarGrid,
  formatSpanishDate,
  formatSpanishMonth,
  isDueOn,
  monthKeyFromDateKey,
} from "@/lib/dates";
import { formatDuration, monthMinutes } from "@/lib/hours";
import { WEEKDAYS, type Routine } from "@/lib/types";

export function TaskCalendar({
  monthKey,
  todayKey,
  routines,
  byDate,
  minutesByDate,
  onMonthChange,
  onSelectDate,
}: {
  monthKey: string;
  todayKey: string;
  routines: Routine[] | null;
  byDate: Record<string, Set<string>> | null;
  minutesByDate: Record<string, number> | null;
  onMonthChange: (monthKey: string) => void;
  onSelectDate: (dateKey: string) => void;
}) {
  const cells = calendarGrid(monthKey);
  const currentMonth = monthKeyFromDateKey(todayKey);
  const monthHasTasks =
    routines !== null &&
    cells.some(
      (cell) => cell.inMonth && routines.some((routine) => isDueOn(routine, cell.date)),
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Mes anterior"
          onClick={() => onMonthChange(addMonths(monthKey, -1))}
          className="flex size-12 shrink-0 items-center justify-center rounded-2xl border-2 border-stone-400 bg-white text-stone-950 dark:border-stone-500 dark:bg-stone-900 dark:text-stone-50"
        >
          <ChevronLeft className="size-6" />
        </button>
        <h2 className="min-w-0 flex-1 text-center text-xl font-bold leading-tight md:text-2xl">
          {formatSpanishMonth(monthKey)}
        </h2>
        <button
          type="button"
          aria-label="Mes siguiente"
          onClick={() => onMonthChange(addMonths(monthKey, 1))}
          className="flex size-12 shrink-0 items-center justify-center rounded-2xl border-2 border-stone-400 bg-white text-stone-950 dark:border-stone-500 dark:bg-stone-900 dark:text-stone-50"
        >
          <ChevronRight className="size-6" />
        </button>
      </div>
      {minutesByDate ? (
        <p className="text-center text-base font-semibold text-stone-800 dark:text-stone-200">
          Jornada del mes: {formatDuration(monthMinutes(minutesByDate, monthKey))}
        </p>
      ) : null}
      {monthKey !== currentMonth ? (
        <button
          type="button"
          onClick={() => onMonthChange(currentMonth)}
          className="h-12 rounded-2xl border-2 border-emerald-700 text-base font-semibold text-emerald-800 dark:border-emerald-400 dark:text-emerald-300"
        >
          Hoy
        </button>
      ) : null}
      <div className="grid grid-cols-7 gap-1 md:gap-2">
        {WEEKDAYS.map((item) => (
          <p
            key={item.day}
            className="py-1 text-center text-sm font-bold text-stone-700 dark:text-stone-300 md:text-base"
          >
            {item.label}
          </p>
        ))}
        {cells.map((cell) => {
          const dayNumber = Number(cell.date.slice(8));
          const tasks = (routines ?? []).filter((routine) => isDueOn(routine, cell.date));
          const done =
            byDate && tasks.length > 0
              ? tasks.filter((task) => byDate[cell.date]?.has(task.id)).length
              : null;
          const ready = done === tasks.length && tasks.length > 0;
          const isToday = cell.date === todayKey;
          const minutes = minutesByDate?.[cell.date] ?? 0;
          const hoursLabel = minutes > 0 ? formatDuration(minutes) : "";
          const label = [
            formatSpanishDate(cell.date),
            tasks.length === 0
              ? "sin tareas"
              : done === null
                ? `${tasks.length} ${tasks.length === 1 ? "tarea" : "tareas"}`
                : ready
                  ? "todo listo"
                  : `${done} de ${tasks.length} completadas`,
            hoursLabel ? `jornada ${hoursLabel}` : "",
          ]
            .filter(Boolean)
            .join(". ");

          return (
            <button
              key={cell.date}
              type="button"
              aria-label={label}
              aria-current={isToday ? "date" : undefined}
              onClick={() => onSelectDate(cell.date)}
              className={`flex min-h-12 flex-col items-center justify-center rounded-xl border-2 px-0.5 py-1 md:min-h-[4.75rem] md:rounded-2xl md:px-1 ${
                isToday
                  ? "border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-stone-950"
                  : ready
                    ? "border-emerald-700 bg-emerald-50 text-stone-950 dark:border-emerald-400 dark:bg-emerald-950 dark:text-stone-50"
                    : "border-stone-300 bg-white text-stone-950 active:bg-stone-100 dark:border-stone-600 dark:bg-stone-900 dark:text-stone-50 dark:active:bg-stone-800"
              } ${cell.inMonth ? "" : "opacity-45"}`}
            >
              <span className="text-base font-bold leading-none md:text-xl">{dayNumber}</span>
              {tasks.length > 0 ? (
                <>
                  <span
                    className={`mt-1 size-1.5 rounded-full md:hidden ${
                      isToday
                        ? "bg-white dark:bg-stone-950"
                        : ready
                          ? "bg-emerald-700 dark:bg-emerald-400"
                          : "bg-amber-600 dark:bg-amber-300"
                    }`}
                  />
                  <span className="mt-1 hidden text-sm font-semibold leading-none md:block">
                    {done === null ? `${tasks.length}` : ready ? "Listo" : `${done}/${tasks.length}`}
                  </span>
                </>
              ) : (
                <span className="mt-1 hidden h-4 md:block" />
              )}
              {hoursLabel ? (
                <span className="mt-0.5 text-[10px] font-semibold leading-none md:text-xs">
                  {hoursLabel}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {routines !== null && !monthHasTasks ? (
        <p className="rounded-2xl border-2 border-dashed border-stone-400 px-4 py-4 text-center text-base text-stone-800 dark:border-stone-500 dark:text-stone-200">
          Este mes no hay tareas. Puedes crearlas en Mis Rutinas.
        </p>
      ) : (
        <p className="text-base text-stone-700 dark:text-stone-300">
          Pulsa un día para ver el checklist y la jornada.
        </p>
      )}
    </div>
  );
}
