"use client";

import { useEffect, useState } from "react";
import { ErrorNote } from "@/components/ErrorNote";
import {
  BUILDING_LIMITS,
  BUILDING_TEXT_LIMITS,
  DEFAULT_BUILDING,
  describeBuilding,
  floorLabels,
  portalLabels,
  unitLabels,
} from "@/lib/building";
import { firebaseErrorMessage } from "@/lib/errors";
import {
  createWorkplace,
  saveBuilding,
  subscribeBuilding,
  subscribeWorkplace,
  switchWorkplace,
  wipeAllData,
} from "@/lib/tasks";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/lib/styles";
import type { BuildingConfig, NamingStyle, Workplace } from "@/lib/types";

function actionError(caught: unknown): string {
  if (caught instanceof Error && !("code" in caught) && caught.message) return caught.message;
  return firebaseErrorMessage(caught);
}

function ChoiceButton({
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
      className={`h-14 rounded-2xl border-2 text-lg font-semibold ${
        active
          ? "border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-stone-950"
          : "border-stone-400 bg-white text-stone-950 dark:border-stone-500 dark:bg-stone-900 dark:text-stone-50"
      }`}
    >
      {label}
    </button>
  );
}

function CountField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-base font-semibold">{label}</p>
      <div className="grid grid-cols-[3.5rem_1fr_3.5rem] gap-2">
        <button
          type="button"
          aria-label={`Quitar uno a ${label}`}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
          className={`${secondaryButtonClass} h-14 text-2xl disabled:opacity-40`}
        >
          −
        </button>
        <p className="flex h-14 items-center justify-center rounded-2xl border-2 border-stone-400 bg-white text-2xl font-bold dark:border-stone-500 dark:bg-stone-900">
          {value}
        </p>
        <button
          type="button"
          aria-label={`Añadir uno a ${label}`}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          className={`${secondaryButtonClass} h-14 text-2xl disabled:opacity-40`}
        >
          +
        </button>
      </div>
    </div>
  );
}

export function BuildingView({ uid }: { uid: string }) {
  const [saved, setSaved] = useState<BuildingConfig | null | undefined>(undefined);
  const [draft, setDraft] = useState<BuildingConfig>(DEFAULT_BUILDING);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savedNote, setSavedNote] = useState(false);
  const [workplaces, setWorkplaces] = useState<Workplace[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [destinationName, setDestinationName] = useState("");
  const [confirmWipe, setConfirmWipe] = useState(false);

  useEffect(() => {
    return subscribeBuilding(
      uid,
      (config) => {
        setSaved(config);
        setDraft(config ?? DEFAULT_BUILDING);
      },
      (caught) => {
        setError(actionError(caught));
        setSaved((current) => current ?? null);
      },
    );
  }, [uid]);

  useEffect(() => {
    return subscribeWorkplace(
      uid,
      (session) => {
        setWorkplaces(session.workplaces);
        setActiveId(session.activeId);
      },
      (caught) => setError(actionError(caught)),
    );
  }, [uid]);

  function update<K extends keyof BuildingConfig>(key: K, value: BuildingConfig[K]) {
    setSavedNote(false);
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function onSave() {
    setError(null);
    setBusy(true);
    try {
      await saveBuilding(uid, draft);
      setSavedNote(true);
    } catch (caught) {
      setError(actionError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function onCreateDestination() {
    setError(null);
    setBusy(true);
    try {
      await createWorkplace(uid, destinationName);
      setDestinationName("");
      setSavedNote(false);
      setConfirmWipe(false);
    } catch (caught) {
      setError(actionError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function onSwitch(workplaceId: string) {
    if (workplaceId === activeId) return;
    setError(null);
    setBusy(true);
    try {
      await switchWorkplace(uid, workplaceId);
      setSavedNote(false);
      setConfirmWipe(false);
    } catch (caught) {
      setError(actionError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function onWipe() {
    setError(null);
    setBusy(true);
    try {
      await wipeAllData(uid);
      setDraft(DEFAULT_BUILDING);
      setSaved(null);
      setDestinationName("");
      setConfirmWipe(false);
      setSavedNote(false);
    } catch (caught) {
      setError(actionError(caught));
    } finally {
      setBusy(false);
    }
  }

  const portals = portalLabels(draft);
  const floors = floorLabels(draft);
  const units = unitLabels(draft);

  return (
    <section className="flex flex-col gap-5">
      <header>
        <h1 className="text-3xl font-bold">Condominio</h1>
        <p className="mt-1 text-base text-stone-700 dark:text-stone-300">
          Escribe la dirección, el nombre si lo tiene, y cómo está compuesto el edificio.
        </p>
      </header>
      {saved === undefined ? (
        <p className="py-6 text-center text-lg text-stone-700 dark:text-stone-300">
          Cargando configuración…
        </p>
      ) : (
        <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8">
          <form
            className="flex flex-col gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              void onSave();
            }}
          >
            <ErrorNote message={error} />
            <label className="flex flex-col gap-2 text-base font-semibold">
              Nombre del condominio
              <span className="text-sm font-medium text-stone-600 dark:text-stone-300">Opcional</span>
              <input
                value={draft.name}
                maxLength={BUILDING_TEXT_LIMITS.name}
                onChange={(event) => update("name", event.target.value)}
                className={`${inputClass} h-14`}
              />
            </label>
            <label className="flex flex-col gap-2 text-base font-semibold">
              Dirección del lugar
              <input
                value={draft.address}
                maxLength={BUILDING_TEXT_LIMITS.address}
                onChange={(event) => update("address", event.target.value)}
                autoComplete="street-address"
                className={`${inputClass} h-14`}
              />
            </label>
            <label className="flex flex-col gap-2 text-base font-semibold">
              Empresa de conserjería
              <span className="text-sm font-medium text-stone-600 dark:text-stone-300">
                Sale en el aviso cuando se informa de un paquete, carta o sobre.
              </span>
              <input
                value={draft.conciergeCompany}
                maxLength={BUILDING_TEXT_LIMITS.conciergeCompany}
                onChange={(event) => update("conciergeCompany", event.target.value)}
                placeholder="Nombre de la empresa"
                autoComplete="organization"
                className={`${inputClass} h-14`}
              />
            </label>
            <fieldset className="flex flex-col gap-2">
              <legend className="text-base font-semibold">¿El condominio tiene portales?</legend>
              <div className="grid grid-cols-2 gap-2">
                <ChoiceButton
                  active={draft.hasPortals}
                  label="Sí"
                  onClick={() => update("hasPortals", true)}
                />
                <ChoiceButton
                  active={!draft.hasPortals}
                  label="No"
                  onClick={() => update("hasPortals", false)}
                />
              </div>
            </fieldset>
            {draft.hasPortals ? (
              <>
                <fieldset className="flex flex-col gap-2">
                  <legend className="text-base font-semibold">Los portales se nombran con</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {(["numeros", "letras"] as NamingStyle[]).map((style) => (
                      <ChoiceButton
                        key={style}
                        active={draft.portalNaming === style}
                        label={style === "numeros" ? "Números" : "Letras"}
                        onClick={() => update("portalNaming", style)}
                      />
                    ))}
                  </div>
                </fieldset>
                <CountField
                  label="Número de portales"
                  value={draft.portalCount}
                  min={BUILDING_LIMITS.portals.min}
                  max={BUILDING_LIMITS.portals.max}
                  onChange={(value) => update("portalCount", value)}
                />
              </>
            ) : null}
            <fieldset className="flex flex-col gap-2">
              <legend className="text-base font-semibold">Las viviendas se nombran con</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["letras", "numeros"] as NamingStyle[]).map((style) => (
                  <ChoiceButton
                    key={style}
                    active={draft.unitNaming === style}
                    label={style === "letras" ? "Letras" : "Números"}
                    onClick={() => update("unitNaming", style)}
                  />
                ))}
              </div>
            </fieldset>
            <CountField
              label={draft.hasPortals ? "Plantas por portal" : "Plantas"}
              value={draft.floorCount}
              min={BUILDING_LIMITS.floors.min}
              max={BUILDING_LIMITS.floors.max}
              onChange={(value) => update("floorCount", value)}
            />
            <CountField
              label="Viviendas por planta"
              value={draft.unitsPerFloor}
              min={BUILDING_LIMITS.units.min}
              max={BUILDING_LIMITS.units.max}
              onChange={(value) => update("unitsPerFloor", value)}
            />
            <fieldset className="flex flex-col gap-2">
              <legend className="text-base font-semibold">Garaje</legend>
              <div className="grid grid-cols-2 gap-2">
                <ChoiceButton
                  active={draft.hasGarage}
                  label="Hay garaje"
                  onClick={() => update("hasGarage", true)}
                />
                <ChoiceButton
                  active={!draft.hasGarage}
                  label="Sin garaje"
                  onClick={() => update("hasGarage", false)}
                />
              </div>
            </fieldset>
            <button type="submit" disabled={busy} className={primaryButtonClass}>
              {busy ? "Guardando…" : "Guardar condominio"}
            </button>
            {savedNote ? (
              <p className="text-base font-semibold text-emerald-800 dark:text-emerald-300">
                Configuración guardada.
              </p>
            ) : null}
          </form>
          <div className="flex flex-col gap-3 rounded-2xl border-2 border-stone-300 bg-white p-4 dark:border-stone-600 dark:bg-stone-900">
            <h2 className="text-lg font-bold">Así queda el condominio</h2>
            {draft.name.trim() ? <p className="text-xl font-bold">{draft.name.trim()}</p> : null}
            {draft.address.trim() ? (
              <p className="text-base font-medium text-stone-800 dark:text-stone-200">
                {draft.address.trim()}
              </p>
            ) : null}
            {draft.conciergeCompany.trim() ? (
              <p className="text-base font-medium text-stone-800 dark:text-stone-200">
                Conserjería: {draft.conciergeCompany.trim()}
              </p>
            ) : null}
            <p className="text-base text-stone-700 dark:text-stone-300">{describeBuilding(draft)}</p>
            <div>
              <p className="text-base font-semibold">Portales</p>
              <p className="mt-1 text-base text-stone-700 dark:text-stone-300">
                {draft.hasPortals ? portals.join(" · ") : "Este condominio no tiene portales."}
              </p>
            </div>
            <div>
              <p className="text-base font-semibold">Plantas</p>
              <p className="mt-1 text-base text-stone-700 dark:text-stone-300">{floors.join(" · ")}</p>
            </div>
            <div>
              <p className="text-base font-semibold">Viviendas en cada planta</p>
              <p className="mt-1 text-base text-stone-700 dark:text-stone-300">{units.join(" · ")}</p>
            </div>
            <p className="text-base font-semibold">
              {draft.hasGarage ? "El garaje se administra desde la app." : "Este condominio no tiene garaje."}
            </p>
          </div>
        </div>
      )}
      <section className="flex flex-col gap-3 rounded-2xl border-2 border-stone-300 bg-white p-4 dark:border-stone-600 dark:bg-stone-900">
        <h2 className="text-xl font-bold">Destinos de labor</h2>
        <p className="text-base text-stone-700 dark:text-stone-300">
          Cada destino guarda su propio condominio, rutinas, avisos y jornada.
        </p>
        <div className="flex flex-col gap-2">
          {workplaces.map((workplace) => (
            <button
              key={workplace.id}
              type="button"
              disabled={busy}
              onClick={() => void onSwitch(workplace.id)}
              className={`min-h-14 rounded-2xl border-2 px-4 text-left text-lg font-semibold ${
                workplace.id === activeId
                  ? "border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-stone-950"
                  : "border-stone-400 bg-white text-stone-950 dark:border-stone-500 dark:bg-stone-900 dark:text-stone-50"
              }`}
            >
              {workplace.name}
              {workplace.id === activeId ? " · actual" : ""}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-2 text-base font-semibold">
          Nuevo destino de labor
          <input
            value={destinationName}
            maxLength={80}
            onChange={(event) => setDestinationName(event.target.value)}
            className={`${inputClass} h-14`}
          />
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={() => void onCreateDestination()}
          className={primaryButtonClass}
        >
          Crear nuevo destino
        </button>
      </section>
      <section className="flex flex-col gap-3 rounded-2xl border-2 border-red-300 bg-white p-4 dark:border-red-800 dark:bg-stone-900">
        <h2 className="text-xl font-bold">Borrar toda la información</h2>
        <p className="text-base text-stone-700 dark:text-stone-300">
          Se eliminan rutinas, avisos, asuntos, apuntes, guías, jornadas y destinos. Después puedes
          configurar un condominio nuevo.
        </p>
        {confirmWipe ? (
          <div className="flex flex-col gap-2">
            <p className="text-base font-semibold text-red-800 dark:text-red-200">
              Esta acción no se puede deshacer.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onWipe()}
              className="flex h-14 w-full items-center justify-center rounded-2xl bg-red-700 text-lg font-semibold text-white disabled:opacity-50"
            >
              {busy ? "Borrando…" : "Sí, borrar todo"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmWipe(false)}
              className={`${secondaryButtonClass} w-full`}
            >
              Cancelar
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmWipe(true)}
            className="flex h-14 w-full items-center justify-center rounded-2xl border-2 border-red-700 text-lg font-semibold text-red-800 dark:border-red-400 dark:text-red-200"
          >
            Eliminar toda la información
          </button>
        )}
      </section>
    </section>
  );
}
