"use client";

import { useEffect, useMemo, useState } from "react";
import { MessageCircle, Package, Smartphone } from "lucide-react";
import { DateField } from "@/components/DateField";
import { ErrorNote } from "@/components/ErrorNote";
import { portalLabels, unitLabels } from "@/lib/building";
import { residentPlace, residentsAt, searchResidents } from "@/lib/residents";
import {
  formatSpanishDateTime,
  isDateKey,
  nowTimeValue,
  toDateKey,
} from "@/lib/dates";
import { firebaseErrorMessage } from "@/lib/errors";
import {
  BUZON_LOCATION,
  formatPhoneDisplay,
  GARITA_LOCATION,
  matterHomeLabel,
  matterItemLabel,
  matterMailboxLabel,
  matterPickupLabel,
  matterSavedPlace,
  normalizePhone,
  packageNoticeText,
  smsUrl,
  whatsappUrl,
} from "@/lib/phone";
import {
  addMatter,
  deleteMatter,
  markMatterNotified,
  saveMatterReply,
  setMatterDelivered,
  subscribeBuilding,
  subscribeMatters,
  subscribeResidents,
} from "@/lib/tasks";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/lib/styles";
import type { BuildingConfig, Matter, MatterItemKind, NotifyChannel, Resident } from "@/lib/types";
import { useNowTime, useTodayKey } from "@/lib/useTodayKey";

type PlaceKind = "vivienda" | "buzon" | "garita";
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

function ReplyPanel({
  matter,
  draft,
  open,
  busy,
  onDraft,
  onOpen,
  onPaste,
  onSave,
}: {
  matter: Matter;
  draft: string;
  open: boolean;
  busy: boolean;
  onDraft: (value: string) => void;
  onOpen: () => void;
  onPaste: () => void;
  onSave: () => void;
}) {
  if (!matter.notifiedAt || matter.status !== "recibido") return null;
  return (
    <div className="mt-3 flex flex-col gap-2 rounded-2xl border-2 border-stone-300 bg-stone-50 p-3 dark:border-stone-600 dark:bg-stone-950">
      {matter.replyText ? (
        <div>
          <p className="text-base font-semibold text-stone-900 dark:text-stone-50">Respuesta del cliente</p>
          <p className="mt-1 whitespace-pre-wrap text-base text-stone-800 dark:text-stone-200">
            {matter.replyText}
          </p>
        </div>
      ) : (
        <p className="text-base font-semibold text-stone-900 dark:text-stone-50">
          Si el cliente responde por WhatsApp o SMS, guarda aquí su mensaje.
        </p>
      )}
      {open || !matter.replyText ? (
        <>
          <textarea
            value={draft}
            onChange={(event) => onDraft(event.target.value)}
            placeholder="Pega o escribe lo que contestó"
            rows={3}
            className={`${inputClass} min-h-24 py-3`}
          />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} onClick={onPaste} className={secondaryButtonClass}>
              Pegar respuesta
            </button>
            <button type="button" disabled={busy} onClick={onSave} className={primaryButtonClass}>
              Guardar respuesta
            </button>
          </div>
        </>
      ) : (
        <button type="button" onClick={onOpen} className={secondaryButtonClass}>
          Corregir respuesta
        </button>
      )}
    </div>
  );
}

export function MattersView({
  uid,
  onConfigureBuilding,
}: {
  uid: string;
  onConfigureBuilding: () => void;
}) {
  const [matters, setMatters] = useState<Matter[] | null>(null);
  const [residents, setResidents] = useState<Resident[] | null>(null);
  const [residentQuery, setResidentQuery] = useState("");
  const [pickPortal, setPickPortal] = useState<string | null>(null);
  const [pickFloor, setPickFloor] = useState<string | null>(null);
  const [pickUnit, setPickUnit] = useState<string | null>(null);
  const [building, setBuilding] = useState<BuildingConfig | null | undefined>(undefined);
  const [itemKind, setItemKind] = useState<MatterItemKind>("paquete");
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
  const [place, setPlace] = useState<PlaceKind>("garita");
  const [portal, setPortal] = useState<string | null>(null);
  const [floor, setFloor] = useState<string | null>(null);
  const [unit, setUnit] = useState<string | null>(null);
  const [filter, setFilter] = useState<ListFilter>("pendientes");
  const [saved, setSaved] = useState<Matter | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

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
    return subscribeResidents(
      uid,
      (next) => setResidents(next),
      (caught) => {
        setError(firebaseErrorMessage(caught));
        setResidents((current) => current ?? []);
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
  const savedLive = saved ? ((matters ?? []).find((item) => item.id === saved.id) ?? saved) : null;
  const waitingReplies = pending.filter((item) => item.notifiedAt && !item.replyText);
  const residentList = residents ?? [];
  const selectedPickPortal = pickPortal ?? portals[0] ?? null;
  const placeResidents =
    place === "vivienda" || place === "buzon"
      ? residentsAt(residentList, building?.hasPortals ? selectedPortal : null, floor, unit)
      : [];
  const pickedResidents = residentsAt(
    residentList,
    building?.hasPortals ? selectedPickPortal : null,
    pickFloor,
    pickUnit,
  );
  const searchedResidents = searchResidents(residentList, residentQuery);

  function applyResident(resident: Resident) {
    setRecipientName(resident.name);
    setRecipientPhone(
      resident.phone?.startsWith("34") && resident.phone.length === 11
        ? resident.phone.slice(2)
        : resident.phone ?? "",
    );
    setPhoneOwnerName("");
    setResidentQuery("");
    setPickPortal(resident.portal);
    setPickFloor(resident.floor);
    setPickUnit(resident.unit);
    if (place === "vivienda" || place === "buzon") {
      setPortal(resident.portal);
      setFloor(resident.floor);
      setUnit(resident.unit);
    }
  }

  function resetPlace() {
    setPlace("garita");
    setPortal(null);
    setFloor(null);
    setUnit(null);
  }

  function dwellingLabel(): string | null {
    if (!building || !floor || !unit) return null;
    if (building.hasPortals && !selectedPortal) return null;
    return selectedPortal
      ? `${selectedPortal} · ${floor} · Puerta ${unit}`
      : `${floor} · Puerta ${unit}`;
  }

  function locationLabel(): string {
    if (place === "garita") return GARITA_LOCATION;
    const dwelling = dwellingLabel();
    if (place === "buzon") {
      if (dwelling) return `${BUZON_LOCATION} · ${dwelling}`;
      return building?.hasPortals && selectedPortal
        ? `${BUZON_LOCATION} · ${selectedPortal}`
        : BUZON_LOCATION;
    }
    if (!building) return GARITA_LOCATION;
    if (place === "vivienda" && dwelling) return dwelling;
    return GARITA_LOCATION;
  }

  function stampNow() {
    const now = new Date();
    setReceivedDate(toDateKey(now));
    setReceivedTime(nowTimeValue(now));
    setDateFieldKey((key) => key + 1);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (itemKind === "paquete" && !packageCode.trim()) {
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
    if (
      (place === "buzon" || place === "vivienda") &&
      building &&
      ((building.hasPortals && !selectedPortal) || !floor || !unit)
    ) {
      setError(
        place === "buzon"
          ? building.hasPortals
            ? "Elige portal, piso y puerta del buzón."
            : "Elige piso y puerta del buzón."
          : building.hasPortals
            ? "Elige portal, piso y puerta."
            : "Elige piso y puerta.",
      );
      return;
    }
    const location = locationLabel();
    setError(null);
    setBusy(true);
    try {
      const id = await addMatter(uid, {
        itemKind,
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
        itemKind,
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
        replyText: null,
        replyAt: null,
        createdAt: Date.now(),
      });
      setItemKind("paquete");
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
      setError("Este envío no tiene teléfono para avisar.");
      return;
    }
    const text = packageNoticeText(matter, building?.conciergeCompany);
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
      setReplyOpenId(matter.id);
      setReplyDrafts((current) => ({ ...current, [matter.id]: current[matter.id] ?? matter.replyText ?? "" }));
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

  function replyDraft(matter: Matter) {
    return replyDrafts[matter.id] ?? matter.replyText ?? "";
  }

  async function pasteReply(matter: Matter) {
    setError(null);
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        setError("El portapapeles está vacío. Copia la respuesta del cliente y vuelve a pulsar Pegar.");
        return;
      }
      setReplyOpenId(matter.id);
      setReplyDrafts((current) => ({ ...current, [matter.id]: text }));
    } catch {
      setError("No se pudo leer el portapapeles. Pega o escribe la respuesta a mano.");
      setReplyOpenId(matter.id);
    }
  }

  async function storeReply(matter: Matter) {
    const text = replyDraft(matter).trim();
    if (!text) {
      setError("Pega o escribe la respuesta del cliente.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await saveMatterReply(uid, matter, text);
      setReplyDrafts((current) => ({ ...current, [matter.id]: text }));
      setReplyOpenId(null);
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
          Registra lo que llega, indica dónde puede recogerlo el cliente y avísale con esos datos.
        </p>
      </header>
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(18rem,26rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-4">
          <form onSubmit={onSubmit} className="flex flex-col gap-3">
            <ErrorNote message={error} />
            <div className="flex flex-col gap-2">
              <p className="text-base font-semibold">Qué ha llegado</p>
              <div className="grid grid-cols-3 gap-2">
                {(["sobre", "carta", "paquete"] as const).map((kind) => (
                  <Chip
                    key={kind}
                    wide
                    active={itemKind === kind}
                    label={matterItemLabel(kind)}
                    onClick={() => setItemKind(kind)}
                  />
                ))}
              </div>
            </div>
            <label className="flex flex-col gap-2 text-base font-semibold">
              {itemKind === "paquete" ? "Número o serie del paquete" : "Número o referencia, si lo tiene"}
              <input
                value={packageCode}
                onChange={(event) => setPackageCode(event.target.value)}
                placeholder={itemKind === "paquete" ? "1Z999AA10123456784" : "Opcional"}
                autoComplete="off"
                className={`${inputClass} h-14`}
              />
            </label>
            <div className="flex flex-col gap-3 rounded-2xl border-2 border-stone-300 p-3 dark:border-stone-600">
              <p className="text-base font-semibold">Inquilino</p>
              <label className="flex flex-col gap-2 text-base font-semibold">
                Buscar inquilino
                <input
                  value={residentQuery}
                  onChange={(event) => setResidentQuery(event.target.value)}
                  placeholder="Nombre, teléfono o puerta"
                  autoComplete="off"
                  className={`${inputClass} h-14`}
                />
              </label>
              {searchedResidents.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {searchedResidents.slice(0, 8).map((resident) => (
                    <button
                      key={resident.id}
                      type="button"
                      onClick={() => applyResident(resident)}
                      className={`${secondaryButtonClass} h-auto min-h-14 w-full flex-col items-start px-4 py-3 text-left`}
                    >
                      <span>{resident.name}</span>
                      <span className="text-sm font-medium text-stone-700 dark:text-stone-300">
                        {residentPlace(resident)}
                        {resident.phone ? ` · ${formatPhoneDisplay(resident.phone)}` : ""}
                      </span>
                    </button>
                  ))}
                </div>
              ) : residentQuery.trim() && residents !== null ? (
                <p className="text-base text-stone-700 dark:text-stone-300">
                  No hay inquilinos con esa búsqueda.
                </p>
              ) : null}
              {building ? (
                <>
                  {building.hasPortals ? (
                    <div className="flex flex-col gap-2">
                      <p className="text-base font-semibold">Portal</p>
                      <div className="flex flex-wrap gap-2">
                        {portals.map((item) => (
                          <Chip
                            key={item}
                            active={selectedPickPortal === item}
                            label={item}
                            onClick={() => {
                              setPickPortal(item);
                              setPickUnit(null);
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  ) : null}
                  <div className="flex flex-col gap-2">
                    <p className="text-base font-semibold">Piso</p>
                    <div className="flex flex-wrap gap-2">
                      {floors.map((item) => (
                        <Chip
                          key={item}
                          active={pickFloor === item}
                          label={item}
                          onClick={() => {
                            setPickFloor(item);
                            setPickUnit(null);
                          }}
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
                          active={pickUnit === item}
                          label={item}
                          onClick={() => setPickUnit(item)}
                        />
                      ))}
                    </div>
                  </div>
                  {residents === null ? (
                    <p className="text-base text-stone-700 dark:text-stone-300">Cargando inquilinos…</p>
                  ) : residentList.length === 0 ? (
                    <p className="text-base text-stone-700 dark:text-stone-300">
                      Aún no hay inquilinos. Añádelos en la sección Inquilinos.
                    </p>
                  ) : pickFloor && pickUnit ? (
                    pickedResidents.length > 0 ? (
                      <div className="flex flex-col gap-2">
                        <p className="text-base font-semibold">Elige a quién avisar</p>
                        {pickedResidents.map((resident) => (
                          <button
                            key={resident.id}
                            type="button"
                            aria-pressed={recipientName === resident.name}
                            onClick={() => applyResident(resident)}
                            className={`${secondaryButtonClass} h-auto min-h-14 w-full flex-col items-start px-4 py-3 text-left ${
                              recipientName === resident.name
                                ? "border-emerald-700 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950"
                                : ""
                            }`}
                          >
                            <span>{resident.name}</span>
                            <span className="text-sm font-medium text-stone-700 dark:text-stone-300">
                              {resident.phone ? formatPhoneDisplay(resident.phone) : "Sin teléfono"}
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-base text-stone-700 dark:text-stone-300">
                        No hay inquilinos guardados en esta puerta.
                      </p>
                    )
                  ) : (
                    <p className="text-base text-stone-700 dark:text-stone-300">
                      {building.hasPortals
                        ? "Elige portal, piso y puerta para ver a los inquilinos."
                        : "Elige piso y puerta para ver a los inquilinos."}
                    </p>
                  )}
                </>
              ) : building === null ? (
                <button type="button" onClick={onConfigureBuilding} className={primaryButtonClass}>
                  Configura el condominio para elegir al inquilino
                </button>
              ) : null}
            </div>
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
              <div className="flex flex-col gap-3">
                <p className="text-base font-semibold">Dónde puede recogerlo</p>
                <div className="flex flex-wrap gap-2">
                  <Chip active={place === "garita"} label="Garita" onClick={() => setPlace("garita")} />
                  <Chip active={place === "buzon"} label="Buzón" onClick={() => setPlace("buzon")} />
                </div>
                <button
                  type="button"
                  onClick={onConfigureBuilding}
                  className={`${secondaryButtonClass} w-full`}
                >
                  Configura el condominio para indicar el departamento o el buzón
                </button>
              </div>
            ) : building ? (
              <div className="flex flex-col gap-3">
                <p className="text-base font-semibold">Dónde puede recogerlo</p>
                <p className="text-base text-stone-700 dark:text-stone-300">
                  Garita: está en garita. Departamento: se lo dejaste allí. Buzón: marca portal, piso y puerta; lo puede retirar allí.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Chip
                    active={place === "garita"}
                    label="Garita"
                    onClick={() => setPlace("garita")}
                  />
                  <Chip
                    active={place === "vivienda"}
                    label="Departamento"
                    onClick={() => {
                      setPlace("vivienda");
                      setPortal((current) => current ?? portals[0] ?? null);
                    }}
                  />
                  <Chip
                    active={place === "buzon"}
                    label="Buzón"
                    onClick={() => {
                      setPlace("buzon");
                      setPortal((current) => current ?? portals[0] ?? null);
                    }}
                  />
                </div>
                {building.hasPortals && (place === "buzon" || place === "vivienda") ? (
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
                {place === "vivienda" || place === "buzon" ? (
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
            {placeResidents.length > 0 ? (
              <div className="flex flex-col gap-2">
                <p className="text-base font-semibold">Inquilinos de esta puerta</p>
                {placeResidents.map((resident) => (
                  <button
                    key={resident.id}
                    type="button"
                    onClick={() => applyResident(resident)}
                    className={`${secondaryButtonClass} h-auto min-h-14 w-full flex-col items-start px-4 py-3 text-left`}
                  >
                    <span>{resident.name}</span>
                    <span className="text-sm font-medium text-stone-700 dark:text-stone-300">
                      {resident.phone ? formatPhoneDisplay(resident.phone) : "Sin teléfono"}
                    </span>
                  </button>
                ))}
              </div>
            ) : place === "vivienda" || place === "buzon" ? (
              floor && unit ? (
                <p className="text-base text-stone-700 dark:text-stone-300">
                  No hay inquilinos guardados en esta puerta.
                </p>
              ) : null
            ) : null}
            <button type="submit" disabled={busy} className={primaryButtonClass}>
              {busy ? "Guardando…" : `Guardar ${matterItemLabel(itemKind).toLowerCase()}`}
            </button>
          </form>
          {savedLive ? (
            <div className="rounded-2xl border-2 border-emerald-700 bg-emerald-50 p-4 dark:border-emerald-400 dark:bg-emerald-950">
              <p className="text-lg font-bold text-emerald-950 dark:text-emerald-50">
                {matterItemLabel(savedLive.itemKind)}{" "}
                {savedLive.itemKind === "carta" ? "guardada" : "guardado"}{" "}
                {matterSavedPlace(savedLive.location)}
              </p>
              <p className="mt-1 text-base text-emerald-900 dark:text-emerald-100">
                {savedLive.recipientName}
                {savedLive.packageCode ? ` · ${savedLive.packageCode}` : ""}
              </p>
              <p className="text-base text-emerald-900 dark:text-emerald-100">
                {formatSpanishDateTime(savedLive.receivedDate, savedLive.receivedTime)}
              </p>
              <p className="text-base text-emerald-900 dark:text-emerald-100">
                Recogida: {matterPickupLabel(savedLive.location)}
              </p>
              {matterHomeLabel(savedLive.location) ? (
                <p className="text-base text-emerald-900 dark:text-emerald-100">
                  Departamento: {matterHomeLabel(savedLive.location)}
                </p>
              ) : null}
              {matterMailboxLabel(savedLive.location) ? (
                <p className="text-base text-emerald-900 dark:text-emerald-100">
                  Buzón: {matterMailboxLabel(savedLive.location)}
                </p>
              ) : null}
              {savedLive.recipientPhone ? (
                <div className="mt-3 flex flex-col gap-2">
                  <p className="text-base font-semibold text-emerald-950 dark:text-emerald-50">
                    Mensaje que se enviará
                  </p>
                  <p className="whitespace-pre-wrap rounded-2xl border-2 border-emerald-700 bg-white px-3 py-3 text-base text-stone-900 dark:border-emerald-400 dark:bg-stone-950 dark:text-stone-50">
                    {packageNoticeText(savedLive, building?.conciergeCompany)}
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => notify(savedLive, "whatsapp")}
                    className={primaryButtonClass}
                  >
                    <MessageCircle className="size-5" />
                    Avisar por WhatsApp
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => notify(savedLive, "sms")}
                    className={`${secondaryButtonClass} w-full`}
                  >
                    <Smartphone className="size-5" />
                    Avisar por SMS
                  </button>
                </div>
              ) : (
                <p className="mt-2 text-base text-emerald-900 dark:text-emerald-100">
                  No hay teléfono. Queda registrado dónde puede recogerlo y podrás avisar si añades el número.
                </p>
              )}
              {savedLive.notifiedAt ? (
                <p className="mt-3 text-base text-emerald-900 dark:text-emerald-100">
                  Cuando el cliente responda, guarda su mensaje en el envío de la lista.
                </p>
              ) : null}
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
          <header>
            <h2 className="text-2xl font-bold">Por recoger</h2>
            <p className="mt-1 text-base text-stone-700 dark:text-stone-300">
              Cada envío indica si está en garita, en el departamento o en el buzón.
            </p>
          </header>
          {waitingReplies.length > 0 ? (
            <p className="rounded-2xl border-2 border-amber-700 bg-amber-50 px-4 py-3 text-base font-semibold text-amber-950 dark:border-amber-300 dark:bg-amber-950 dark:text-amber-50">
              {waitingReplies.length === 1
                ? "Hay 1 envío avisado esperando respuesta del cliente."
                : `Hay ${waitingReplies.length} envíos avisados esperando respuesta del cliente.`}
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <Chip
              wide
              active={filter === "pendientes"}
              label={`Pendientes (${pending.length})`}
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
                ? "No hay envíos pendientes."
                : "Aún no hay envíos entregados."}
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
                    {matterItemLabel(matter.itemKind)}
                    {matter.packageCode ? ` · ${matter.packageCode}` : ""}
                    {matter.companyName ? ` · ${matter.companyName}` : ""}
                  </p>
                  <p className="text-base text-stone-700 dark:text-stone-300">
                    {formatSpanishDateTime(matter.receivedDate, matter.receivedTime)}
                  </p>
                  <p className="text-base text-stone-700 dark:text-stone-300">
                    Recogida: {matterPickupLabel(matter.location)}
                  </p>
                  {matterHomeLabel(matter.location) ? (
                    <p className="text-base text-stone-700 dark:text-stone-300">
                      Departamento: {matterHomeLabel(matter.location)}
                    </p>
                  ) : null}
                  {matterMailboxLabel(matter.location) ? (
                    <p className="text-base text-stone-700 dark:text-stone-300">
                      Buzón: {matterMailboxLabel(matter.location)}
                    </p>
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
                  {matter.replyText ? (
                    <p className="mt-1 text-base font-semibold text-stone-900 dark:text-stone-50">
                      El cliente respondió
                    </p>
                  ) : null}
                  <ReplyPanel
                    matter={matter}
                    draft={replyDraft(matter)}
                    open={replyOpenId === matter.id}
                    busy={busy}
                    onDraft={(value) =>
                      setReplyDrafts((current) => ({ ...current, [matter.id]: value }))
                    }
                    onOpen={() => {
                      setReplyOpenId(matter.id);
                      setReplyDrafts((current) => ({
                        ...current,
                        [matter.id]: current[matter.id] ?? matter.replyText ?? "",
                      }));
                    }}
                    onPaste={() => pasteReply(matter)}
                    onSave={() => storeReply(matter)}
                  />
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
                          {matter.status === "entregado" ? "Pendiente" : "Entregado"}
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
