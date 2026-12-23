"use client";

import { useEffect, useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { ErrorNote } from "@/components/ErrorNote";
import { firebaseErrorMessage } from "@/lib/errors";
import {
  addIncident,
  deleteIncident,
  setIncidentResolved,
  subscribeIncidents,
} from "@/lib/tasks";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/lib/styles";
import type { Incident } from "@/lib/types";

export function IncidentsView({ uid }: { uid: string }) {
  const [incidents, setIncidents] = useState<Incident[] | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    return subscribeIncidents(
      uid,
      (next) => setIncidents(next),
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setIncidents((current) => current ?? []);
      },
    );
  }, [uid]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) {
      setError("Escribe un aviso.");
      return;
    }
    setError(null);
    setDraft("");
    setBusy(true);
    try {
      await addIncident(uid, text);
    } catch (caught) {
      setDraft(text);
      setError(firebaseErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function toggleResolved(incident: Incident) {
    setError(null);
    setBusy(true);
    try {
      await setIncidentResolved(uid, incident.id, !incident.resolved);
    } catch (caught) {
      setError(firebaseErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setError(null);
    setBusy(true);
    try {
      await deleteIncident(uid, id);
      setConfirmId(null);
    } catch (caught) {
      setError(firebaseErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <header>
        <h1 className="text-3xl font-bold">Incidencias</h1>
        <p className="mt-1 text-base text-stone-700 dark:text-stone-300">
          Avisos del día para no olvidarlos.
        </p>
      </header>
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <ErrorNote message={error} />
        <label className="flex flex-col gap-2 text-base font-semibold">
          Nuevo aviso
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Bombilla fundida en el 2ºA"
            className={`${inputClass} h-14`}
          />
        </label>
        <button type="submit" disabled={busy} className={primaryButtonClass}>
          Apuntar
        </button>
      </form>
      {incidents === null ? (
        <p className="py-6 text-center text-lg text-stone-700 dark:text-stone-300">
          Cargando avisos…
        </p>
      ) : incidents.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-stone-400 px-4 py-8 text-center text-lg text-stone-800 dark:border-stone-500 dark:text-stone-200">
          No hay avisos apuntados.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {incidents.map((incident) => (
            <li
              key={incident.id}
              className="rounded-2xl border-2 border-stone-300 bg-white p-4 dark:border-stone-600 dark:bg-stone-900"
            >
              <p
                className={`text-lg font-semibold leading-snug ${
                  incident.resolved
                    ? "text-stone-500 line-through dark:text-stone-400"
                    : "text-stone-950 dark:text-stone-50"
                }`}
              >
                {incident.text}
              </p>
              {confirmId === incident.id ? (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => remove(incident.id)}
                    className="h-12 rounded-2xl bg-red-700 text-base font-semibold text-white active:bg-red-800 disabled:opacity-50"
                  >
                    Borrar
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
                    disabled={busy}
                    onClick={() => toggleResolved(incident)}
                    className={secondaryButtonClass}
                  >
                    <Check className="size-5" />
                    {incident.resolved ? "Reabrir" : "Resuelta"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmId(incident.id)}
                    className={secondaryButtonClass}
                  >
                    <Trash2 className="size-5" />
                    Borrar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      </div>
    </section>
  );
}
