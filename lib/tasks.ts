import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  writeBatch,
  type DocumentData,
} from "firebase/firestore";
import { describeBuilding, normalizeBuilding } from "@/lib/building";
import {
  combineDateTime,
  describeSchedule,
  formatSpanishDateTime,
  isDateKey,
  isTimeValue,
  timeSlotLabel,
  toDateKey,
} from "@/lib/dates";
import { getFirebaseServices } from "@/lib/firebase";
import { normalizePhone } from "@/lib/phone";
import type {
  BuildingConfig,
  Incident,
  Matter,
  MatterDraft,
  NotifyChannel,
  Routine,
  RoutineDraft,
  TimeSlot,
  Warning,
} from "@/lib/types";

type RecordDraft = {
  kind: string;
  summary: string;
  date: string | null;
  title: string;
  detail: string | null;
  refId: string | null;
};

function isActive(data: DocumentData): boolean {
  return data.archived !== true;
}

function scheduleDetail(task: Pick<Routine, "timeSlot" | "days" | "oneTimeDate">): string {
  const slot = timeSlotLabel(task.timeSlot);
  const schedule = describeSchedule(task);
  return slot ? `${slot} · ${schedule}` : schedule;
}

async function commitWithRecord(
  uid: string,
  apply: (batch: ReturnType<typeof writeBatch>) => void,
  record: RecordDraft,
) {
  const { db } = getFirebaseServices();
  const batch = writeBatch(db);
  apply(batch);
  batch.set(doc(collection(db, "users", uid, "records")), {
    ...record,
    createdAt: Date.now(),
  });
  await batch.commit();
}

function asRoutine(id: string, data: DocumentData): Routine {
  const timeSlot: TimeSlot | null =
    data.timeSlot === "manana" || data.timeSlot === "tarde" ? data.timeSlot : null;
  const days = Array.isArray(data.days)
    ? data.days.filter(
        (day): day is number => typeof day === "number" && day >= 0 && day <= 6,
      )
    : [];
  return {
    id,
    title: typeof data.title === "string" ? data.title : "",
    timeSlot,
    days,
    oneTimeDate:
      typeof data.oneTimeDate === "string" && data.oneTimeDate
        ? data.oneTimeDate
        : null,
    createdAt: typeof data.createdAt === "number" ? data.createdAt : 0,
  };
}

function asIncident(id: string, data: DocumentData): Incident {
  return {
    id,
    text: typeof data.text === "string" ? data.text : "",
    location: typeof data.location === "string" && data.location ? data.location : null,
    resolved: data.resolved === true,
    createdAt: typeof data.createdAt === "number" ? data.createdAt : 0,
  };
}

export function subscribeRoutines(
  uid: string,
  onData: (routines: Routine[]) => void,
  onError: (error: unknown) => void,
) {
  const { db } = getFirebaseServices();
  return onSnapshot(
    collection(db, "users", uid, "routines"),
    (snap) => {
      const routines = snap.docs
        .filter((item) => isActive(item.data()))
        .map((item) => asRoutine(item.id, item.data()));
      routines.sort(
        (a, b) => b.createdAt - a.createdAt || a.title.localeCompare(b.title, "es"),
      );
      onData(routines);
    },
    (error) => onError(error),
  );
}

export function subscribeCompletions(
  uid: string,
  date: string,
  onData: (ids: Set<string>) => void,
  onError: (error: unknown) => void,
) {
  const { db } = getFirebaseServices();
  const completions = query(
    collection(db, "users", uid, "completions"),
    where("date", "==", date),
  );
  return onSnapshot(
    completions,
    (snap) => {
      onData(
        new Set(
          snap.docs
            .filter((item) => item.data().completed !== false)
            .map((item) => String(item.data().routineId ?? "")),
        ),
      );
    },
    (error) => onError(error),
  );
}

export async function setTaskCompleted(
  uid: string,
  task: Pick<Routine, "id" | "title" | "timeSlot" | "days" | "oneTimeDate">,
  date: string,
  completed: boolean,
) {
  const { db } = getFirebaseServices();
  const ref = doc(db, "users", uid, "completions", `${task.id}_${date}`);
  const now = Date.now();
  const detail = scheduleDetail(task);
  await commitWithRecord(
    uid,
    (batch) => {
      batch.set(ref, {
        routineId: task.id,
        date,
        title: task.title,
        timeSlot: task.timeSlot,
        days: task.days,
        oneTimeDate: task.oneTimeDate,
        schedule: detail,
        completed,
        completedAt: completed ? now : null,
        updatedAt: now,
      });
    },
    {
      kind: completed ? "tarea_completada" : "tarea_desmarcada",
      summary: completed
        ? `Tarea completada: ${task.title}`
        : `Tarea desmarcada: ${task.title}`,
      date,
      title: task.title,
      detail,
      refId: task.id,
    },
  );
}

export async function saveRoutine(uid: string, draft: RoutineDraft, id?: string) {
  const title = draft.title.trim();
  if (!title) throw new Error("Escribe un título.");
  const oneTimeDate = draft.oneTimeDate;
  const days = oneTimeDate
    ? []
    : Array.from(new Set(draft.days)).filter((day) => day >= 0 && day <= 6);
  if (oneTimeDate && !isDateKey(oneTimeDate)) {
    throw new Error("Elige una fecha válida.");
  }
  if (!oneTimeDate && days.length === 0) {
    throw new Error("Elige al menos un día.");
  }
  const { db } = getFirebaseServices();
  const payload = {
    title,
    timeSlot: draft.timeSlot,
    days,
    oneTimeDate,
    archived: false,
  };
  const detail = scheduleDetail({
    timeSlot: draft.timeSlot,
    days,
    oneTimeDate,
  });
  if (id) {
    await commitWithRecord(
      uid,
      (batch) => {
        batch.update(doc(db, "users", uid, "routines", id), payload);
      },
      {
        kind: "tarea_actualizada",
        summary: `Tarea actualizada: ${title}`,
        date: oneTimeDate,
        title,
        detail,
        refId: id,
      },
    );
    return id;
  }
  const ref = doc(collection(db, "users", uid, "routines"));
  await commitWithRecord(
    uid,
    (batch) => {
      batch.set(ref, {
        ...payload,
        createdAt: Date.now(),
      });
    },
    {
      kind: "tarea_creada",
      summary: `Tarea creada: ${title}`,
      date: oneTimeDate,
      title,
      detail,
      refId: ref.id,
    },
  );
  return ref.id;
}

export async function deleteRoutine(
  uid: string,
  routine: Pick<Routine, "id" | "title" | "timeSlot" | "days" | "oneTimeDate">,
) {
  const { db } = getFirebaseServices();
  await commitWithRecord(
    uid,
    (batch) => {
      batch.update(doc(db, "users", uid, "routines", routine.id), {
        archived: true,
        archivedAt: Date.now(),
      });
    },
    {
      kind: "tarea_archivada",
      summary: `Tarea quitada de la lista: ${routine.title}`,
      date: routine.oneTimeDate,
      title: routine.title,
      detail: scheduleDetail(routine),
      refId: routine.id,
    },
  );
}

export function subscribeIncidents(
  uid: string,
  onData: (incidents: Incident[]) => void,
  onError: (error: unknown) => void,
) {
  const { db } = getFirebaseServices();
  return onSnapshot(
    collection(db, "users", uid, "incidents"),
    (snap) => {
      const incidents = snap.docs
        .filter((item) => isActive(item.data()))
        .map((item) => asIncident(item.id, item.data()));
      incidents.sort((a, b) => {
        if (a.resolved !== b.resolved) return a.resolved ? 1 : -1;
        return b.createdAt - a.createdAt;
      });
      onData(incidents);
    },
    (error) => onError(error),
  );
}

export async function addIncident(uid: string, text: string, location: string | null) {
  const clean = text.trim();
  if (!clean) throw new Error("Escribe un aviso.");
  const place = location?.trim() || null;
  const { db } = getFirebaseServices();
  const ref = doc(collection(db, "users", uid, "incidents"));
  await commitWithRecord(
    uid,
    (batch) => {
      batch.set(ref, {
        text: clean,
        location: place,
        resolved: false,
        resolvedAt: null,
        archived: false,
        createdAt: Date.now(),
      });
    },
    {
      kind: "incidencia_creada",
      summary: place ? `Incidencia: ${clean} · ${place}` : `Incidencia: ${clean}`,
      date: toDateKey(new Date()),
      title: clean,
      detail: place,
      refId: ref.id,
    },
  );
}

export async function setIncidentResolved(
  uid: string,
  incident: Pick<Incident, "id" | "text" | "location">,
  resolved: boolean,
) {
  const { db } = getFirebaseServices();
  const now = Date.now();
  await commitWithRecord(
    uid,
    (batch) => {
      batch.update(doc(db, "users", uid, "incidents", incident.id), {
        resolved,
        resolvedAt: resolved ? now : null,
      });
    },
    {
      kind: resolved ? "incidencia_resuelta" : "incidencia_reabierta",
      summary: resolved
        ? `Incidencia resuelta: ${incident.text}`
        : `Incidencia reabierta: ${incident.text}`,
      date: toDateKey(new Date()),
      title: incident.text,
      detail: incident.location,
      refId: incident.id,
    },
  );
}

export async function deleteIncident(
  uid: string,
  incident: Pick<Incident, "id" | "text" | "location">,
) {
  const { db } = getFirebaseServices();
  await commitWithRecord(
    uid,
    (batch) => {
      batch.update(doc(db, "users", uid, "incidents", incident.id), {
        archived: true,
        archivedAt: Date.now(),
      });
    },
    {
      kind: "incidencia_archivada",
      summary: `Incidencia quitada de la lista: ${incident.text}`,
      date: toDateKey(new Date()),
      title: incident.text,
      detail: incident.location,
      refId: incident.id,
    },
  );
}

function asWarning(id: string, data: DocumentData): Warning {
  return {
    id,
    text: typeof data.text === "string" ? data.text : "",
    createdAt: typeof data.createdAt === "number" ? data.createdAt : 0,
  };
}

export function subscribeWarnings(
  uid: string,
  onData: (warnings: Warning[]) => void,
  onError: (error: unknown) => void,
) {
  const { db } = getFirebaseServices();
  return onSnapshot(
    collection(db, "users", uid, "warnings"),
    (snap) => {
      const warnings = snap.docs
        .filter((item) => isActive(item.data()))
        .map((item) => asWarning(item.id, item.data()));
      warnings.sort((a, b) => a.createdAt - b.createdAt);
      onData(warnings);
    },
    (error) => onError(error),
  );
}

export async function addWarning(uid: string, text: string) {
  const clean = text.trim();
  if (!clean) throw new Error("Escribe una advertencia.");
  const { db } = getFirebaseServices();
  const ref = doc(collection(db, "users", uid, "warnings"));
  await commitWithRecord(
    uid,
    (batch) => {
      batch.set(ref, {
        text: clean,
        archived: false,
        createdAt: Date.now(),
      });
    },
    {
      kind: "advertencia_creada",
      summary: `Advertencia: ${clean}`,
      date: toDateKey(new Date()),
      title: clean,
      detail: null,
      refId: ref.id,
    },
  );
}

export async function deleteWarning(uid: string, warning: Pick<Warning, "id" | "text">) {
  const { db } = getFirebaseServices();
  await commitWithRecord(
    uid,
    (batch) => {
      batch.update(doc(db, "users", uid, "warnings", warning.id), {
        archived: true,
        archivedAt: Date.now(),
      });
    },
    {
      kind: "advertencia_archivada",
      summary: `Advertencia quitada: ${warning.text}`,
      date: toDateKey(new Date()),
      title: warning.text,
      detail: null,
      refId: warning.id,
    },
  );
}

export function subscribeBuilding(
  uid: string,
  onData: (config: BuildingConfig | null) => void,
  onError: (error: unknown) => void,
) {
  const { db } = getFirebaseServices();
  return onSnapshot(
    doc(db, "users", uid, "settings", "building"),
    (snap) => {
      onData(snap.exists() ? normalizeBuilding(snap.data()) : null);
    },
    (error) => onError(error),
  );
}

export async function saveBuilding(uid: string, config: BuildingConfig) {
  const clean = normalizeBuilding(config);
  const { db } = getFirebaseServices();
  const summary = describeBuilding(clean);
  await commitWithRecord(
    uid,
    (batch) => {
      batch.set(doc(db, "users", uid, "settings", "building"), {
        ...clean,
        updatedAt: Date.now(),
      });
    },
    {
      kind: "condominio_guardado",
      summary: `Condominio guardado: ${summary}`,
      date: toDateKey(new Date()),
      title: summary,
      detail: clean.hasGarage ? "Con garaje" : "Sin garaje",
      refId: "building",
    },
  );
}

function asMatter(id: string, data: DocumentData): Matter {
  const notifiedVia: NotifyChannel | null =
    data.notifiedVia === "whatsapp" || data.notifiedVia === "sms" ? data.notifiedVia : null;
  return {
    id,
    packageCode: typeof data.packageCode === "string" ? data.packageCode : "",
    companyName:
      typeof data.companyName === "string" && data.companyName ? data.companyName : null,
    recipientName: typeof data.recipientName === "string" ? data.recipientName : "",
    recipientPhone:
      typeof data.recipientPhone === "string" && data.recipientPhone
        ? data.recipientPhone
        : null,
    phoneOwnerName:
      typeof data.phoneOwnerName === "string" && data.phoneOwnerName
        ? data.phoneOwnerName
        : null,
    location: typeof data.location === "string" && data.location ? data.location : null,
    receivedDate:
      typeof data.receivedDate === "string" && data.receivedDate ? data.receivedDate : "",
    receivedTime:
      typeof data.receivedTime === "string" && data.receivedTime ? data.receivedTime : "",
    receivedAt: typeof data.receivedAt === "number" ? data.receivedAt : 0,
    status: data.status === "entregado" ? "entregado" : "recibido",
    deliveredAt: typeof data.deliveredAt === "number" ? data.deliveredAt : null,
    notifiedAt: typeof data.notifiedAt === "number" ? data.notifiedAt : null,
    notifiedVia,
    createdAt: typeof data.createdAt === "number" ? data.createdAt : 0,
  };
}

export function subscribeMatters(
  uid: string,
  onData: (matters: Matter[]) => void,
  onError: (error: unknown) => void,
) {
  const { db } = getFirebaseServices();
  return onSnapshot(
    collection(db, "users", uid, "matters"),
    (snap) => {
      const matters = snap.docs
        .filter((item) => isActive(item.data()))
        .map((item) => asMatter(item.id, item.data()));
      matters.sort((a, b) => {
        if (a.status !== b.status) return a.status === "recibido" ? -1 : 1;
        return b.receivedAt - a.receivedAt || b.createdAt - a.createdAt;
      });
      onData(matters);
    },
    (error) => onError(error),
  );
}

export async function addMatter(uid: string, draft: MatterDraft) {
  const packageCode = draft.packageCode.trim();
  const recipientName = draft.recipientName.trim();
  const companyName = draft.companyName.trim() || null;
  const phoneOwnerName = draft.phoneOwnerName.trim() || null;
  const location = draft.location?.trim() || null;
  if (!packageCode) throw new Error("Escribe el número o la serie del paquete.");
  if (!recipientName) throw new Error("Escribe el nombre del destinatario.");
  if (!isDateKey(draft.receivedDate) || !isTimeValue(draft.receivedTime)) {
    throw new Error("Indica la fecha y la hora de recepción.");
  }
  const recipientPhone = draft.recipientPhone.trim()
    ? normalizePhone(draft.recipientPhone)
    : null;
  if (draft.recipientPhone.trim() && !recipientPhone) {
    throw new Error("El teléfono no es válido. Usa 9 cifras o el prefijo del país.");
  }
  const receivedAt = combineDateTime(draft.receivedDate, draft.receivedTime);
  const { db } = getFirebaseServices();
  const ref = doc(collection(db, "users", uid, "matters"));
  const when = formatSpanishDateTime(draft.receivedDate, draft.receivedTime);
  await commitWithRecord(
    uid,
    (batch) => {
      batch.set(ref, {
        kind: "paquete",
        packageCode,
        companyName,
        recipientName,
        recipientPhone,
        phoneOwnerName,
        location,
        receivedDate: draft.receivedDate,
        receivedTime: draft.receivedTime,
        receivedAt,
        status: "recibido",
        deliveredAt: null,
        notifiedAt: null,
        notifiedVia: null,
        archived: false,
        createdAt: Date.now(),
      });
    },
    {
      kind: "paquete_recibido",
      summary: `Paquete recibido: ${packageCode} · ${recipientName}`,
      date: draft.receivedDate,
      title: recipientName,
      detail: [packageCode, companyName, location, when].filter(Boolean).join(" · "),
      refId: ref.id,
    },
  );
  return ref.id;
}

export async function markMatterNotified(
  uid: string,
  matter: Pick<Matter, "id" | "recipientName" | "packageCode" | "receivedDate">,
  channel: NotifyChannel,
) {
  const { db } = getFirebaseServices();
  const now = Date.now();
  const via = channel === "whatsapp" ? "WhatsApp" : "SMS";
  await commitWithRecord(
    uid,
    (batch) => {
      batch.update(doc(db, "users", uid, "matters", matter.id), {
        notifiedAt: now,
        notifiedVia: channel,
      });
    },
    {
      kind: "paquete_avisado",
      summary: `Aviso por ${via}: ${matter.recipientName} · ${matter.packageCode}`,
      date: matter.receivedDate,
      title: matter.recipientName,
      detail: via,
      refId: matter.id,
    },
  );
}

export async function setMatterDelivered(
  uid: string,
  matter: Pick<Matter, "id" | "recipientName" | "packageCode" | "receivedDate">,
  delivered: boolean,
) {
  const { db } = getFirebaseServices();
  await commitWithRecord(
    uid,
    (batch) => {
      batch.update(doc(db, "users", uid, "matters", matter.id), {
        status: delivered ? "entregado" : "recibido",
        deliveredAt: delivered ? Date.now() : null,
      });
    },
    {
      kind: delivered ? "paquete_entregado" : "paquete_reabierto",
      summary: delivered
        ? `Paquete entregado: ${matter.packageCode} · ${matter.recipientName}`
        : `Paquete de nuevo en garita: ${matter.packageCode} · ${matter.recipientName}`,
      date: matter.receivedDate,
      title: matter.recipientName,
      detail: matter.packageCode,
      refId: matter.id,
    },
  );
}

export async function deleteMatter(
  uid: string,
  matter: Pick<Matter, "id" | "recipientName" | "packageCode" | "receivedDate">,
) {
  const { db } = getFirebaseServices();
  await commitWithRecord(
    uid,
    (batch) => {
      batch.update(doc(db, "users", uid, "matters", matter.id), {
        archived: true,
        archivedAt: Date.now(),
      });
    },
    {
      kind: "paquete_archivado",
      summary: `Paquete quitado de la lista: ${matter.packageCode} · ${matter.recipientName}`,
      date: matter.receivedDate,
      title: matter.recipientName,
      detail: matter.packageCode,
      refId: matter.id,
    },
  );
}
