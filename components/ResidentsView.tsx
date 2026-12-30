"use client";

import { useEffect, useMemo, useState } from "react";
import { ErrorNote } from "@/components/ErrorNote";
import { portalLabels, unitLabels } from "@/lib/building";
import { firebaseErrorMessage } from "@/lib/errors";
import { formatPhoneDisplay } from "@/lib/phone";
import {
  residentFitsBuilding,
  residentFloorLabels,
  residentPlace,
  searchResidents,
} from "@/lib/residents";
import {
  addResident,
  deleteResident,
  subscribeBuilding,
  subscribeResidents,
  updateResident,
} from "@/lib/tasks";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/lib/styles";
import type { BuildingConfig, Resident } from "@/lib/types";

function Chip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-12 rounded-2xl border-2 px-3 text-base font-semibold ${
        active
          ? "border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-stone-950"
          : "border-stone-400 bg-white text-stone-950 dark:border-stone-500 dark:bg-stone-900 dark:text-stone-50"
      }`}
    >
      {label}
    </button>
  );
}

export function ResidentsView({
  uid,
  onConfigureBuilding,
}: {
  uid: string;
  onConfigureBuilding: () => void;
}) {
  const [building, setBuilding] = useState<BuildingConfig | null | undefined>(undefined);
  const [residents, setResidents] = useState<Resident[] | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [portal, setPortal] = useState<string | null>(null);
  const [floor, setFloor] = useState<string | null>(null);
  const [unit, setUnit] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
    return subscribeResidents(
      uid,
      (next) => setResidents(next),
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setResidents((current) => current ?? []);
      },
    );
  }, [uid]);

  const portals = useMemo(() => (building ? portalLabels(building) : []), [building]);
  const floors = useMemo(() => (building ? residentFloorLabels(building) : []), [building]);
  const units = useMemo(() => (building ? unitLabels(building) : []), [building]);
  const selectedPortal = portal ?? portals[0] ?? null;

  const visible = useMemo(() => {
    const list = residents ?? [];
    if (!query.trim()) return list;
    return searchResidents(list, query);
  }, [query, residents]);

  function resetForm() {
    setName("");
    setPhone("");
    setPortal(null);
    setFloor(null);
    setUnit(null);
    setEditingId(null);
  }

  function startEdit(resident: Resident) {
    setEditingId(resident.id);
    setName(resident.name);
    setPhone(resident.phone?.startsWith("34") && resident.phone.length === 11 ? resident.phone.slice(2) : resident.phone ?? "");
    setPortal(resident.portal);
    setFloor(resident.floor);
    setUnit(resident.unit);
    setConfirmId(null);
    document.getElementById("app-main")?.scrollTo(0, 0);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!building) {
      setError("Configura el condominio para colocar a cada inquilino.");
      return;
    }
    if ((building.hasPortals && !selectedPortal) || !floor || !unit) {
      setError(building.hasPortals ? "Elige portal, piso y puerta." : "Elige piso y puerta.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const draft = {
        name,
        phone,
        portal: building.hasPortals ? selectedPortal : null,
        floor,
        unit,
      };
      if (editingId) await updateResident(uid, editingId, draft);
      else await addResident(uid, draft);
      resetForm();
    } catch (caught) {
      setError(caught instanceof Error && !("code" in caught) ? caught.message : firebaseErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function remove(resident: Resident) {
    setBusy(true);
    setError(null);
    try {
      await deleteResident(uid, resident);
      setConfirmId(null);
      if (editingId === resident.id) resetForm();
    } catch (caught) {
      setError(firebaseErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <header>
        <h1 className="text-3xl font-bold">Inquilinos</h1>
        <p className="mt-1 text-base text-stone-700 dark:text-stone-300">
          Guarda a cada persona en su portal, piso y puerta. Al avisar en Asuntos, el sistema carga estos contactos.
        </p>
      </header>
      {building === null ? (
        <button type="button" onClick={onConfigureBuilding} className={primaryButtonClass}>
          Configura el condominio para colocar a los inquilinos
        </button>
      ) : null}
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <ErrorNote message={error} />
        <label className="flex flex-col gap-2 text-base font-semibold">
          Nombre
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nombre y apellidos"
            autoComplete="name"
            className={`${inputClass} h-14`}
          />
        </label>
        <label className="flex flex-col gap-2 text-base font-semibold">
          Teléfono
          <input
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="600 111 222"
            inputMode="tel"
            autoComplete="tel"
            className={`${inputClass} h-14`}
          />
        </label>
        {building ? (
          <div className="flex flex-col gap-3">
            <p className="text-base font-semibold">Dónde vive</p>
            {building.hasPortals ? (
              <div className="flex flex-col gap-2">
                <p className="text-base font-semibold">Portal</p>
                <div className="flex flex-wrap gap-2">
                  {portals.map((item) => (
                    <Chip key={item} active={selectedPortal === item} label={item} onClick={() => setPortal(item)} />
                  ))}
                </div>
              </div>
            ) : null}
            <div className="flex flex-col gap-2">
              <p className="text-base font-semibold">Piso</p>
              <div className="flex flex-wrap gap-2">
                {floors.map((item) => (
                  <Chip key={item} active={floor === item} label={item} onClick={() => setFloor(item)} />
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <p className="text-base font-semibold">Puerta</p>
              <div className="flex flex-wrap gap-2">
                {units.map((item) => (
                  <Chip key={item} active={unit === item} label={item} onClick={() => setUnit(item)} />
                ))}
              </div>
            </div>
          </div>
        ) : null}
        <button type="submit" disabled={busy || !building} className={primaryButtonClass}>
          {busy ? "Guardando…" : editingId ? "Guardar cambios" : "Añadir inquilino"}
        </button>
        {editingId ? (
          <button type="button" onClick={resetForm} className={secondaryButtonClass}>
            Cancelar edición
          </button>
        ) : null}
      </form>
      <label className="flex flex-col gap-2 text-base font-semibold">
        Buscar inquilino
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Nombre, teléfono o puerta"
          className={`${inputClass} h-14`}
        />
      </label>
      {residents === null ? (
        <p className="py-6 text-center text-lg text-stone-700 dark:text-stone-300">Cargando inquilinos…</p>
      ) : visible.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-stone-400 px-4 py-8 text-center text-lg text-stone-800 dark:border-stone-500 dark:text-stone-200">
          {query.trim() ? "No hay inquilinos con esa búsqueda." : "Aún no hay inquilinos."}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {visible.map((resident) => (
            <li
              key={resident.id}
              className="rounded-2xl border-2 border-stone-300 bg-white p-4 dark:border-stone-600 dark:bg-stone-900"
            >
              <p className="text-lg font-semibold leading-snug">{resident.name}</p>
              <p className="mt-1 text-base text-stone-700 dark:text-stone-300">{residentPlace(resident)}</p>
              {resident.phone ? (
                <p className="text-base text-stone-700 dark:text-stone-300">{formatPhoneDisplay(resident.phone)}</p>
              ) : (
                <p className="text-base text-stone-700 dark:text-stone-300">Sin teléfono</p>
              )}
              {building && !residentFitsBuilding(resident, building) ? (
                <p className="mt-1 text-base font-semibold text-amber-800 dark:text-amber-200">
                  Esta puerta ya no está en la configuración del condominio.
                </p>
              ) : null}
              {confirmId === resident.id ? (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => remove(resident)}
                    className="h-12 rounded-2xl bg-red-700 text-base font-semibold text-white active:bg-red-800 disabled:opacity-50"
                  >
                    Quitar
                  </button>
                  <button type="button" onClick={() => setConfirmId(null)} className={secondaryButtonClass}>
                    Cancelar
                  </button>
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => startEdit(resident)} className={secondaryButtonClass}>
                    Editar
                  </button>
                  <button type="button" onClick={() => setConfirmId(resident.id)} className={secondaryButtonClass}>
                    Quitar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
