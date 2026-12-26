"use client";

import { useEffect, useMemo, useState } from "react";
import { ErrorNote } from "@/components/ErrorNote";
import {
  combineDateTime,
  formatShortDate,
  isDateKey,
  isTimeValue,
  toDateKey,
} from "@/lib/dates";
import { firebaseErrorMessage } from "@/lib/errors";
import { formatClock, formatDuration, spanLabel, spanMinutes } from "@/lib/hours";
import {
  clockIn,
  clockOut,
  deleteShift,
  saveShift,
  subscribeShifts,
} from "@/lib/tasks";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/lib/styles";
import type { WorkSpan } from "@/lib/types";

type Editor = {
  id: string | null;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
};

function emptyEditor(dateKey: string): Editor {
  return {
    id: null,
    startDate: dateKey,
    startTime: "",
    endDate: dateKey,
    endTime: "",
  };
}

function editorFromSpan(span: WorkSpan): Editor {
  return {
    id: span.id,
    startDate: toDateKey(new Date(span.startAt)),
    startTime: formatClock(span.startAt),
    endDate: span.endAt ? toDateKey(new Date(span.endAt)) : toDateKey(new Date()),
    endTime: span.endAt ? formatClock(span.endAt) : "",
  };
}

export function HoursPanel({
  uid,
  dateKey,
  todayKey,
  allowClock,
}: {
  uid: string;
  dateKey: string;
  todayKey: string;
  allowClock: boolean;
}) {
  const [spans, setSpans] = useState<WorkSpan[] | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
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

  const openSpan = spans?.find((span) => span.endAt === null) ?? null;

  useEffect(() => {
    if (!openSpan) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [openSpan]);

  const daySpans = useMemo(
    () => (spans ?? []).filter((span) => span.date === dateKey),
    [spans, dateKey],
  );
  const dayMinutes = daySpans.reduce((sum, span) => sum + spanMinutes(span, now), 0);
  const showOpenHere = Boolean(allowClock && openSpan && openSpan.date !== dateKey);

  async function run(action: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await action();
      setEditor(null);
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
    if (!editor) return;
    if (!isDateKey(editor.startDate) || !isTimeValue(editor.startTime)) {
      setError("Escribe la fecha y la hora de entrada.");
      return;
    }
    const startAt = combineDateTime(editor.startDate, editor.startTime);
    let endAt: number | null = null;
    if (editor.endTime || editor.endDate !== editor.startDate) {
      if (!isDateKey(editor.endDate) || !isTimeValue(editor.endTime)) {
        setError("Escribe la fecha y la hora de salida, o deja la salida vacía si sigues dentro.");
        return;
      }
      endAt = combineDateTime(editor.endDate, editor.endTime);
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
          {allowClock
            ? "Pulsa Entrar al llegar y Salir al irte."
            : "Horas de este día. Puedes corregirlas o añadir un tramo."}
        </p>
      </div>
      <ErrorNote message={error} />
      {spans === null ? (
        <p className="text-base font-medium text-stone-700 dark:text-stone-300">Cargando jornada…</p>
      ) : (
        <div className="flex flex-col gap-4 md:grid md:grid-cols-2 md:items-start md:gap-6">
          <div className="flex flex-col gap-3">
            {allowClock && openSpan ? (
              <div className="rounded-2xl border-2 border-emerald-700 bg-emerald-50 px-4 py-4 dark:border-emerald-400 dark:bg-emerald-950">
                <p className="text-lg font-bold text-emerald-950 dark:text-emerald-50">
                  Dentro desde las {formatClock(openSpan.startAt)}
                </p>
                <p className="mt-1 text-base font-medium text-emerald-900 dark:text-emerald-100">
                  {openSpan.date === todayKey
                    ? `Llevas ${formatDuration(spanMinutes(openSpan, now))}`
                    : `Entraste el ${formatShortDate(openSpan.date)} · llevas ${formatDuration(spanMinutes(openSpan, now))}`}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(() => clockOut(uid, openSpan))}
                  className={`${primaryButtonClass} mt-3`}
                >
                  {busy ? "Guardando…" : "Salir"}
                </button>
              </div>
            ) : null}
            {allowClock && !openSpan ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => clockIn(uid))}
                className={primaryButtonClass}
              >
                {busy ? "Guardando…" : "Entrar"}
              </button>
            ) : null}
            {dayMinutes > 0 ? (
              <p className="text-lg font-semibold text-stone-900 dark:text-stone-50">
                Este día: {formatDuration(dayMinutes)}
              </p>
            ) : (
              <p className="text-base text-stone-700 dark:text-stone-300">
                Todavía no hay horas apuntadas este día.
              </p>
            )}
            {showOpenHere && openSpan ? (
              <p className="text-base text-stone-700 dark:text-stone-300">
                Hay una jornada abierta desde el {formatShortDate(openSpan.date)}.
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-3">
            {daySpans.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {daySpans.map((span) => (
                  <li
                    key={span.id}
                    className="rounded-2xl border-2 border-stone-300 bg-stone-50 px-4 py-3 dark:border-stone-600 dark:bg-stone-950"
                  >
                    <p className="text-lg font-semibold">{spanLabel(span)}</p>
                    <p className="text-base text-stone-700 dark:text-stone-300">
                      {formatDuration(spanMinutes(span, now))}
                    </p>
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
            {editor ? (
              <form
                className="flex flex-col gap-3 rounded-2xl border-2 border-stone-300 bg-stone-50 p-4 dark:border-stone-600 dark:bg-stone-950"
                onSubmit={(event) => {
                  event.preventDefault();
                  saveEditor();
                }}
              >
                <p className="text-lg font-bold">{editor.id ? "Corregir jornada" : "Añadir jornada"}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-2 text-base font-semibold">
                    Fecha de entrada
                    <input
                      type="date"
                      value={editor.startDate}
                      onChange={(event) => setEditor({ ...editor, startDate: event.target.value })}
                      className={`${inputClass} h-14`}
                    />
                  </label>
                  <label className="flex flex-col gap-2 text-base font-semibold">
                    Hora de entrada
                    <input
                      type="time"
                      value={editor.startTime}
                      onChange={(event) => setEditor({ ...editor, startTime: event.target.value })}
                      className={`${inputClass} h-14`}
                    />
                  </label>
                  <label className="flex flex-col gap-2 text-base font-semibold">
                    Fecha de salida
                    <input
                      type="date"
                      value={editor.endDate}
                      onChange={(event) => setEditor({ ...editor, endDate: event.target.value })}
                      className={`${inputClass} h-14`}
                    />
                  </label>
                  <label className="flex flex-col gap-2 text-base font-semibold">
                    Hora de salida
                    <input
                      type="time"
                      value={editor.endTime}
                      onChange={(event) => setEditor({ ...editor, endTime: event.target.value })}
                      className={`${inputClass} h-14`}
                    />
                  </label>
                </div>
                <p className="text-base text-stone-700 dark:text-stone-300">
                  Si sigues dentro, deja la hora de salida vacía.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="submit" disabled={busy} className={primaryButtonClass}>
                    {busy ? "Guardando…" : "Guardar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditor(null)}
                    className={secondaryButtonClass}
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setEditor(emptyEditor(dateKey));
                }}
                className={`${secondaryButtonClass} w-full`}
              >
                Añadir jornada
              </button>
            )}
          </div>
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
