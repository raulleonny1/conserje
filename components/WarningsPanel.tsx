"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2, TriangleAlert } from "lucide-react";
import { ErrorNote } from "@/components/ErrorNote";
import { firebaseErrorMessage } from "@/lib/errors";
import { addWarning, deleteWarning, subscribeWarnings } from "@/lib/tasks";
import { inputClass, secondaryButtonClass } from "@/lib/styles";
import type { Warning } from "@/lib/types";

export function WarningsPanel({ uid }: { uid: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [warnings, setWarnings] = useState<Warning[] | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    return subscribeWarnings(
      uid,
      (next) => setWarnings(next),
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setWarnings((current) => current ?? []);
      },
    );
  }, [uid]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = (draft || inputRef.current?.value || "").trim();
    if (!text) {
      setError("Escribe una advertencia.");
      return;
    }
    setError(null);
    setDraft("");
    setBusy(true);
    try {
      await addWarning(uid, text);
    } catch (caught) {
      setDraft(text);
      setError(
        caught instanceof Error && !("code" in caught)
          ? caught.message
          : firebaseErrorMessage(caught),
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove(warning: Warning) {
    setError(null);
    setBusy(true);
    try {
      await deleteWarning(uid, warning);
      setConfirmId(null);
    } catch (caught) {
      setError(firebaseErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Advertencias">
      <div>
        <h2 className="text-lg font-bold">Advertencias</h2>
        <p className="text-base text-stone-700 dark:text-stone-300">
          Las verás cada día, hasta que las elimines.
        </p>
      </div>
      <ErrorNote message={error} />
      {warnings === null ? (
        <p className="text-base font-medium text-stone-700 dark:text-stone-300">
          Cargando advertencias…
        </p>
      ) : warnings.length === 0 ? null : (
        <ul className="flex flex-col gap-2">
          {warnings.map((warning) => (
            <li
              key={warning.id}
              className="rounded-2xl border-2 border-amber-700 bg-amber-50 px-4 py-3 dark:border-amber-300 dark:bg-amber-950"
            >
              <p className="flex items-start gap-3 text-lg font-semibold leading-snug text-amber-950 dark:text-amber-50">
                <TriangleAlert className="mt-0.5 size-6 shrink-0" aria-hidden="true" />
                <span>{warning.text}</span>
              </p>
              {confirmId === warning.id ? (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => remove(warning)}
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
                <button
                  type="button"
                  onClick={() => setConfirmId(warning.id)}
                  className={`${secondaryButtonClass} mt-3 w-full`}
                >
                  <Trash2 className="size-5" />
                  Eliminar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={onSubmit} className="flex flex-col gap-2">
        <label className="flex flex-col gap-2 text-base font-semibold">
          Nueva advertencia
          <input
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className={`${inputClass} h-14`}
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="flex h-14 w-full items-center justify-center rounded-2xl bg-amber-700 text-lg font-semibold text-white active:bg-amber-800 disabled:opacity-50 dark:bg-amber-300 dark:text-stone-950 dark:active:bg-amber-200"
        >
          {busy ? "Guardando…" : "Añadir advertencia"}
        </button>
      </form>
    </section>
  );
}
