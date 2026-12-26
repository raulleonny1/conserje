"use client";

import { useEffect, useMemo, useState } from "react";
import { MessageCircle, Package, Smartphone } from "lucide-react";
import { DateField } from "@/components/DateField";
import { ErrorNote } from "@/components/ErrorNote";
import { portalLabels, unitLabels } from "@/lib/building";
import {
  formatSpanishDateTime,
  isDateKey,
  nowTimeValue,
  toDateKey,
} from "@/lib/dates";
import { firebaseErrorMessage } from "@/lib/errors";
import {
  formatPhoneDisplay,
  normalizePhone,
  packageNoticeText,
  smsUrl,
  whatsappUrl,
} from "@/lib/phone";
import {
  addMatter,
  deleteMatter,
  markMatterNotified,
  setMatterDelivered,
  subscribeBuilding,
  subscribeMatters,
} from "@/lib/tasks";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/lib/styles";
import type { BuildingConfig, Matter, NotifyChannel } from "@/lib/types";
import { useNowTime, useTodayKey } from "@/lib/useTodayKey";

type PlaceKind = "vivienda" | "portal" | "ninguno";
type ListFilter = "pendientes" | "entregados";

function Chip({
  active,
  label,
  onClick,
  wide = false,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-12 rounded-2xl border-2 px-3 text-base font-semibold ${wide ? "w-full" : ""} ${
        active
          ? "border-emerald-700 bg-emerald-700 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-stone-950"
          : "border-stone-400 bg-white text-stone-950 dark:border-stone-500 dark:bg-stone-900 dark:text-stone-50"
      }`}
    >
      {label}
    </button>
  );
}

function openNotify(url: string) {
  const opened = window.open(url, "_blank", "noopener,noreferrer");
  if (!opened) window.location.href = url;
}

export function MattersView({
  uid,
  onConfigureBuilding,
}: {
  uid: string;
  onConfigureBuilding: () => void;
}) {
  const [matters, setMatters] = useState<Matter[] | null>(null);
  const [building, setBuilding] = useState<BuildingConfig | null | undefined>(undefined);
  const [packageCode, setPackageCode] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [phoneOwnerName, setPhoneOwnerName] = useState("");
  const todayKey = useTodayKey();
  const nowTime = useNowTime();
  const [receivedDate, setReceivedDate] = useState("");
  const [dateFieldKey, setDateFieldKey] = useState(0);
  const [receivedTime, setReceivedTime] = useState("");
  const dateValue = receivedDate || todayKey;
  const timeValue = receivedTime || nowTime;
  const [place, setPlace] = useState<PlaceKind>("vivienda");
  const [portal, setPortal] = useState<string | null>(null);
  const [floor, setFloor] = useState<string | null>(null);
  const [unit, setUnit] = useState<string | null>(null);
  const [filter, setFilter] = useState<ListFilter>("pendientes");
  const [saved, setSaved] = useState<Matter | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    return subscribeMatters(
      uid,
      (next) => setMatters(next),
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setMatters((current) => current ?? []);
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
  const floors = useMemo(
    () =>
      building
        ? Array.from({ length: building.floorCount }, (_, index) => `Piso ${index + 1}`)
        : [],
    [building],
  );
  const units = useMemo(() => (building ? unitLabels(building) : []), [building]);

  const selectedPortal = portal ?? portals[0] ?? null;
  const pending = (matters ?? []).filter((item) => item.status === "recibido");
  const delivered = (matters ?? []).filter((item) => item.status === "entregado");
  const visible = filter === "pendientes" ? pending : delivered;

  function resetPlace() {
    setPlace(building ? "vivienda" : "ninguno");
    setPortal(null);
    setFloor(null);
    setUnit(null);
  }

  function locationLabel(): string | null {
    if (!building || place === "ninguno") return null;
    if (place === "portal") return selectedPortal;
    if (place === "vivienda" && floor && unit && (selectedPortal || !building.hasPortals)) {
      return selectedPortal
        ? `${selectedPortal} · ${floor} · Puerta ${unit}`
        : `${floor} · Puerta ${unit}`;
    }
    return null;
  }

  function stampNow() {
    const now = new Date();
    setReceivedDate(toDateKey(now));
    setReceivedTime(nowTimeValue(now));
    setDateFieldKey((key) => key + 1);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!packageCode.trim()) {
      setError("Escribe el número o la serie del paquete.");
      return;
    }
    if (!recipientName.trim()) {
      setError("Escribe el nombre del destinatario.");
      return;
    }
    if (!isDateKey(dateValue) || !timeValue) {
      setError("Indica la fecha y la hora de recepción.");
      return;
    }
    if (place === "portal" && !selectedPortal) {
      setError("Elige el portal.");
      return;
    }
    if (place === "vivienda" && ((building?.hasPortals && !selectedPortal) || !floor || !unit)) {
      setError(building?.hasPortals ? "Elige portal, piso y puerta." : "Elige piso y puerta.");
      return;
    }
    const location = locationLabel();
    setError(null);
    setBusy(true);
    try {
      const id = await addMatter(uid, {
        packageCode,
        companyName,
        recipientName,
        recipientPhone,
        phoneOwnerName,
        location,
        receivedDate: dateValue,
        receivedTime: timeValue,
      });
      const phone = recipientPhone.trim() ? normalizePhone(recipientPhone) : null;
      setSaved({
        id,
        packageCode: packageCode.trim(),
        companyName: companyName.trim() || null,
        recipientName: recipientName.trim(),
        recipientPhone: phone,
        phoneOwnerName: phoneOwnerName.trim() || null,
        location,
        receivedDate: dateValue,
        receivedTime: timeValue,
        receivedAt: Date.now(),
        status: "recibido",
        deliveredAt: null,
        notifiedAt: null,
        notifiedVia: null,
        createdAt: Date.now(),
      });
      setPackageCode("");
      setCompanyName("");
      setRecipientName("");
      setRecipientPhone("");
      setPhoneOwnerName("");
      resetPlace();
      setReceivedDate("");
      setDateFieldKey((key) => key + 1);
      setReceivedTime("");
      setFilter("pendientes");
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

  async function notify(matter: Matter, channel: NotifyChannel) {
    if (!matter.recipientPhone) {
      setError("Este paquete no tiene teléfono para avisar.");
      return;
    }
    const text = packageNoticeText(matter);
    const url =
      channel === "whatsapp"
        ? whatsappUrl(matter.recipientPhone, text)
        : smsUrl(matter.recipientPhone, text);
    openNotify(url);
    setError(null);
    setBusy(true);
    try {
      await markMatterNotified(uid, matter, channel);
      setSaved((current) =>
        current?.id === matter.id
          ? { ...current, notifiedAt: Date.now(), notifiedVia: channel }
          : current,
      );
    } catch (caught) {
      setError(firebaseErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function toggleDelivered(matter: Matter) {
    setError(null);
    setBusy(true);
    try {
      await setMatterDelivered(uid, matter, matter.status !== "entregado");
      if (saved?.id === matter.id) setSaved(null);
    } catch (caught) {
      setError(firebaseErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function remove(matter: Matter) {
    setError(null);
    setBusy(true);
    try {
      await deleteMatter(uid, matter);
      setConfirmId(null);
      if (saved?.id === matter.id) setSaved(null);
    } catch (caught) {
      setError(firebaseErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <header>
        <h1 className="text-3xl font-bold">Asuntos</h1>
        <p className="mt-1 text-base text-stone-700 dark:text-stone-300">
          Registra lo que llega a garita, con fecha y hora, y avisa al destinatario.
        </p>
      </header>
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(18rem,26rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-4">
          <form onSubmit={onSubmit} className="flex flex-col gap-3">
            <ErrorNote message={error} />
            <label className="flex flex-col gap-2 text-base font-semibold">
              Número o serie del paquete
              <input
                value={packageCode}
                onChange={(event) => setPackageCode(event.target.value)}
                placeholder="1Z999AA10123456784"
                autoComplete="off"
                className={`${inputClass} h-14`}
              />
            </label>
            <label className="flex flex-col gap-2 text-base font-semibold">
              Destinatario
              <input
                value={recipientName}
                onChange={(event) => setRecipientName(event.target.value)}
                placeholder="Nombre de quien recibe"
                autoComplete="name"
                className={`${inputClass} h-14`}
              />
            </label>
            <label className="flex flex-col gap-2 text-base font-semibold">
              Teléfono para avisar
              <input
                value={recipientPhone}
                onChange={(event) => setRecipientPhone(event.target.value)}
                placeholder="600 111 222"
                inputMode="tel"
                autoComplete="tel"
                className={`${inputClass} h-14`}
              />
            </label>
            <label className="flex flex-col gap-2 text-base font-semibold">
              A nombre de quién está el número
              <input
                value={phoneOwnerName}
                onChange={(event) => setPhoneOwnerName(event.target.value)}
                placeholder="Si es distinto del destinatario"
                className={`${inputClass} h-14`}
              />
            </label>
            <label className="flex flex-col gap-2 text-base font-semibold">
              Empresa
              <input
                value={companyName}
                onChange={(event) => setCompanyName(event.target.value)}
                placeholder="Amazon, Correos, SEUR…"
                className={`${inputClass} h-14`}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-2 text-base font-semibold">
                Fecha
                {dateValue ? (
                  <DateField
                    value={dateValue}
                    syncKey={`${todayKey}-${dateFieldKey}`}
                    onCommit={setReceivedDate}
                    className={`${inputClass} h-14`}
                  />
                ) : (
                  <input type="date" disabled className={`${inputClass} h-14`} />
                )}
              </label>
              <label className="flex flex-col gap-2 text-base font-semibold">
                Hora
                <input
                  type="time"
                  value={timeValue}
                  onChange={(event) => setReceivedTime(event.target.value)}
                  className={`${inputClass} h-14`}
                />
              </label>
            </div>
            <button type="button" onClick={stampNow} className={`${secondaryButtonClass} w-full`}>
              Usar fecha y hora de ahora
            </button>
            {building === null ? (
              <button
                type="button"
                onClick={onConfigureBuilding}
                className={`${secondaryButtonClass} w-full`}
              >
                Configura el condominio para elegir portal, piso y puerta
              </button>
            ) : building ? (
              <div className="flex flex-col gap-3">
                <p className="text-base font-semibold">Dónde se entrega</p>
                <div className="flex flex-wrap gap-2">
                  <Chip
                    active={place === "vivienda"}
                    label="Departamento"
                    onClick={() => {
                      setPlace("vivienda");
                      setPortal((current) => current ?? portals[0] ?? null);
                    }}
                  />
                  {building.hasPortals ? (
                    <Chip
                      active={place === "portal"}
                      label="Solo portal"
                      onClick={() => {
                        setPlace("portal");
                        setPortal((current) => current ?? portals[0] ?? null);
                      }}
                    />
                  ) : null}
                  <Chip active={place === "ninguno"} label="Sin ubicación" onClick={() => setPlace("ninguno")} />
                </div>
                {building.hasPortals && (place === "portal" || place === "vivienda") ? (
                  <div className="flex flex-col gap-2">
                    <p className="text-base font-semibold">Portal</p>
                    <div className="flex flex-wrap gap-2">
                      {portals.map((item) => (
                        <Chip
                          key={item}
                          active={selectedPortal === item}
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
                      <p className="text-base font-semibold">Piso</p>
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
                      <p className="text-base font-semibold">Puerta</p>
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
              {busy ? "Guardando…" : "Guardar paquete"}
            </button>
          </form>
          {saved ? (
            <div className="rounded-2xl border-2 border-emerald-700 bg-emerald-50 p-4 dark:border-emerald-400 dark:bg-emerald-950">
              <p className="text-lg font-bold text-emerald-950 dark:text-emerald-50">
                Paquete guardado en garita
              </p>
              <p className="mt-1 text-base text-emerald-900 dark:text-emerald-100">
                {saved.recipientName} · {saved.packageCode}
              </p>
              <p className="text-base text-emerald-900 dark:text-emerald-100">
                {formatSpanishDateTime(saved.receivedDate, saved.receivedTime)}
              </p>
              {saved.recipientPhone ? (
                <div className="mt-3 flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => notify(saved, "whatsapp")}
                    className={primaryButtonClass}
                  >
                    <MessageCircle className="size-5" />
                    Avisar por WhatsApp
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => notify(saved, "sms")}
                    className={`${secondaryButtonClass} w-full`}
                  >
                    <Smartphone className="size-5" />
                    Avisar por SMS
                  </button>
                </div>
              ) : (
                <p className="mt-2 text-base text-emerald-900 dark:text-emerald-100">
                  No hay teléfono. Puedes avisar más tarde si lo añades en un nuevo registro.
                </p>
              )}
              <button
                type="button"
                onClick={() => setSaved(null)}
                className={`${secondaryButtonClass} mt-2 w-full`}
              >
                Seguir
              </button>
            </div>
          ) : null}
        </div>
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            <Chip
              wide
              active={filter === "pendientes"}
              label={`En garita (${pending.length})`}
              onClick={() => setFilter("pendientes")}
            />
            <Chip
              wide
              active={filter === "entregados"}
              label={`Entregados (${delivered.length})`}
              onClick={() => setFilter("entregados")}
            />
          </div>
          {matters === null ? (
            <p className="py-6 text-center text-lg text-stone-700 dark:text-stone-300">
              Cargando asuntos…
            </p>
          ) : visible.length === 0 ? (
            <p className="rounded-2xl border-2 border-dashed border-stone-400 px-4 py-8 text-center text-lg text-stone-800 dark:border-stone-500 dark:text-stone-200">
              {filter === "pendientes"
                ? "No hay paquetes pendientes en garita."
                : "Aún no hay paquetes entregados."}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {visible.map((matter) => (
                <li
                  key={matter.id}
                  className="rounded-2xl border-2 border-stone-300 bg-white p-4 dark:border-stone-600 dark:bg-stone-900"
                >
                  <p className="flex items-start gap-2 text-lg font-semibold leading-snug">
                    <Package className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                    <span>{matter.recipientName}</span>
                  </p>
                  <p className="mt-1 text-base font-medium text-stone-800 dark:text-stone-200">
                    {matter.packageCode}
                    {matter.companyName ? ` · ${matter.companyName}` : ""}
                  </p>
                  <p className="text-base text-stone-700 dark:text-stone-300">
                    {formatSpanishDateTime(matter.receivedDate, matter.receivedTime)}
                  </p>
                  {matter.location ? (
                    <p className="text-base text-stone-700 dark:text-stone-300">{matter.location}</p>
                  ) : null}
                  {matter.recipientPhone ? (
                    <p className="text-base text-stone-700 dark:text-stone-300">
                      {formatPhoneDisplay(matter.recipientPhone)}
                      {matter.phoneOwnerName ? ` · ${matter.phoneOwnerName}` : ""}
                    </p>
                  ) : null}
                  <p className="mt-1 text-base font-semibold text-emerald-800 dark:text-emerald-300">
                    {matter.notifiedAt
                      ? `Avisado por ${matter.notifiedVia === "sms" ? "SMS" : "WhatsApp"}`
                      : "Pendiente de avisar"}
                  </p>
                  {confirmId === matter.id ? (
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => remove(matter)}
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
                    <div className="mt-3 flex flex-col gap-2">
                      {matter.recipientPhone && matter.status === "recibido" ? (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => notify(matter, "whatsapp")}
                            className={secondaryButtonClass}
                          >
                            <MessageCircle className="size-5" />
                            WhatsApp
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => notify(matter, "sms")}
                            className={secondaryButtonClass}
                          >
                            <Smartphone className="size-5" />
                            SMS
                          </button>
                        </div>
                      ) : null}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => toggleDelivered(matter)}
                          className={secondaryButtonClass}
                        >
                          {matter.status === "entregado" ? "En garita" : "Entregado"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(matter.id)}
                          className={secondaryButtonClass}
                        >
                          Quitar
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
