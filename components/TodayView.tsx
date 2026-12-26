"use client";

import { useEffect, useState } from "react";
import { DayChecklist } from "@/components/DayChecklist";
import { ErrorNote } from "@/components/ErrorNote";
import { HoursPanel, useShiftMinutes } from "@/components/HoursPanel";
import { RemindersPanel } from "@/components/RemindersPanel";
import { TaskCalendar } from "@/components/TaskCalendar";
import { WarningsPanel } from "@/components/WarningsPanel";
import { buildingPlace, describeBuilding } from "@/lib/building";
import { calendarRange, formatSpanishDate, monthKeyFromDateKey } from "@/lib/dates";
import { firebaseErrorMessage } from "@/lib/errors";
import { minutesByDate } from "@/lib/hours";
import {
  subscribeBuilding,
  subscribeCompletionsInRange,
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
  const [monthOverride, setMonthOverride] = useState<string | null>(null);
  const [routines, setRoutines] = useState<Routine[] | null>(null);
  const [completionState, setCompletionState] = useState<{
    key: string;
    byDate: Record<string, Set<string>>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [building, setBuilding] = useState<BuildingConfig | null | undefined>(undefined);
  const [pendingPackages, setPendingPackages] = useState(0);
  const shifts = useShiftMinutes(uid);
  const shiftMinutes = shifts.spans ? minutesByDate(shifts.spans, shifts.now) : null;

  const monthKey = monthOverride ?? (todayKey ? monthKeyFromDateKey(todayKey) : "");
  const range = monthKey ? calendarRange(monthKey) : null;
  const rangeStart = range?.start ?? "";
  const rangeEnd = range?.end ?? "";
  const rangeKey = rangeStart && rangeEnd ? `${rangeStart}:${rangeEnd}` : "";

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

  useEffect(() => {
    if (!rangeStart || !rangeEnd) return;
    return subscribeCompletionsInRange(
      uid,
      rangeStart,
      rangeEnd,
      (byDate) => setCompletionState({ key: `${rangeStart}:${rangeEnd}`, byDate }),
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setCompletionState((current) =>
          current?.key === `${rangeStart}:${rangeEnd}`
            ? current
            : { key: `${rangeStart}:${rangeEnd}`, byDate: {} },
        );
      },
    );
  }, [uid, rangeStart, rangeEnd]);

  const byDate = completionState?.key === rangeKey ? completionState.byDate : null;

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
            Indica la dirección, el nombre si lo tiene, y cómo está compuesto.
          </span>
        </button>
      ) : building ? (
        <div className="flex flex-col gap-1">
          {buildingPlace(building) ? (
            <p className="text-lg font-bold leading-snug">{buildingPlace(building)}</p>
          ) : null}
          <p className="text-base font-medium text-stone-700 dark:text-stone-300">
            {describeBuilding(building)}
          </p>
        </div>
      ) : null}
      {todayKey ? (
        <HoursPanel uid={uid} dateKey={todayKey} todayKey={todayKey} allowClock />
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
          <h2 className="text-lg font-bold">Calendario</h2>
          <ErrorNote message={error} />
          {!todayKey || !monthKey ? (
            <p className="py-8 text-center text-lg font-medium text-stone-700 dark:text-stone-300">
              Cargando calendario…
            </p>
          ) : (
            <TaskCalendar
              monthKey={monthKey}
              todayKey={todayKey}
              routines={routines}
              byDate={byDate}
              minutesByDate={shiftMinutes}
              onMonthChange={(next) =>
                setMonthOverride(next === monthKeyFromDateKey(todayKey) ? null : next)
              }
              onSelectDate={setOpenDate}
            />
          )}
        </div>
      </div>
    </section>
  );
}
