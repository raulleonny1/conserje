"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { ErrorNote } from "@/components/ErrorNote";
import { dwellingLabel, floorLabels, portalLabels, unitLabels } from "@/lib/building";
import { firebaseErrorMessage } from "@/lib/errors";
import {
  addIncident,
  deleteIncident,
  setIncidentResolved,
  subscribeBuilding,
  subscribeIncidents,
} from "@/lib/tasks";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/lib/styles";
import type { BuildingConfig, Incident } from "@/lib/types";

type PlaceKind = "vivienda" | "portal" | "garaje" | "comun" | "ninguno";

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

export function IncidentsView({
  uid,
  onConfigureBuilding,
}: {
  uid: string;
  onConfigureBuilding: () => void;
}) {
  const [incidents, setIncidents] = useState<Incident[] | null>(null);
  const [building, setBuilding] = useState<BuildingConfig | null | undefined>(undefined);
  const [draft, setDraft] = useState("");
  const [place, setPlace] = useState<PlaceKind>("ninguno");
  const [portal, setPortal] = useState<string | null>(null);
  const [floor, setFloor] = useState<string | null>(null);
  const [unit, setUnit] = useState<string | null>(null);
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

  const portals = useMemo(() => (building ? portalLabels(building) : []), [building]);
  const floors = useMemo(() => (building ? floorLabels(building) : []), [building]);
  const units = useMemo(() => (building ? unitLabels(building) : []), [building]);

  function resetPlace() {
    setPlace("ninguno");
    setPortal(null);
    setFloor(null);
    setUnit(null);
  }

  function locationLabel(): string | null {
    if (!building || place === "ninguno") return null;
    if (place === "comun") return "Zona común";
    if (place === "garaje") return "Garaje";
    if (place === "portal") return portal;
    if (place === "vivienda" && portal && floor && unit) {
      return dwellingLabel(portal, floor, unit);
    }
    return null;
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) {
      setError("Escribe un aviso.");
      return;
    }
    if (place === "portal" && !portal) {
      setError("Elige el portal.");
      return;
    }
    if (place === "vivienda" && (!portal || !floor || !unit)) {
      setError("Elige portal, planta y vivienda.");
      return;
    }
    const location = locationLabel();
    setError(null);
    setDraft("");
    resetPlace();
    setBusy(true);
    try {
      await addIncident(uid, text, location);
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
      await setIncidentResolved(uid, incident, !incident.resolved);
    } catch (caught) {
      setError(firebaseErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function remove(incident: Incident) {
    setError(null);
    setBusy(true);
    try {
      await deleteIncident(uid, incident);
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
              placeholder="Bombilla fundida"
              className={`${inputClass} h-14`}
            />
          </label>
          {building === null ? (
            <button
              type="button"
              onClick={onConfigureBuilding}
              className={`${secondaryButtonClass} w-full`}
            >
              Configura el condominio para elegir portal o vivienda
            </button>
          ) : building ? (
            <div className="flex flex-col gap-3">
              <p className="text-base font-semibold">Dónde ocurre</p>
              <div className="flex flex-wrap gap-2">
                <Chip active={place === "ninguno"} label="Sin ubicación" onClick={() => setPlace("ninguno")} />
                <Chip
                  active={place === "vivienda"}
                  label="Vivienda"
                  onClick={() => {
                    setPlace("vivienda");
                    setPortal((current) => current ?? portals[0] ?? null);
                  }}
                />
                <Chip
                  active={place === "portal"}
                  label="Portal"
                  onClick={() => {
                    setPlace("portal");
                    setPortal((current) => current ?? portals[0] ?? null);
                  }}
                />
                {building.hasGarage ? (
                  <Chip active={place === "garaje"} label="Garaje" onClick={() => setPlace("garaje")} />
                ) : null}
                <Chip active={place === "comun"} label="Zona común" onClick={() => setPlace("comun")} />
              </div>
              {place === "portal" || place === "vivienda" ? (
                <div className="flex flex-col gap-2">
                  <p className="text-base font-semibold">Portal</p>
                  <div className="flex flex-wrap gap-2">
                    {portals.map((item) => (
                      <Chip
                        key={item}
                        active={portal === item}
                        label={item}
                        onClick={() => setPortal(item)}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
              {place === "vivienda" ? (
                <>
                  <div className="flex flex-col gap-2">
                    <p className="text-base font-semibold">Planta</p>
                    <div className="flex flex-wrap gap-2">
                      {floors.map((item) => (
                        <Chip
                          key={item}
                          active={floor === item}
                          label={item}
                          onClick={() => setFloor(item)}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    <p className="text-base font-semibold">Vivienda</p>
                    <div className="flex flex-wrap gap-2">
                      {units.map((item) => (
                        <Chip
                          key={item}
                          active={unit === item}
                          label={item}
                          onClick={() => setUnit(item)}
                        />
                      ))}
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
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
                {incident.location ? (
                  <p className="mt-1 text-base font-medium text-stone-700 dark:text-stone-300">
                    {incident.location}
                  </p>
                ) : null}
                {confirmId === incident.id ? (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => remove(incident)}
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
