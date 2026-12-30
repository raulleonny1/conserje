"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Search } from "lucide-react";
import { ErrorNote } from "@/components/ErrorNote";
import { GUIDE_LIMITS, guidePreview, guideScore } from "@/lib/guides";
import { firebaseErrorMessage } from "@/lib/errors";
import { deleteGuide, saveGuide, subscribeGuides } from "@/lib/tasks";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/lib/styles";
import type { Guide } from "@/lib/types";

export function GuidesView({ uid }: { uid: string }) {
  const [guides, setGuides] = useState<Guide[] | null>(null);
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    return subscribeGuides(
      uid,
      (next) => setGuides(next),
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setGuides((current) => current ?? []);
      },
    );
  }, [uid]);

  const visible = useMemo(() => {
    const list = (guides ?? []).filter((guide) => guideScore(guide, query) > 0);
    if (!query.trim()) return list;
    return [...list].sort(
      (a, b) => guideScore(b, query) - guideScore(a, query) || a.title.localeCompare(b.title, "es"),
    );
  }, [guides, query]);
  const openGuide = guides?.find((guide) => guide.id === openId) ?? null;

  function resetForm() {
    setTitle("");
    setBody("");
    setEditingId(null);
    setFormOpen(false);
  }

  function startCreate() {
    setError(null);
    setConfirmDelete(false);
    setOpenId(null);
    setEditingId(null);
    setTitle("");
    setBody("");
    setFormOpen(true);
  }

  function startEdit(guide: Guide) {
    setError(null);
    setConfirmDelete(false);
    setEditingId(guide.id);
    setTitle(guide.title);
    setBody(guide.body);
    setFormOpen(true);
  }

  async function onSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const id = await saveGuide(uid, { title, body }, editingId ?? undefined);
      resetForm();
      setOpenId(id);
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

  async function remove(guide: Guide) {
    setError(null);
    setBusy(true);
    try {
      await deleteGuide(uid, guide);
      setConfirmDelete(false);
      setOpenId(null);
      resetForm();
    } catch (caught) {
      setError(firebaseErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  if (formOpen) {
    return (
      <section className="flex flex-col gap-5">
        <button
          type="button"
          onClick={resetForm}
          className="flex h-12 w-fit items-center gap-2 rounded-2xl border-2 border-stone-400 bg-white px-4 text-base font-semibold text-stone-950 dark:border-stone-500 dark:bg-stone-900 dark:text-stone-50"
        >
          <ChevronLeft className="size-6" />
          Volver
        </button>
        <header>
          <h1 className="text-3xl font-bold">{editingId ? "Editar guía" : "Nueva guía"}</h1>
          <p className="mt-1 text-base text-stone-700 dark:text-stone-300">
            Escribe el procedimiento. Se guarda para buscarlo después.
          </p>
        </header>
        <form onSubmit={onSave} className="flex flex-col gap-4">
          <ErrorNote message={error} />
          <label className="flex flex-col gap-2 text-base font-semibold">
            Título
            <input
              value={title}
              maxLength={GUIDE_LIMITS.title}
              onChange={(event) => setTitle(event.target.value)}
              className={`${inputClass} h-14`}
            />
          </label>
          <label className="flex flex-col gap-2 text-base font-semibold">
            Qué hacer
            <textarea
              value={body}
              maxLength={GUIDE_LIMITS.body}
              onChange={(event) => setBody(event.target.value)}
              rows={8}
              className={`${inputClass} min-h-48 py-3`}
            />
          </label>
          <button type="submit" disabled={busy} className={primaryButtonClass}>
            {busy ? "Guardando…" : "Guardar guía"}
          </button>
        </form>
      </section>
    );
  }

  if (openGuide) {
    return (
      <section className="flex flex-col gap-5">
        <button
          type="button"
          onClick={() => {
            setOpenId(null);
            setConfirmDelete(false);
          }}
          className="flex h-12 w-fit items-center gap-2 rounded-2xl border-2 border-stone-400 bg-white px-4 text-base font-semibold text-stone-950 dark:border-stone-500 dark:bg-stone-900 dark:text-stone-50"
        >
          <ChevronLeft className="size-6" />
          Volver
        </button>
        <header>
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
            Guía
          </p>
          <h1 className="mt-1 text-3xl font-bold leading-tight">{openGuide.title}</h1>
        </header>
        <ErrorNote message={error} />
        <p className="whitespace-pre-wrap text-lg leading-relaxed text-stone-900 dark:text-stone-50">
          {openGuide.body}
        </p>
        {confirmDelete ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => remove(openGuide)}
              className="h-12 rounded-2xl bg-red-700 text-base font-semibold text-white active:bg-red-800 disabled:opacity-50"
            >
              Quitar
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className={secondaryButtonClass}
            >
              Cancelar
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => startEdit(openGuide)} className={secondaryButtonClass}>
              Editar
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className={secondaryButtonClass}
            >
              Quitar
            </button>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-5">
      <header>
        <h1 className="text-3xl font-bold">Guías</h1>
        <p className="mt-1 text-base text-stone-700 dark:text-stone-300">
          Escribe lo que necesitas. El buscador mira tus procedimientos.
        </p>
      </header>
      <label className="relative block">
        <span className="sr-only">Buscar guías</span>
        <Search className="pointer-events-none absolute left-4 top-1/2 size-6 -translate-y-1/2 text-stone-600 dark:text-stone-300" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Escribe lo que necesitas"
          className={`${inputClass} h-14 pl-14 ${query ? "pr-14" : ""}`}
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-2 top-1/2 flex h-10 -translate-y-1/2 items-center rounded-xl px-3 text-base font-semibold text-stone-800 dark:text-stone-100"
          >
            Borrar
          </button>
        ) : null}
      </label>
      {query && visible.length > 0 ? (
        <p className="text-base font-semibold text-stone-800 dark:text-stone-200">
          {visible.length === 1 ? "1 guía encontrada" : `${visible.length} guías encontradas`}
        </p>
      ) : null}
      <button type="button" onClick={startCreate} className={primaryButtonClass}>
        Nueva guía
      </button>
      <ErrorNote message={error} />
      {guides === null ? (
        <p className="py-6 text-center text-lg text-stone-700 dark:text-stone-300">
          Cargando guías…
        </p>
      ) : guides.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-stone-400 px-4 py-8 text-center text-lg text-stone-800 dark:border-stone-500 dark:text-stone-200">
          Aún no hay guías. Pulsa Nueva guía y escribe el procedimiento.
        </p>
      ) : visible.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-stone-400 px-4 py-8 text-center text-lg text-stone-800 dark:border-stone-500 dark:text-stone-200">
          No hay guías con esa búsqueda.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {visible.map((guide) => (
            <li key={guide.id}>
              <button
                type="button"
                onClick={() => {
                  setOpenId(guide.id);
                  setConfirmDelete(false);
                  document.getElementById("app-main")?.scrollTo(0, 0);
                }}
                className="flex min-h-[4.75rem] w-full flex-col items-start rounded-2xl border-2 border-stone-300 bg-white px-4 py-3 text-left active:bg-stone-100 dark:border-stone-600 dark:bg-stone-900 dark:active:bg-stone-800"
              >
                <span className="text-lg font-bold leading-snug">{guide.title}</span>
                {guidePreview(guide.body) ? (
                  <span className="mt-1 line-clamp-2 text-base text-stone-700 dark:text-stone-300">
                    {guidePreview(guide.body)}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
