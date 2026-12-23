"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { DayChecklist } from "@/components/DayChecklist";
import { ErrorNote } from "@/components/ErrorNote";
import { RemindersPanel } from "@/components/RemindersPanel";
import { WarningsPanel } from "@/components/WarningsPanel";
import { describeBuilding } from "@/lib/building";
import { formatSpanishDate, isDueOn, upcomingTaskDates } from "@/lib/dates";
import { firebaseErrorMessage } from "@/lib/errors";
import {
  subscribeBuilding,
  subscribeCompletionsForDates,
  subscribeMatters,
  subscribeRoutines,
} from "@/lib/tasks";
import type { BuildingConfig, Matter, Routine } from "@/lib/types";
import { useTodayKey } from "@/lib/useTodayKey";

export function TodayView({
  uid,
  onConfigureBuilding,
  onOpenMatters,
}: {
  uid: string;
  onConfigureBuilding: () => void;
  onOpenMatters: () => void;
}) {
  const todayKey = useTodayKey();
  const [openDate, setOpenDate] = useState<string | null>(null);
  const [routines, setRoutines] = useState<Routine[] | null>(null);
  const [completionState, setCompletionState] = useState<{
    key: string;
    byDate: Record<string, Set<string>>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [building, setBuilding] = useState<BuildingConfig | null | undefined>(undefined);
  const [pendingPackages, setPendingPackages] = useState(0);

  useEffect(() => {
    return subscribeBuilding(
      uid,
      (config) => setBuilding(config),
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setBuilding((current) => current ?? null);
      },
    );
  }, [uid]);

  useEffect(() => {
    return subscribeRoutines(
      uid,
      (next) => setRoutines(next),
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setRoutines((current) => current ?? []);
      },
    );
  }, [uid]);

  useEffect(() => {
    return subscribeMatters(
      uid,
      (matters: Matter[]) => {
        setPendingPackages(matters.filter((item) => item.status === "recibido").length);
      },
      () => setPendingPackages(0),
    );
  }, [uid]);

  const dates = useMemo(
    () => upcomingTaskDates(routines ?? [], todayKey),
    [routines, todayKey],
  );
  const dateKey = dates.join(",");

  useEffect(() => {
    if (!todayKey || routines === null || dates.length === 0) return;
    return subscribeCompletionsForDates(
      uid,
      dates,
      (byDate) => setCompletionState({ key: dates.join(","), byDate }),
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setCompletionState((current) =>
          current?.key === dates.join(",") ? current : { key: dates.join(","), byDate: {} },
        );
      },
    );
  }, [uid, todayKey, routines, dates]);

  const byDate = dates.length === 0 ? {} : completionState?.key === dateKey ? completionState.byDate : null;

  if (openDate && routines) {
    return (
      <DayChecklist
        uid={uid}
        dateKey={openDate}
        todayKey={todayKey}
        routines={routines}
        onBack={() => setOpenDate(null)}
      />
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
          Hoy
        </p>
        <h1 className="text-2xl font-bold leading-tight md:text-3xl" aria-busy={!todayKey}>
          {todayKey ? formatSpanishDate(todayKey) : "Cargando fecha…"}
        </h1>
      </header>
      {building === null ? (
        <button
          type="button"
          onClick={onConfigureBuilding}
          className="rounded-2xl border-2 border-emerald-700 bg-emerald-50 px-4 py-4 text-left dark:border-emerald-400 dark:bg-emerald-950"
        >
          <span className="block text-lg font-bold text-emerald-950 dark:text-emerald-50">
            Configura el condominio
          </span>
          <span className="mt-1 block text-base text-emerald-900 dark:text-emerald-100">
            Indica portales, si se usan letras o números, y si hay garaje.
          </span>
        </button>
      ) : building ? (
        <p className="text-base font-medium text-stone-700 dark:text-stone-300">
          {describeBuilding(building)}
        </p>
      ) : null}
      {todayKey ? <RemindersPanel uid={uid} dateKey={todayKey} todayKey={todayKey} /> : null}
      {pendingPackages > 0 ? (
        <button
          type="button"
          onClick={onOpenMatters}
          className="rounded-2xl border-2 border-amber-700 bg-amber-50 px-4 py-4 text-left dark:border-amber-300 dark:bg-amber-950"
        >
          <span className="block text-lg font-bold text-amber-950 dark:text-amber-50">
            {pendingPackages === 1
              ? "Hay 1 paquete en garita"
              : `Hay ${pendingPackages} paquetes en garita`}
          </span>
          <span className="mt-1 block text-base text-amber-900 dark:text-amber-100">
            Ábrelo en Asuntos para avisar o marcar la entrega.
          </span>
        </button>
      ) : null}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <WarningsPanel uid={uid} />
        <div className="flex flex-col gap-3">
          <div>
            <h2 className="text-lg font-bold">Días con tareas</h2>
            <p className="text-base text-stone-700 dark:text-stone-300">
              Entra en un día para ver el checklist.
            </p>
          </div>
          <ErrorNote message={error} />
          {routines === null || !todayKey ? (
            <p className="py-8 text-center text-lg font-medium text-stone-700 dark:text-stone-300">
              Cargando tareas…
            </p>
          ) : dates.length === 0 ? (
            <p className="rounded-2xl border-2 border-dashed border-stone-400 px-4 py-8 text-center text-lg text-stone-800 dark:border-stone-500 dark:text-stone-200">
              No hay tareas en los próximos días. Puedes crearlas en Mis Rutinas.
            </p>
          ) : (
            dates.map((date) => {
              const tasks = routines.filter((routine) => isDueOn(routine, date));
              const done = byDate?.[date]
                ? tasks.filter((task) => byDate[date].has(task.id)).length
                : null;
              const ready = done === tasks.length && tasks.length > 0;
              return (
                <button
                  key={date}
                  type="button"
                  onClick={() => setOpenDate(date)}
                  className={`flex min-h-[4.75rem] items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left ${
                    ready
                      ? "border-emerald-700 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950"
                      : "border-stone-300 bg-white active:bg-stone-100 dark:border-stone-600 dark:bg-stone-900 dark:active:bg-stone-800"
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-bold leading-snug">
                      {date === todayKey
                        ? `Hoy · ${formatSpanishDate(date)}`
                        : formatSpanishDate(date)}
                    </span>
                    <span className="mt-1 block text-base font-medium text-stone-700 dark:text-stone-300">
                      {done === null
                        ? `${tasks.length} ${tasks.length === 1 ? "tarea" : "tareas"}`
                        : ready
                          ? "Todo listo"
                          : `${done} de ${tasks.length} completadas`}
                    </span>
                  </span>
                  <ChevronRight className="size-6 shrink-0" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
