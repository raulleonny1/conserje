"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft } from "lucide-react";
import { ErrorNote } from "@/components/ErrorNote";
import { HoursPanel } from "@/components/HoursPanel";
import { describeSchedule, formatSpanishDate, isDueOn, timeSlotLabel } from "@/lib/dates";
import { firebaseErrorMessage } from "@/lib/errors";
import { setTaskCompleted, subscribeCompletions } from "@/lib/tasks";
import type { Routine, TimeSlot } from "@/lib/types";

const GROUPS: { slot: TimeSlot | null; label: string }[] = [
  { slot: "manana", label: "Mañana" },
  { slot: "tarde", label: "Tarde" },
  { slot: null, label: "Sin franja" },
];

export function DayChecklist({
  uid,
  dateKey,
  todayKey,
  routines,
  onBack,
}: {
  uid: string;
  dateKey: string;
  todayKey: string;
  routines: Routine[];
  onBack: () => void;
}) {
  const [completedState, setCompletedState] = useState<{
    date: string;
    ids: Set<string>;
  } | null>(null);
  const [overrideState, setOverrideState] = useState<{
    date: string;
    values: Record<string, boolean>;
  }>({ date: "", values: {} });
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(new Set<string>());

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [dateKey]);

  useEffect(() => {
    return subscribeCompletions(
      uid,
      dateKey,
      (ids) => {
        setCompletedState({ date: dateKey, ids });
        setOverrideState((current) => {
          if (current.date !== dateKey) return { date: dateKey, values: {} };
          let changed = false;
          const next = { ...current.values };
          for (const [id, value] of Object.entries(current.values)) {
            if (ids.has(id) === value) {
              delete next[id];
              changed = true;
            }
          }
          return changed ? { date: dateKey, values: next } : current;
        });
      },
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setCompletedState((current) =>
          current?.date === dateKey ? current : { date: dateKey, ids: new Set() },
        );
      },
    );
  }, [uid, dateKey]);

  const completed = completedState?.date === dateKey ? completedState.ids : null;
  const overrides = overrideState.date === dateKey ? overrideState.values : {};
  const tasks = routines.filter((routine) => isDueOn(routine, dateKey));
  const doneCount = tasks.filter((task) => isDone(task.id)).length;
  const total = tasks.length;

  function isDone(id: string) {
    if (Object.prototype.hasOwnProperty.call(overrides, id)) return overrides[id];
    return completed?.has(id) ?? false;
  }

  async function toggle(task: Routine) {
    if (saving.current.has(task.id)) return;
    const next = !isDone(task.id);
    saving.current.add(task.id);
    setOverrideState((current) => ({
      date: dateKey,
      values: {
        ...(current.date === dateKey ? current.values : {}),
        [task.id]: next,
      },
    }));
    setError(null);
    try {
      await setTaskCompleted(uid, task, dateKey, next);
    } catch (caught) {
      setOverrideState((current) => {
        if (current.date !== dateKey) return current;
        const values = { ...current.values };
        delete values[task.id];
        return { date: dateKey, values };
      });
      setError(firebaseErrorMessage(caught));
    } finally {
      saving.current.delete(task.id);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex h-12 w-fit items-center gap-2 rounded-2xl border-2 border-stone-400 bg-white px-4 text-base font-semibold text-stone-950 dark:border-stone-500 dark:bg-stone-900 dark:text-stone-50"
        >
          <ChevronLeft className="size-6" />
          Volver
        </button>
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
          {dateKey === todayKey ? "Hoy" : "Agenda"}
        </p>
        <h1 className="text-2xl font-bold leading-tight md:text-3xl">{formatSpanishDate(dateKey)}</h1>
        {completed === null ? (
          <p className="text-lg font-medium text-stone-700 dark:text-stone-300">Cargando tareas…</p>
        ) : total > 0 ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-lg font-semibold">
                {doneCount}/{total} completadas
              </p>
              {doneCount === total ? (
                <p className="text-base font-semibold text-emerald-800 dark:text-emerald-300">
                  Todo listo
                </p>
              ) : null}
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={doneCount}
              aria-label="Progreso del día"
              className="h-3 overflow-hidden rounded-full bg-stone-300 dark:bg-stone-700"
            >
              <div
                className="h-full rounded-full bg-emerald-700 dark:bg-emerald-400"
                style={{ width: `${Math.round((doneCount / total) * 100)}%` }}
              />
            </div>
          </div>
        ) : null}
      </header>
      <ErrorNote message={error} />
      <HoursPanel
        uid={uid}
        dateKey={dateKey}
        todayKey={todayKey}
        allowClock={dateKey === todayKey}
      />
      {completed === null ? null : total === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-stone-400 px-4 py-8 text-center text-lg text-stone-800 dark:border-stone-500 dark:text-stone-200">
          Este día no tiene tareas.
        </p>
      ) : (
        GROUPS.map((group) => {
          const items = tasks.filter((task) => task.timeSlot === group.slot);
          if (items.length === 0) return null;
          return (
            <div key={group.label} className="flex flex-col gap-2">
              <h2 className="px-1 text-base font-bold text-stone-700 dark:text-stone-300">
                {group.label}
              </h2>
              <ul className="flex flex-col gap-2">
                {items
                  .slice()
                  .sort((a, b) => a.title.localeCompare(b.title, "es"))
                  .map((task) => {
                    const done = isDone(task.id);
                    const slot = timeSlotLabel(task.timeSlot);
                    return (
                      <li key={task.id}>
                        <button
                          type="button"
                          onClick={() => toggle(task)}
                          aria-pressed={done}
                          className="flex min-h-[4.75rem] w-full items-center gap-4 rounded-2xl border-2 border-stone-300 bg-white px-4 py-3 text-left active:bg-stone-100 dark:border-stone-600 dark:bg-stone-900 dark:active:bg-stone-800"
                        >
                          <span
                            className={`flex size-10 shrink-0 items-center justify-center rounded-xl border-2 ${
                              done
                                ? "border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-stone-950"
                                : "border-stone-900 bg-white dark:border-stone-100 dark:bg-stone-950"
                            }`}
                          >
                            {done ? <Check className="size-6" strokeWidth={3} /> : null}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span
                              className={`block text-lg font-semibold leading-snug ${
                                done
                                  ? "text-stone-500 line-through dark:text-stone-400"
                                  : "text-stone-950 dark:text-stone-50"
                              }`}
                            >
                              {task.title}
                            </span>
                            <span className="mt-0.5 block text-sm font-medium text-stone-600 dark:text-stone-300">
                              {slot ? `${slot} · ` : ""}
                              {describeSchedule(task)}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </div>
          );
        })
      )}
    </section>
  );
}
