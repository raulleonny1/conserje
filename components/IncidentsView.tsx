"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Pencil, Trash2 } from "lucide-react";
import { ErrorNote } from "@/components/ErrorNote";
import { HoursPanel } from "@/components/HoursPanel";
import { dwellingLabel, floorLabels, portalLabels, unitLabels } from "@/lib/building";
import { firebaseErrorMessage } from "@/lib/errors";
import {
  addIncident,
  deleteIncident,
  setIncidentResolved,
  subscribeBuilding,
  subscribeIncidents,
  updateIncident,
} from "@/lib/tasks";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/lib/styles";
import type { BuildingConfig, Incident } from "@/lib/types";
import { useTodayKey } from "@/lib/useTodayKey";

type PlaceKind = "vivienda" | "portal" | "garaje" | "comun" | "ninguno";

type PlaceDraft = {
  place: PlaceKind;
  portal: string | null;
  floor: string | null;
  unit: string | null;
  keepLocation: string | null;
};

const EMPTY_PLACE: PlaceDraft = {
  place: "ninguno",
  portal: null,
  floor: null,
  unit: null,
  keepLocation: null,
};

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

function placeFromLocation(
  location: string | null,
  portals: string[],
  floors: string[],
  units: string[],
): PlaceDraft {
  if (!location) return EMPTY_PLACE;
  if (location === "Zona común") {
    return { ...EMPTY_PLACE, place: "comun" };
  }
  if (location === "Garaje") {
    return { ...EMPTY_PLACE, place: "garaje" };
  }
  if (portals.includes(location)) {
    return { ...EMPTY_PLACE, place: "portal", portal: location };
  }
  const parts = location.split(" · ");
  if (
    parts.length === 3 &&
    portals.includes(parts[0]) &&
    floors.includes(parts[1]) &&
    units.includes(parts[2])
  ) {
    return {
      place: "vivienda",
      portal: parts[0],
      floor: parts[1],
      unit: parts[2],
      keepLocation: null,
    };
  }
  if (parts.length === 2 && floors.includes(parts[0]) && units.includes(parts[1])) {
    return {
      place: "vivienda",
      portal: null,
      floor: parts[0],
      unit: parts[1],
      keepLocation: null,
    };
  }
  return { ...EMPTY_PLACE, keepLocation: location };
}

function locationFromPlace(
  draft: PlaceDraft,
  building: BuildingConfig | null,
  portals: string[],
): string | null {
  if (draft.keepLocation && draft.place === "ninguno") return draft.keepLocation;
  if (!building || draft.place === "ninguno") return null;
  if (draft.place === "comun") return "Zona común";
  if (draft.place === "garaje") return "Garaje";
  if (draft.place === "portal") return draft.portal;
  if (draft.place === "vivienda" && draft.floor && draft.unit && (draft.portal || portals.length === 0)) {
    return dwellingLabel(draft.portal, draft.floor, draft.unit);
  }
  return null;
}

function placeError(draft: PlaceDraft, hasPortals: boolean): string | null {
  if (draft.place === "portal" && !draft.portal) return "Elige el portal.";
  if (draft.place === "vivienda" && ((hasPortals && !draft.portal) || !draft.floor || !draft.unit)) {
    return hasPortals ? "Elige portal, planta y vivienda." : "Elige planta y vivienda.";
  }
  return null;
}

function PlacePicker({
  building,
  draft,
  portals,
  floors,
  units,
  onChange,
  onConfigureBuilding,
}: {
  building: BuildingConfig | null | undefined;
  draft: PlaceDraft;
  portals: string[];
  floors: string[];
  units: string[];
  onChange: (next: PlaceDraft) => void;
  onConfigureBuilding: () => void;
}) {
  if (building === null) {
    return (
      <button type="button" onClick={onConfigureBuilding} className={`${secondaryButtonClass} w-full`}>
        Configura el condominio para elegir portal o vivienda
      </button>
    );
  }
  if (!building) return null;

  function choose(next: Partial<PlaceDraft>) {
    onChange({ ...draft, keepLocation: null, ...next });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-base font-semibold">Dónde ocurre</p>
      {draft.keepLocation ? (
        <p className="text-base font-medium text-stone-700 dark:text-stone-300">
          Ahora: {draft.keepLocation}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Chip
          active={draft.place === "ninguno"}
          label="Sin ubicación"
          onClick={() => choose({ place: "ninguno", portal: null, floor: null, unit: null })}
        />
        <Chip
          active={draft.place === "vivienda"}
          label="Vivienda"
          onClick={() =>
            choose({
              place: "vivienda",
              portal: draft.portal ?? portals[0] ?? null,
            })
          }
        />
        {building.hasPortals ? (
          <Chip
            active={draft.place === "portal"}
            label="Portal"
            onClick={() =>
              choose({
                place: "portal",
                portal: draft.portal ?? portals[0] ?? null,
              })
            }
          />
        ) : null}
        {building.hasGarage ? (
          <Chip active={draft.place === "garaje"} label="Garaje" onClick={() => choose({ place: "garaje" })} />
        ) : null}
        <Chip active={draft.place === "comun"} label="Zona común" onClick={() => choose({ place: "comun" })} />
      </div>
      {building.hasPortals && (draft.place === "portal" || draft.place === "vivienda") ? (
        <div className="flex flex-col gap-2">
          <p className="text-base font-semibold">Portal</p>
          <div className="flex flex-wrap gap-2">
            {portals.map((item) => (
              <Chip
                key={item}
                active={draft.portal === item}
                label={item}
                onClick={() => choose({ portal: item })}
              />
            ))}
          </div>
        </div>
      ) : null}
      {draft.place === "vivienda" ? (
        <>
          <div className="flex flex-col gap-2">
            <p className="text-base font-semibold">Planta</p>
            <div className="flex flex-wrap gap-2">
              {floors.map((item) => (
                <Chip
                  key={item}
                  active={draft.floor === item}
                  label={item}
                  onClick={() => choose({ floor: item })}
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
                  active={draft.unit === item}
                  label={item}
                  onClick={() => choose({ unit: item })}
                />
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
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
  const [place, setPlace] = useState<PlaceDraft>(EMPTY_PLACE);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const todayKey = useTodayKey();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [editPlace, setEditPlace] = useState<PlaceDraft>(EMPTY_PLACE);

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

  function startEdit(incident: Incident) {
    setError(null);
    setConfirmId(null);
    setEditingId(incident.id);
    setEditText(incident.text);
    setEditPlace(placeFromLocation(incident.location, portals, floors, units));
  }

  function cancelEdit() {
    setEditingId(null);
    setEditText("");
    setEditPlace(EMPTY_PLACE);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) {
      setError("Escribe un aviso.");
      return;
    }
    const invalid = placeError(place, Boolean(building?.hasPortals));
    if (invalid) {
      setError(invalid);
      return;
    }
    const location = locationFromPlace(place, building ?? null, portals);
    setError(null);
    setDraft("");
    setPlace(EMPTY_PLACE);
    setBusy(true);
    try {
      await addIncident(uid, text, location);
    } catch (caught) {
      setDraft(text);
      setPlace(place);
      setError(firebaseErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(incident: Incident) {
    const text = editText.trim();
    if (!text) {
      setError("Escribe un aviso.");
      return;
    }
    const invalid = placeError(editPlace, Boolean(building?.hasPortals));
    if (invalid) {
      setError(invalid);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await updateIncident(uid, incident, text, locationFromPlace(editPlace, building ?? null, portals));
      cancelEdit();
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
      if (editingId === incident.id) cancelEdit();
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
      <ErrorNote message={error} />
      {todayKey ? (
        <HoursPanel uid={uid} dateKey={todayKey} todayKey={todayKey} allowClock />
      ) : null}
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <form onSubmit={onSubmit} className="flex flex-col gap-3">
          <label className="flex flex-col gap-2 text-base font-semibold">
            Nuevo aviso
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Bombilla fundida"
              className={`${inputClass} h-14`}
            />
          </label>
          <PlacePicker
            building={building}
            draft={place}
            portals={portals}
            floors={floors}
            units={units}
            onChange={setPlace}
            onConfigureBuilding={onConfigureBuilding}
          />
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
                {editingId === incident.id ? (
                  <form
                    className="flex flex-col gap-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void saveEdit(incident);
                    }}
                  >
                    <label className="flex flex-col gap-2 text-base font-semibold">
                      Editar aviso
                      <input
                        value={editText}
                        onChange={(event) => setEditText(event.target.value)}
                        className={`${inputClass} h-14`}
                      />
                    </label>
                    <PlacePicker
                      building={building}
                      draft={editPlace}
                      portals={portals}
                      floors={floors}
                      units={units}
                      onChange={setEditPlace}
                      onConfigureBuilding={onConfigureBuilding}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button type="submit" disabled={busy} className={primaryButtonClass}>
                        {busy ? "Guardando…" : "Guardar"}
                      </button>
                      <button type="button" onClick={cancelEdit} className={secondaryButtonClass}>
                        Cancelar
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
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
                      <div className="mt-3 flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(incident)}
                          className={`${secondaryButtonClass} w-full`}
                        >
                          <Pencil className="size-5" />
                          Editar
                        </button>
                        <div className="grid grid-cols-2 gap-2">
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
                      </div>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
