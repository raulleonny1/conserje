"use client";

import { useEffect, useRef, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import {
  DatePartsField,
  dateKeyFromParts,
  partsFromDateKey,
} from "@/components/DatePartsField";
import { ErrorNote } from "@/components/ErrorNote";
import {
  addDays,
  describeSchedule,
  formatSpanishDate,
  timeSlotLabel,
  toDateKey,
} from "@/lib/dates";
import { useTodayKey } from "@/lib/useTodayKey";
import { firebaseErrorMessage } from "@/lib/errors";
import { deleteRoutine, saveRoutine, subscribeRoutines } from "@/lib/tasks";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/lib/styles";
import { ALL_DAYS, WEEKDAYS, type Routine, type TimeSlot } from "@/lib/types";

const EMPTY_DAYS: number[] = [];

export function RoutinesView({ uid }: { uid: string }) {
  const todayKey = useTodayKey();
  const [routines, setRoutines] = useState<Routine[] | null>(null);
  const [title, setTitle] = useState("");
  const [timeSlot, setTimeSlot] = useState<TimeSlot | null>(null);
  const [days, setDays] = useState<number[]>(EMPTY_DAYS);
  const [oneTimeDate, setOneTimeDate] = useState<string | null>(null);
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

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

  function resetForm() {
    setTitle("");
    setTimeSlot(null);
    setDays(EMPTY_DAYS);
    setOneTimeDate(null);
    setDay("");
    setMonth("");
    setYear("");
    setEditingId(null);
  }

  function chooseDate(next: string) {
    const parts = partsFromDateKey(next);
    setDays(EMPTY_DAYS);
    setOneTimeDate(next);
    setDay(parts.day);
    setMonth(parts.month);
    setYear(parts.year);
  }

  function startEdit(routine: Routine) {
    setEditingId(routine.id);
    setTitle(routine.title);
    setTimeSlot(routine.timeSlot);
    setDays(routine.oneTimeDate ? EMPTY_DAYS : routine.days);
    setOneTimeDate(routine.oneTimeDate);
    if (routine.oneTimeDate) {
      const parts = partsFromDateKey(routine.oneTimeDate);
      setDay(parts.day);
      setMonth(parts.month);
      setYear(parts.year);
    } else {
      setDay("");
      setMonth("");
      setYear("");
    }
    setError(null);
    setConfirmId(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError("Escribe un título.");
      return;
    }
    const pickedDate = oneTimeDate ? dateKeyFromParts(day, month, year) : null;
    if (oneTimeDate && !pickedDate) {
      setError("Escribe un día, un mes y un año válidos.");
      return;
    }
    if (pickedDate && todayKey && pickedDate < todayKey && pickedDate !== oneTimeDate) {
      setError("Elige hoy o una fecha posterior.");
      return;
    }
    if (!oneTimeDate && days.length === 0) {
      setError("Elige al menos un día, todos los días o una fecha.");
      return;
    }
    setBusy(true);
    try {
      await saveRoutine(
        uid,
        { title, timeSlot, days, oneTimeDate: pickedDate },
        editingId ?? undefined,
      );
      resetForm();
    } catch (caught) {
      setError(
        caught instanceof Error && !("code" in caught)
          ? caught.message
          : firebaseErrorMessage(caught),
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove(routine: Routine) {
    setError(null);
    setBusy(true);
    try {
      await deleteRoutine(uid, routine);
      if (editingId === routine.id) resetForm();
      setConfirmId(null);
    } catch (caught) {
      setError(firebaseErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  const allSelected = days.length === 7;

  return (
    <section className="flex flex-col gap-5">
      <header>
        <h1 className="text-3xl font-bold">Mis Rutinas</h1>
        <p className="mt-1 text-base text-stone-700 dark:text-stone-300">
          Define qué hay que hacer y qué días.
        </p>
      </header>
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8">
      <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-4">
        <ErrorNote message={error} />
        <label className="flex flex-col gap-2 text-base font-semibold">
          Título de la tarea
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Sacar cubos de basura orgánica"
            className={`${inputClass} h-14`}
          />
        </label>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-base font-semibold">Franja horaria (opcional)</legend>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: null, label: "Sin franja" },
                { id: "manana" as const, label: "Mañana" },
                { id: "tarde" as const, label: "Tarde" },
              ] as const
            ).map((option) => {
              const active = timeSlot === option.id;
              return (
                <button
                  key={option.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTimeSlot(option.id)}
                  className={`h-12 rounded-2xl border-2 text-base font-semibold ${
                    active
                      ? "border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-stone-950"
                      : "border-stone-400 bg-white text-stone-950 dark:border-stone-500 dark:bg-stone-900 dark:text-stone-50"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-base font-semibold">Días</legend>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((item) => {
              const active = !oneTimeDate && days.includes(item.day);
              return (
                <button
                  key={item.day}
                  type="button"
                  aria-pressed={active}
                  aria-label={item.name}
                  onClick={() => {
                    setOneTimeDate(null);
                    setDays((current) =>
                      current.includes(item.day)
                        ? current.filter((day) => day !== item.day)
                        : [...current, item.day],
                    );
                  }}
                  className={`h-12 rounded-xl border-2 text-base font-bold ${
                    active
                      ? "border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-stone-950"
                      : "border-stone-400 bg-white text-stone-950 dark:border-stone-500 dark:bg-stone-900 dark:text-stone-50"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-pressed={allSelected}
            onClick={() => {
              setOneTimeDate(null);
              setDays(ALL_DAYS);
            }}
            className={`${secondaryButtonClass} w-full ${
              allSelected ? "border-emerald-700 text-emerald-800 dark:border-emerald-400 dark:text-emerald-300" : ""
            }`}
          >
            Todos los días
          </button>
          <button
            type="button"
            aria-pressed={oneTimeDate !== null}
            onClick={() => {
              if (oneTimeDate) return;
              chooseDate(todayKey || toDateKey(new Date()));
            }}
            className={`${secondaryButtonClass} w-full ${
              oneTimeDate ? "border-emerald-700 text-emerald-800 dark:border-emerald-400 dark:text-emerald-300" : ""
            }`}
          >
            Un día concreto
          </button>
          {oneTimeDate ? (
            <div className="flex flex-col gap-2 rounded-2xl border-2 border-stone-300 bg-white p-3 dark:border-stone-600 dark:bg-stone-900">
              <div className="flex flex-col gap-2">
                <p className="text-base font-semibold">Fecha de la tarea</p>
                <DatePartsField
                  day={day}
                  month={month}
                  year={year}
                  onDay={setDay}
                  onMonth={setMonth}
                  onYear={setYear}
                />
              </div>
              {dateKeyFromParts(day, month, year) ? (
                <p className="text-base font-medium text-stone-700 dark:text-stone-300">
                  {formatSpanishDate(dateKeyFromParts(day, month, year) ?? "")}
                </p>
              ) : (
                <p className="text-base font-medium text-stone-700 dark:text-stone-300">
                  Escribe el día, por ejemplo 28.
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => chooseDate(todayKey || toDateKey(new Date()))}
                  className={secondaryButtonClass}
                >
                  Hoy
                </button>
                <button
                  type="button"
                  onClick={() => chooseDate(addDays(todayKey || toDateKey(new Date()), 1))}
                  className={secondaryButtonClass}
                >
                  Mañana
                </button>
              </div>
            </div>
          ) : null}
        </fieldset>
        <button type="submit" disabled={busy} className={primaryButtonClass}>
          {busy ? "Guardando…" : editingId ? "Guardar cambios" : "Guardar tarea"}
        </button>
        {editingId ? (
          <button type="button" onClick={resetForm} className={`${secondaryButtonClass} w-full`}>
            Cancelar edición
          </button>
        ) : null}
      </form>
      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">Tareas creadas</h2>
        {routines === null ? (
          <p className="py-6 text-center text-lg text-stone-700 dark:text-stone-300">
            Cargando rutinas…
          </p>
        ) : routines.length === 0 ? (
          <p className="rounded-2xl border-2 border-dashed border-stone-400 px-4 py-8 text-center text-lg text-stone-800 dark:border-stone-500 dark:text-stone-200">
            Aún no hay rutinas.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {routines.map((routine) => {
              const slot = timeSlotLabel(routine.timeSlot);
              return (
                <li
                  key={routine.id}
                  className={`rounded-2xl border-2 bg-white p-4 dark:bg-stone-900 ${
                    editingId === routine.id
                      ? "border-emerald-700 dark:border-emerald-400"
                      : "border-stone-300 dark:border-stone-600"
                  }`}
                >
                  <p className="text-lg font-semibold leading-snug">{routine.title}</p>
                  <p className="mt-1 text-base text-stone-700 dark:text-stone-300">
                    {slot ? `${slot} · ` : ""}
                    {describeSchedule(routine)}
                  </p>
                  {confirmId === routine.id ? (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => remove(routine)}
                        className="h-12 rounded-2xl bg-red-700 text-base font-semibold text-white active:bg-red-800 disabled:opacity-50"
                      >
                        Eliminar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmId(null)}
                        className={secondaryButtonClass}
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(routine)}
                        className={secondaryButtonClass}
                      >
                        <Pencil className="size-5" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmId(routine.id)}
                        className={secondaryButtonClass}
                      >
                        <Trash2 className="size-5" />
                        Eliminar
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      </div>
    </section>
  );
}
