"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DatePartsField,
  dateKeyFromParts,
  partsFromDateKey,
} from "@/components/DatePartsField";
import { ErrorNote } from "@/components/ErrorNote";
import { addDays, combineDateTime, formatShortDate, isDateKey } from "@/lib/dates";
import { firebaseErrorMessage } from "@/lib/errors";
import { formatClock, formatDuration, spanLabel, spanMinutes } from "@/lib/hours";
import { deleteShift, saveShift, subscribeShifts } from "@/lib/tasks";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/lib/styles";
import type { WorkSpan } from "@/lib/types";

type Editor = {
  id: string | null;
  startDay: string;
  startMonth: string;
  startYear: string;
  startHour: string;
  startMinute: string;
  endDay: string;
  endMonth: string;
  endYear: string;
  endHour: string;
  endMinute: string;
};

function digits(value: string, max: number) {
  return value.replace(/\D/g, "").slice(0, max);
}

function emptyEditor(dateKey: string): Editor {
  const parts = partsFromDateKey(dateKey);
  return {
    id: null,
    startDay: parts.day,
    startMonth: parts.month,
    startYear: parts.year,
    startHour: "",
    startMinute: "",
    endDay: parts.day,
    endMonth: parts.month,
    endYear: parts.year,
    endHour: "",
    endMinute: "",
  };
}

function editorFromSpan(span: WorkSpan): Editor {
  const start = partsFromDateKey(toDateKeySafe(span.startAt));
  const endStamp = span.endAt ?? span.startAt;
  const end = partsFromDateKey(toDateKeySafe(endStamp));
  return {
    id: span.id,
    startDay: start.day,
    startMonth: start.month,
    startYear: start.year,
    startHour: String(new Date(span.startAt).getHours()),
    startMinute: String(new Date(span.startAt).getMinutes()).padStart(2, "0"),
    endDay: end.day,
    endMonth: end.month,
    endYear: end.year,
    endHour: span.endAt === null ? "" : String(new Date(span.endAt).getHours()),
    endMinute: span.endAt === null ? "" : String(new Date(span.endAt).getMinutes()).padStart(2, "0"),
  };
}

function toDateKeySafe(timestamp: number) {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function clockFromParts(hour: string, minute: string): string | null {
  if (!hour) return null;
  const hours = Number(hour);
  const minutes = minute.length === 0 ? 0 : Number(minute);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function HoursPanel({ uid, dateKey }: { uid: string; dateKey: string }) {
  const [spans, setSpans] = useState<WorkSpan[] | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<Editor>(() => emptyEditor(dateKey));
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    return subscribeShifts(
      uid,
      (next) => setSpans(next),
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setSpans((current) => current ?? []);
      },
    );
  }, [uid]);

  useEffect(() => {
    if (!spans?.some((span) => span.endAt === null)) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [spans]);

  const daySpans = useMemo(
    () => (spans ?? []).filter((span) => span.date === dateKey),
    [spans, dateKey],
  );
  const dayMinutes = daySpans.reduce((sum, span) => sum + spanMinutes(span, now), 0);

  async function run(action: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await action();
      setEditor(emptyEditor(dateKey));
      setConfirmId(null);
      setNow(Date.now());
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

  function saveEditor() {
    const startDate = dateKeyFromParts(editor.startDay, editor.startMonth, editor.startYear);
    const startTime = clockFromParts(editor.startHour, editor.startMinute);
    if (!startDate || !isDateKey(startDate) || !startTime) {
      setError("Escribe la fecha y la hora de entrada.");
      return;
    }
    const endDate = dateKeyFromParts(editor.endDay, editor.endMonth, editor.endYear);
    const endTime = clockFromParts(editor.endHour, editor.endMinute);
    if (!endDate || !isDateKey(endDate) || !endTime) {
      setError("Escribe la fecha y la hora de salida.");
      return;
    }
    const startAt = combineDateTime(startDate, startTime);
    let endAt = combineDateTime(endDate, endTime);
    if (endAt <= startAt && endDate === startDate) {
      endAt = combineDateTime(addDays(endDate, 1), endTime);
    }
    void run(() => saveShift(uid, { startAt, endAt }, editor.id ?? undefined));
  }

  return (
    <section
      className="flex flex-col gap-3 rounded-2xl border-2 border-stone-300 bg-white p-4 dark:border-stone-600 dark:bg-stone-900 md:p-5"
      aria-label="Jornada"
    >
      <div>
        <h2 className="text-xl font-bold md:text-2xl">Jornada</h2>
        <p className="mt-1 text-base text-stone-700 dark:text-stone-300">
          Escribe la hora de entrada y la de salida. Si ese día trabajas en dos tramos, guarda el
          primero y luego escribe el segundo.
        </p>
      </div>
      <ErrorNote message={error} />
      {spans === null ? (
        <p className="text-base font-medium text-stone-700 dark:text-stone-300">Cargando jornada…</p>
      ) : (
        <div className="flex flex-col gap-4">
          <form
            className="flex flex-col gap-3 rounded-2xl border-2 border-stone-300 bg-stone-50 p-4 dark:border-stone-600 dark:bg-stone-950"
            onSubmit={(event) => {
              event.preventDefault();
              saveEditor();
            }}
          >
            <p className="text-lg font-bold">{editor.id ? "Corregir horas" : "Escribir horas"}</p>
            <div className="flex flex-col gap-2">
              <p className="text-base font-semibold">Entrada</p>
              <DatePartsField
                day={editor.startDay}
                month={editor.startMonth}
                year={editor.startYear}
                onDay={(value) => setEditor({ ...editor, startDay: value })}
                onMonth={(value) => setEditor({ ...editor, startMonth: value })}
                onYear={(value) => setEditor({ ...editor, startYear: value })}
              />
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-sm font-semibold">
                  Hora
                  <input
                    inputMode="numeric"
                    autoComplete="off"
                    value={editor.startHour}
                    onChange={(event) =>
                      setEditor({ ...editor, startHour: digits(event.target.value, 2) })
                    }
                    placeholder="8"
                    aria-label="Hora de entrada"
                    className={`${inputClass} h-14 text-center`}
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm font-semibold">
                  Minutos
                  <input
                    inputMode="numeric"
                    autoComplete="off"
                    value={editor.startMinute}
                    onChange={(event) =>
                      setEditor({ ...editor, startMinute: digits(event.target.value, 2) })
                    }
                    placeholder="00"
                    aria-label="Minutos de entrada"
                    className={`${inputClass} h-14 text-center`}
                  />
                </label>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <p className="text-base font-semibold">Salida</p>
              <DatePartsField
                day={editor.endDay}
                month={editor.endMonth}
                year={editor.endYear}
                onDay={(value) => setEditor({ ...editor, endDay: value })}
                onMonth={(value) => setEditor({ ...editor, endMonth: value })}
                onYear={(value) => setEditor({ ...editor, endYear: value })}
              />
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-sm font-semibold">
                  Hora
                  <input
                    inputMode="numeric"
                    autoComplete="off"
                    value={editor.endHour}
                    onChange={(event) =>
                      setEditor({ ...editor, endHour: digits(event.target.value, 2) })
                    }
                    placeholder="16"
                    aria-label="Hora de salida"
                    className={`${inputClass} h-14 text-center`}
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm font-semibold">
                  Minutos
                  <input
                    inputMode="numeric"
                    autoComplete="off"
                    value={editor.endMinute}
                    onChange={(event) =>
                      setEditor({ ...editor, endMinute: digits(event.target.value, 2) })
                    }
                    placeholder="00"
                    aria-label="Minutos de salida"
                    className={`${inputClass} h-14 text-center`}
                  />
                </label>
              </div>
            </div>
            <p className="text-base text-stone-700 dark:text-stone-300">
              Si sales después de medianoche, pon la fecha del día siguiente.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button type="submit" disabled={busy} className={primaryButtonClass}>
                {busy ? "Guardando…" : "Guardar horas"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setEditor(emptyEditor(dateKey));
                }}
                className={secondaryButtonClass}
              >
                Limpiar
              </button>
            </div>
          </form>
          {dayMinutes > 0 ? (
            <p className="text-lg font-semibold text-stone-900 dark:text-stone-50">
              Este día: {formatDuration(dayMinutes)}
            </p>
          ) : (
            <p className="text-base text-stone-700 dark:text-stone-300">
              Todavía no hay horas apuntadas este día.
            </p>
          )}
          {daySpans.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {daySpans.map((span) => (
                <li
                  key={span.id}
                  className="rounded-2xl border-2 border-stone-300 bg-stone-50 px-4 py-3 dark:border-stone-600 dark:bg-stone-950"
                >
                  <p className="text-lg font-semibold">{spanLabel(span)}</p>
                  <p className="text-base text-stone-700 dark:text-stone-300">
                    {span.endAt === null
                      ? `Entrada a las ${formatClock(span.startAt)} · falta la salida`
                      : formatDuration(spanMinutes(span, now))}
                  </p>
                  {span.date !== dateKey ? (
                    <p className="text-sm text-stone-700 dark:text-stone-300">
                      Entrada el {formatShortDate(span.date)}
                    </p>
                  ) : null}
                  {confirmId === span.id ? (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => run(() => deleteShift(uid, span))}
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
                        onClick={() => {
                          setError(null);
                          setConfirmId(null);
                          setEditor(editorFromSpan(span));
                        }}
                        className={secondaryButtonClass}
                      >
                        Corregir
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmId(span.id)}
                        className={secondaryButtonClass}
                      >
                        Eliminar
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </section>
  );
}

export function useShiftMinutes(uid: string) {
  const [spans, setSpans] = useState<WorkSpan[] | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    return subscribeShifts(uid, setSpans, () => setSpans((current) => current ?? []));
  }, [uid]);

  useEffect(() => {
    if (!spans?.some((span) => span.endAt === null)) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [spans]);

  return { spans, now };
}
