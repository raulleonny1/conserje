"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { ErrorNote } from "@/components/ErrorNote";
import { WarningsPanel } from "@/components/WarningsPanel";
import { describeSchedule, formatSpanishDate, isDueOn, timeSlotLabel } from "@/lib/dates";
import { firebaseErrorMessage } from "@/lib/errors";
import { setTaskCompleted, subscribeCompletions, subscribeRoutines } from "@/lib/tasks";
import type { Routine, TimeSlot } from "@/lib/types";
import { useTodayKey } from "@/lib/useTodayKey";

const GROUPS: { slot: TimeSlot | null; label: string }[] = [
  { slot: "manana", label: "Mañana" },
  { slot: "tarde", label: "Tarde" },
  { slot: null, label: "Sin franja" },
];

export function TodayView({ uid }: { uid: string }) {
  const dateKey = useTodayKey();
  const [routines, setRoutines] = useState<Routine[] | null>(null);
  const [completed, setCompleted] = useState<Set<string> | null>(null);
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(new Set<string>());

  useEffect(() => {
    return subscribeRoutines(
      uid,
      (next) => {
        setRoutines(next);
      },
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setRoutines((current) => current ?? []);
      },
    );
  }, [uid]);

  useEffect(() => {
    if (!dateKey) return;
    return subscribeCompletions(
      uid,
      dateKey,
      (ids) => {
        setCompleted(ids);
        setOverrides((current) => {
          let changed = false;
          const next = { ...current };
          for (const [id, value] of Object.entries(current)) {
            if (ids.has(id) === value) {
              delete next[id];
              changed = true;
            }
          }
          return changed ? next : current;
        });
      },
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setCompleted((current) => current ?? new Set());
      },
    );
  }, [uid, dateKey]);

  function isDone(id: string) {
    if (Object.prototype.hasOwnProperty.call(overrides, id)) return overrides[id];
    return completed?.has(id) ?? false;
  }

  async function toggle(task: Routine) {
    if (!dateKey || saving.current.has(task.id)) return;
    const next = !isDone(task.id);
    saving.current.add(task.id);
    setOverrides((current) => ({ ...current, [task.id]: next }));
    setError(null);
    try {
      await setTaskCompleted(uid, task.id, dateKey, next);
    } catch (caught) {
      setOverrides((current) => {
        const copy = { ...current };
        delete copy[task.id];
        return copy;
      });
      setError(firebaseErrorMessage(caught));
    } finally {
      saving.current.delete(task.id);
    }
  }

  const tasks = (routines ?? []).filter((routine) => dateKey && isDueOn(routine, dateKey));
  const doneCount = tasks.filter((task) => isDone(task.id)).length;
  const total = tasks.length;
  const loading = routines === null || completed === null || !dateKey;

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
          Hoy
        </p>
        <h1 className="text-3xl font-bold leading-tight" aria-busy={!dateKey}>
          {dateKey ? formatSpanishDate(dateKey) : "Cargando fecha…"}
        </h1>
        {total > 0 ? (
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
              aria-label="Progreso de hoy"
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
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <WarningsPanel uid={uid} />
        <div className="flex flex-col gap-4">
          <ErrorNote message={error} />
          {loading ? (
            <p className="py-8 text-center text-lg font-medium text-stone-700 dark:text-stone-300">
              Cargando tareas…
            </p>
          ) : total === 0 ? (
            <p className="rounded-2xl border-2 border-dashed border-stone-400 px-4 py-8 text-center text-lg text-stone-800 dark:border-stone-500 dark:text-stone-200">
              Hoy no tienes tareas. Puedes crearlas en Mis Rutinas.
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
        </div>
      </div>
    </section>
  );
}
