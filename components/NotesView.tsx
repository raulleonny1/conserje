"use client";

import { useEffect, useState } from "react";
import { ErrorNote } from "@/components/ErrorNote";
import { formatShortDate } from "@/lib/dates";
import { firebaseErrorMessage } from "@/lib/errors";
import { addNote, deleteNote, subscribeNotes } from "@/lib/tasks";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/lib/styles";
import type { Note } from "@/lib/types";
import { useTodayKey } from "@/lib/useTodayKey";

export function NotesView({ uid }: { uid: string }) {
  const todayKey = useTodayKey();
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    return subscribeNotes(
      uid,
      (next) => setNotes(next),
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setNotes((current) => current ?? []);
      },
    );
  }, [uid]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) {
      setError("Escribe qué hiciste.");
      return;
    }
    if (!todayKey) {
      setError("Espera a que cargue la fecha.");
      return;
    }
    setError(null);
    setDraft("");
    setBusy(true);
    try {
      await addNote(uid, text, todayKey);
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

  async function remove(note: Note) {
    setError(null);
    setBusy(true);
    try {
      await deleteNote(uid, note);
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
        <h1 className="text-3xl font-bold">Apuntes</h1>
        <p className="mt-1 text-base text-stone-700 dark:text-stone-300">
          Escribe lo que hiciste. Mañana te preguntaré si hay que repetirlo.
        </p>
      </header>
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <ErrorNote message={error} />
        <label className="flex flex-col gap-2 text-base font-semibold">
          Qué hiciste
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Revisé el garaje"
            rows={3}
            className={`${inputClass} min-h-28 py-3`}
          />
        </label>
        <button type="submit" disabled={busy || !todayKey} className={primaryButtonClass}>
          {busy ? "Guardando…" : "Guardar apunte"}
        </button>
      </form>
      {notes === null ? (
        <p className="py-6 text-center text-lg text-stone-700 dark:text-stone-300">
          Cargando apuntes…
        </p>
      ) : notes.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-stone-400 px-4 py-8 text-center text-lg text-stone-800 dark:border-stone-500 dark:text-stone-200">
          Aún no hay apuntes.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {notes.map((note) => (
            <li
              key={note.id}
              className="rounded-2xl border-2 border-stone-300 bg-white p-4 dark:border-stone-600 dark:bg-stone-900"
            >
              <p className="text-lg font-semibold leading-snug">{note.text}</p>
              <p className="mt-1 text-base text-stone-700 dark:text-stone-300">
                {note.date ? formatShortDate(note.date) : ""}
              </p>
              {confirmId === note.id ? (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => remove(note)}
                    className="h-12 rounded-2xl bg-red-700 text-base font-semibold text-white active:bg-red-800 disabled:opacity-50"
                  >
                    Quitar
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
                  onClick={() => setConfirmId(note.id)}
                  className={`${secondaryButtonClass} mt-3 w-full`}
                >
                  Quitar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
