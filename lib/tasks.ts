import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  writeBatch,
  type DocumentData,
} from "firebase/firestore";
import { buildingPlace, describeBuilding, normalizeBuilding } from "@/lib/building";
import { GUIDE_LIMITS } from "@/lib/guides";
import { MAX_SPAN_MS, spansOverlap } from "@/lib/hours";
import {
  addDays,
  combineDateTime,
  describeSchedule,
  formatSpanishDateTime,
  isDateKey,
  isTimeValue,
  timeSlotLabel,
  toDateKey,
} from "@/lib/dates";
import { getFirebaseServices } from "@/lib/firebase";
import { noteKey, sentence } from "@/lib/learn";
import { matterItemLabel, normalizePhone } from "@/lib/phone";
import {
  ALL_DAYS,
  type BuildingConfig,
  type Guide,
  type GuideDraft,
  type Habit,
  type Incident,
  type Matter,
  type MatterDraft,
  type MatterItemKind,
  type Note,
  type Resident,
  type ResidentDraft,
  type NotifyChannel,
  type Reminder,
  type ReminderStatus,
  type Routine,
  type RoutineDraft,
  type TimeSlot,
  type Warning,
  type WorkSpan,
  type Workplace,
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

type WorkplaceState = {
  activeId: string;
  legacyId: string;
  workplaces: Workplace[];
};

const workplaceCache = new Map<string, WorkplaceState>();

function inActiveWorkplace(uid: string, data: DocumentData): boolean {
  const state = workplaceCache.get(uid);
  if (!state) return false;
  const workplaceId = typeof data.workplaceId === "string" ? data.workplaceId : state.legacyId;
  return workplaceId === state.activeId;
}

function habitDocId(uid: string, key: string): string {
  const state = workplaceCache.get(uid);
  if (!state || state.activeId === state.legacyId) return key;
  return `${state.activeId}__${key}`;
}

async function currentWorkplaceId(uid: string): Promise<string> {
  const cached = workplaceCache.get(uid);
  if (cached) return cached.activeId;
  const state = await ensureWorkplace(uid);
  return state.activeId;
}

async function ensureWorkplace(uid: string): Promise<WorkplaceState> {
  const { db } = getFirebaseServices();
  const sessionRef = doc(db, "users", uid, "settings", "session");
  const session = await getDoc(sessionRef);
  const activeId =
    typeof session.data()?.activeWorkplaceId === "string" ? session.data()?.activeWorkplaceId : "";
  const legacyId =
    typeof session.data()?.legacyWorkplaceId === "string"
      ? session.data()?.legacyWorkplaceId
      : "principal";
  if (activeId) {
    const workplaces = await readWorkplaces(uid);
    const state = { activeId, legacyId, workplaces };
    workplaceCache.set(uid, state);
    return state;
  }
  const now = Date.now();
  const batch = writeBatch(db);
  batch.set(doc(db, "users", uid, "workplaces", "principal"), {
    name: "Destino actual",
    createdAt: now,
  });
  batch.set(sessionRef, {
    activeWorkplaceId: "principal",
    legacyWorkplaceId: "principal",
    updatedAt: now,
  });
  await batch.commit();
  const state = {
    activeId: "principal",
    legacyId: "principal",
    workplaces: [{ id: "principal", name: "Destino actual", createdAt: now }],
  };
  workplaceCache.set(uid, state);
  return state;
}

async function readWorkplaces(uid: string): Promise<Workplace[]> {
  const { db } = getFirebaseServices();
  const snap = await getDocs(collection(db, "users", uid, "workplaces"));
  return snap.docs
    .map((item) => ({
      id: item.id,
      name: typeof item.data().name === "string" ? item.data().name : "Destino",
      createdAt: typeof item.data().createdAt === "number" ? item.data().createdAt : 0,
    }))
    .sort((a, b) => a.createdAt - b.createdAt);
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
  const workplaceId = await currentWorkplaceId(uid);
  const batch = writeBatch(db);
  apply(batch);
  batch.set(doc(collection(db, "users", uid, "records")), {
    ...record,
    workplaceId,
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
        .filter((item) => isActive(item.data()) && inActiveWorkplace(uid, item.data()))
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
            .filter((item) => item.data().completed !== false && inActiveWorkplace(uid, item.data()))
            .map((item) => String(item.data().routineId ?? "")),
        ),
      );
    },
    (error) => onError(error),
  );
}

export function subscribeCompletionsInRange(
  uid: string,
  start: string,
  end: string,
  onData: (byDate: Record<string, Set<string>>) => void,
  onError: (error: unknown) => void,
) {
  if (!start || !end) return () => {};
  const { db } = getFirebaseServices();
  return onSnapshot(
    query(
      collection(db, "users", uid, "completions"),
      where("date", ">=", start),
      where("date", "<=", end),
    ),
    (snap) => {
      const byDate: Record<string, Set<string>> = {};
      for (const item of snap.docs) {
        const data = item.data();
        if (data.completed === false || !inActiveWorkplace(uid, data)) continue;
        const date = typeof data.date === "string" ? data.date : "";
        const routineId = typeof data.routineId === "string" ? data.routineId : "";
        if (!date || !routineId) continue;
        const current = byDate[date] ?? new Set<string>();
        current.add(routineId);
        byDate[date] = current;
      }
      onData(byDate);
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
  const workplaceId = await currentWorkplaceId(uid);
  const ref = doc(db, "users", uid, "completions", `${task.id}_${date}`);
  const now = Date.now();
  const detail = scheduleDetail(task);
  await commitWithRecord(
    uid,
    (batch) => {
      batch.set(ref, {
        workplaceId,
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
  const workplaceId = await currentWorkplaceId(uid);
  const ref = doc(collection(db, "users", uid, "routines"));
  await commitWithRecord(
    uid,
    (batch) => {
      batch.set(ref, {
        ...payload,
        workplaceId,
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
        .filter((item) => isActive(item.data()) && inActiveWorkplace(uid, item.data()))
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
  const workplaceId = await currentWorkplaceId(uid);
  const ref = doc(collection(db, "users", uid, "incidents"));
  await commitWithRecord(
    uid,
    (batch) => {
      batch.set(ref, {
        workplaceId,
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

export async function updateIncident(
  uid: string,
  incident: Pick<Incident, "id">,
  text: string,
  location: string | null,
) {
  const clean = text.trim();
  if (!clean) throw new Error("Escribe un aviso.");
  const place = location?.trim() || null;
  const { db } = getFirebaseServices();
  await commitWithRecord(
    uid,
    (batch) => {
      batch.update(doc(db, "users", uid, "incidents", incident.id), {
        text: clean,
        location: place,
        updatedAt: Date.now(),
      });
    },
    {
      kind: "incidencia_editada",
      summary: place ? `Incidencia editada: ${clean} · ${place}` : `Incidencia editada: ${clean}`,
      date: toDateKey(new Date()),
      title: clean,
      detail: place,
      refId: incident.id,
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
        .filter((item) => isActive(item.data()) && inActiveWorkplace(uid, item.data()))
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
  const workplaceId = await currentWorkplaceId(uid);
  const ref = doc(collection(db, "users", uid, "warnings"));
  await commitWithRecord(
    uid,
    (batch) => {
      batch.set(ref, {
        workplaceId,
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
  let cancelled = false;
  let stop = () => {};
  void ensureWorkplace(uid)
    .then((state) => {
      if (cancelled) return;
      if (state.activeId === state.legacyId) {
        stop = onSnapshot(
          doc(db, "users", uid, "settings", "building"),
          (snap) => onData(snap.exists() ? normalizeBuilding(snap.data()) : null),
          (error) => onError(error),
        );
        return;
      }
      stop = onSnapshot(
        doc(db, "users", uid, "workplaces", state.activeId),
        (snap) => {
          const building = snap.data()?.building;
          onData(building ? normalizeBuilding(building) : null);
        },
        (error) => onError(error),
      );
    })
    .catch((error) => {
      if (!cancelled) onError(error);
    });
  return () => {
    cancelled = true;
    stop();
  };
}

export async function saveBuilding(uid: string, config: BuildingConfig) {
  const clean = normalizeBuilding(config);
  const { db } = getFirebaseServices();
  const state = await ensureWorkplace(uid);
  const composition = describeBuilding(clean);
  const place = buildingPlace(clean);
  await commitWithRecord(
    uid,
    (batch) => {
      if (state.activeId === state.legacyId) {
        batch.set(doc(db, "users", uid, "settings", "building"), {
          ...clean,
          updatedAt: Date.now(),
        });
      } else {
        batch.set(
          doc(db, "users", uid, "workplaces", state.activeId),
          { building: clean, updatedAt: Date.now() },
          { merge: true },
        );
      }
    },
    {
      kind: "condominio_guardado",
      summary: place
        ? `Condominio guardado: ${place}. ${composition}`
        : `Condominio guardado: ${composition}`,
      date: toDateKey(new Date()),
      title: clean.name || composition,
      detail: clean.address || (clean.hasGarage ? "Con garaje" : "Sin garaje"),
      refId: "building",
    },
  );
}

function asItemKind(value: unknown): MatterItemKind {
  if (value === "sobre" || value === "carta" || value === "paquete") return value;
  return "paquete";
}

function matterRecordRef(
  matter: Pick<Matter, "itemKind" | "recipientName" | "packageCode">,
): string {
  return [matterItemLabel(matter.itemKind), matter.packageCode, matter.recipientName]
    .filter(Boolean)
    .join(" · ");
}

function asMatter(id: string, data: DocumentData): Matter {
  const notifiedVia: NotifyChannel | null =
    data.notifiedVia === "whatsapp" || data.notifiedVia === "sms" ? data.notifiedVia : null;
  return {
    id,
    itemKind: asItemKind(data.itemKind),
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
    replyText: typeof data.replyText === "string" && data.replyText.trim() ? data.replyText.trim() : null,
    replyAt: typeof data.replyAt === "number" ? data.replyAt : null,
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
        .filter((item) => isActive(item.data()) && inActiveWorkplace(uid, item.data()))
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
  const itemKind = asItemKind(draft.itemKind);
  const packageCode = draft.packageCode.trim();
  const recipientName = draft.recipientName.trim();
  const companyName = draft.companyName.trim() || null;
  const phoneOwnerName = draft.phoneOwnerName.trim() || null;
  const location = draft.location?.trim() || null;
  if (itemKind === "paquete" && !packageCode) {
    throw new Error("Escribe el número o la serie del paquete.");
  }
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
  const workplaceId = await currentWorkplaceId(uid);
  const ref = doc(collection(db, "users", uid, "matters"));
  const when = formatSpanishDateTime(draft.receivedDate, draft.receivedTime);
  await commitWithRecord(
    uid,
    (batch) => {
      batch.set(ref, {
        workplaceId,
        kind: "paquete",
        itemKind,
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
        replyText: null,
        replyAt: null,
        archived: false,
        createdAt: Date.now(),
      });
    },
    {
      kind: "paquete_recibido",
      summary: `${matterItemLabel(itemKind)} ${itemKind === "carta" ? "recibida" : "recibido"}: ${[packageCode, recipientName].filter(Boolean).join(" · ")}`,
      date: draft.receivedDate,
      title: recipientName,
      detail: [matterItemLabel(itemKind), packageCode, companyName, location, when]
        .filter(Boolean)
        .join(" · "),
      refId: ref.id,
    },
  );
  return ref.id;
}

export async function markMatterNotified(
  uid: string,
  matter: Pick<Matter, "id" | "itemKind" | "recipientName" | "packageCode" | "receivedDate">,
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
      summary: `Aviso por ${via}: ${matterRecordRef(matter)}`,
      date: matter.receivedDate,
      title: matter.recipientName,
      detail: via,
      refId: matter.id,
    },
  );
}

export async function saveMatterReply(
  uid: string,
  matter: Pick<Matter, "id" | "itemKind" | "recipientName" | "packageCode" | "receivedDate">,
  replyText: string,
) {
  const clean = replyText.trim();
  if (!clean) throw new Error("Pega o escribe la respuesta del cliente.");
  if (clean.length > 500) throw new Error("La respuesta es demasiado larga.");
  const { db } = getFirebaseServices();
  const now = Date.now();
  await commitWithRecord(
    uid,
    (batch) => {
      batch.update(doc(db, "users", uid, "matters", matter.id), {
        replyText: clean,
        replyAt: now,
      });
    },
    {
      kind: "paquete_respuesta",
      summary: `Respuesta del cliente: ${matterRecordRef(matter)}`,
      date: matter.receivedDate,
      title: matter.recipientName,
      detail: clean,
      refId: matter.id,
    },
  );
}

export async function setMatterDelivered(
  uid: string,
  matter: Pick<Matter, "id" | "itemKind" | "recipientName" | "packageCode" | "receivedDate">,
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
        ? `${matterItemLabel(matter.itemKind)} ${matter.itemKind === "carta" ? "entregada" : "entregado"}: ${[matter.packageCode, matter.recipientName].filter(Boolean).join(" · ")}`
        : `${matterItemLabel(matter.itemKind)} de nuevo pendiente: ${[matter.packageCode, matter.recipientName].filter(Boolean).join(" · ")}`,
      date: matter.receivedDate,
      title: matter.recipientName,
      detail: [matterItemLabel(matter.itemKind), matter.packageCode].filter(Boolean).join(" · "),
      refId: matter.id,
    },
  );
}

export async function deleteMatter(
  uid: string,
  matter: Pick<Matter, "id" | "itemKind" | "recipientName" | "packageCode" | "receivedDate">,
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
      summary: `${matterItemLabel(matter.itemKind)} ${matter.itemKind === "carta" ? "quitada" : "quitado"} de la lista: ${[matter.packageCode, matter.recipientName].filter(Boolean).join(" · ")}`,
      date: matter.receivedDate,
      title: matter.recipientName,
      detail: [matterItemLabel(matter.itemKind), matter.packageCode].filter(Boolean).join(" · "),
      refId: matter.id,
    },
  );
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function asNote(id: string, data: DocumentData): Note {
  return {
    id,
    text: typeof data.text === "string" ? data.text : "",
    key: typeof data.key === "string" ? data.key : "",
    date: typeof data.date === "string" ? data.date : "",
    createdAt: typeof data.createdAt === "number" ? data.createdAt : 0,
  };
}

function asReminder(id: string, data: DocumentData): Reminder {
  const status: ReminderStatus =
    data.status === "hecho" || data.status === "no" ? data.status : "pendiente";
  return {
    id,
    noteId: typeof data.noteId === "string" ? data.noteId : "",
    text: typeof data.text === "string" ? data.text : "",
    key: typeof data.key === "string" ? data.key : "",
    forDate: typeof data.forDate === "string" ? data.forDate : "",
    status,
    createdAt: typeof data.createdAt === "number" ? data.createdAt : 0,
  };
}

function asHabit(id: string, data: DocumentData): Habit {
  return {
    id,
    key: typeof data.key === "string" ? data.key : id,
    text: typeof data.text === "string" ? data.text : "",
    yesDates: stringList(data.yesDates),
    noDates: stringList(data.noDates),
    routineId: typeof data.routineId === "string" && data.routineId ? data.routineId : null,
    offerDismissed: data.offerDismissed === true,
    quiet: data.quiet === true,
  };
}

function asResident(id: string, data: DocumentData): Resident {
  return {
    id,
    name: typeof data.name === "string" ? data.name : "",
    phone: typeof data.phone === "string" && data.phone ? data.phone : null,
    portal: typeof data.portal === "string" && data.portal ? data.portal : null,
    floor: typeof data.floor === "string" ? data.floor : "",
    unit: typeof data.unit === "string" ? data.unit : "",
    createdAt: typeof data.createdAt === "number" ? data.createdAt : 0,
  };
}

export function subscribeResidents(
  uid: string,
  onData: (residents: Resident[]) => void,
  onError: (error: unknown) => void,
) {
  const { db } = getFirebaseServices();
  let cancelled = false;
  let stop = () => {};
  void ensureWorkplace(uid)
    .then(() => {
      if (cancelled) return;
      stop = onSnapshot(
        collection(db, "users", uid, "residents"),
        (snap) => {
          const residents = snap.docs
            .filter((item) => isActive(item.data()) && inActiveWorkplace(uid, item.data()))
            .map((item) => asResident(item.id, item.data()));
          residents.sort((a, b) => {
            const place = `${a.portal ?? ""} ${a.floor} ${a.unit}`.localeCompare(
              `${b.portal ?? ""} ${b.floor} ${b.unit}`,
              "es",
            );
            return place || a.name.localeCompare(b.name, "es");
          });
          onData(residents);
        },
        (error) => onError(error),
      );
    })
    .catch((error) => {
      if (!cancelled) onError(error);
    });
  return () => {
    cancelled = true;
    stop();
  };
}

function cleanResidentDraft(draft: ResidentDraft) {
  const name = draft.name.trim();
  const floor = draft.floor.trim();
  const unit = draft.unit.trim();
  const portal = draft.portal?.trim() || null;
  if (!name) throw new Error("Escribe el nombre del inquilino.");
  if (!floor || !unit) throw new Error("Elige piso y puerta.");
  const phone = draft.phone.trim() ? normalizePhone(draft.phone) : null;
  if (draft.phone.trim() && !phone) {
    throw new Error("El teléfono no es válido. Usa 9 cifras o el prefijo del país.");
  }
  return { name, phone, portal, floor, unit };
}

export async function addResident(uid: string, draft: ResidentDraft) {
  const clean = cleanResidentDraft(draft);
  const { db } = getFirebaseServices();
  const workplaceId = await currentWorkplaceId(uid);
  const ref = doc(collection(db, "users", uid, "residents"));
  await commitWithRecord(
    uid,
    (batch) => {
      batch.set(ref, {
        workplaceId,
        ...clean,
        archived: false,
        createdAt: Date.now(),
      });
    },
    {
      kind: "inquilino_guardado",
      summary: `Inquilino guardado: ${clean.name}`,
      date: null,
      title: clean.name,
      detail: [clean.portal, clean.floor, `Puerta ${clean.unit}`].filter(Boolean).join(" · "),
      refId: ref.id,
    },
  );
  return ref.id;
}

export async function updateResident(uid: string, id: string, draft: ResidentDraft) {
  const clean = cleanResidentDraft(draft);
  const { db } = getFirebaseServices();
  await commitWithRecord(
    uid,
    (batch) => {
      batch.update(doc(db, "users", uid, "residents", id), clean);
    },
    {
      kind: "inquilino_editado",
      summary: `Inquilino actualizado: ${clean.name}`,
      date: null,
      title: clean.name,
      detail: [clean.portal, clean.floor, `Puerta ${clean.unit}`].filter(Boolean).join(" · "),
      refId: id,
    },
  );
}

export async function deleteResident(uid: string, resident: Resident) {
  const { db } = getFirebaseServices();
  await commitWithRecord(
    uid,
    (batch) => {
      batch.update(doc(db, "users", uid, "residents", resident.id), {
        archived: true,
        archivedAt: Date.now(),
      });
    },
    {
      kind: "inquilino_quitado",
      summary: `Inquilino quitado: ${resident.name}`,
      date: null,
      title: resident.name,
      detail: null,
      refId: resident.id,
    },
  );
}

export function subscribeNotes(
  uid: string,
  onData: (notes: Note[]) => void,
  onError: (error: unknown) => void,
) {
  const { db } = getFirebaseServices();
  return onSnapshot(
    collection(db, "users", uid, "notes"),
    (snap) => {
      const notes = snap.docs
        .filter((item) => isActive(item.data()) && inActiveWorkplace(uid, item.data()))
        .map((item) => asNote(item.id, item.data()));
      notes.sort((a, b) => b.createdAt - a.createdAt);
      onData(notes);
    },
    (error) => onError(error),
  );
}

export function subscribeReminders(
  uid: string,
  date: string,
  onData: (reminders: Reminder[]) => void,
  onError: (error: unknown) => void,
) {
  const { db } = getFirebaseServices();
  return onSnapshot(
    query(collection(db, "users", uid, "reminders"), where("forDate", "==", date)),
    (snap) => {
      const reminders = snap.docs
        .filter((item) => inActiveWorkplace(uid, item.data()))
        .map((item) => asReminder(item.id, item.data()));
      reminders.sort((a, b) => a.createdAt - b.createdAt);
      onData(reminders);
    },
    (error) => onError(error),
  );
}

export function subscribeHabits(
  uid: string,
  onData: (habits: Habit[]) => void,
  onError: (error: unknown) => void,
) {
  const { db } = getFirebaseServices();
  return onSnapshot(
    collection(db, "users", uid, "habits"),
    (snap) => {
      onData(
        snap.docs
          .filter((item) => inActiveWorkplace(uid, item.data()))
          .map((item) => asHabit(item.id, item.data())),
      );
    },
    (error) => onError(error),
  );
}

export async function addNote(uid: string, text: string, date: string) {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) throw new Error("Escribe qué hiciste.");
  if (!isDateKey(date)) throw new Error("La fecha del apunte no es válida.");
  const key = noteKey(clean);
  const { db } = getFirebaseServices();
  const workplaceId = await currentWorkplaceId(uid);
  const habitId = habitDocId(uid, key);
  const habitSnap = await getDoc(doc(db, "users", uid, "habits", habitId));
  const habit = habitSnap.exists() ? asHabit(habitSnap.id, habitSnap.data()) : null;
  const tomorrow = addDays(date, 1);
  const reminderId = habitId === key ? `${key}_${tomorrow}` : `${habitId}_${tomorrow}`;
  const reminderRef = doc(db, "users", uid, "reminders", reminderId);
  const reminderSnap = habit?.quiet || habit?.routineId ? null : await getDoc(reminderRef);
  const noteRef = doc(collection(db, "users", uid, "notes"));
  await commitWithRecord(
    uid,
    (batch) => {
      batch.set(noteRef, {
        workplaceId,
        text: clean,
        key,
        date,
        archived: false,
        createdAt: Date.now(),
      });
      batch.set(
        doc(db, "users", uid, "habits", habitId),
        {
          workplaceId,
          key,
          text: clean,
          yesDates: habit?.yesDates ?? [],
          noDates: habit?.noDates ?? [],
          routineId: habit?.routineId ?? null,
          offerDismissed: habit?.offerDismissed ?? false,
          quiet: habit?.quiet ?? false,
          updatedAt: Date.now(),
        },
        { merge: true },
      );
      if (!habit?.quiet && !habit?.routineId && reminderSnap && !reminderSnap.exists()) {
        batch.set(reminderRef, {
          workplaceId,
          noteId: noteRef.id,
          text: clean,
          key,
          forDate: tomorrow,
          status: "pendiente",
          createdAt: Date.now(),
        });
      }
    },
    {
      kind: "apunte_creado",
      summary: `Apunte: ${clean}`,
      date,
      title: clean,
      detail: habit?.quiet || habit?.routineId ? "Sin recordatorio" : `Preguntar el ${tomorrow}`,
      refId: noteRef.id,
    },
  );
}

export async function answerReminder(
  uid: string,
  reminder: Pick<Reminder, "id" | "text" | "key" | "forDate">,
  answer: "hecho" | "no",
) {
  const { db } = getFirebaseServices();
  await currentWorkplaceId(uid);
  const habitRef = doc(db, "users", uid, "habits", habitDocId(uid, reminder.key));
  const habitSnap = await getDoc(habitRef);
  const habit = habitSnap.exists() ? asHabit(habitSnap.id, habitSnap.data()) : null;
  const yesDates =
    answer === "hecho"
      ? Array.from(new Set([...(habit?.yesDates ?? []), reminder.forDate]))
      : (habit?.yesDates ?? []);
  const noDates =
    answer === "no"
      ? Array.from(new Set([...(habit?.noDates ?? []), reminder.forDate]))
      : (habit?.noDates ?? []);
  const quiet = (habit?.quiet ?? false) || (noDates.length >= 2 && yesDates.length === 0);
  await commitWithRecord(
    uid,
    (batch) => {
      batch.update(doc(db, "users", uid, "reminders", reminder.id), {
        status: answer,
        answeredAt: Date.now(),
      });
      batch.set(
        habitRef,
        {
          workplaceId: workplaceCache.get(uid)?.activeId,
          key: reminder.key,
          text: reminder.text,
          yesDates,
          noDates,
          routineId: habit?.routineId ?? null,
          offerDismissed: habit?.offerDismissed ?? false,
          quiet,
          updatedAt: Date.now(),
        },
        { merge: true },
      );
    },
    {
      kind: answer === "hecho" ? "apunte_confirmado" : "apunte_descartado",
      summary:
        answer === "hecho"
          ? `Confirmado para hoy: ${reminder.text}`
          : `No hace falta hoy: ${reminder.text}`,
      date: reminder.forDate,
      title: reminder.text,
      detail: quiet ? "Deja de preguntarlo" : null,
      refId: reminder.id,
    },
  );
}

export async function acceptHabitRoutine(uid: string, habit: Pick<Habit, "id" | "text" | "key">) {
  const title = sentence(habit.text);
  const routineId = await saveRoutine(uid, {
    title,
    timeSlot: null,
    days: ALL_DAYS,
    oneTimeDate: null,
  });
  const { db } = getFirebaseServices();
  await commitWithRecord(
    uid,
    (batch) => {
      batch.set(
        doc(db, "users", uid, "habits", habitDocId(uid, habit.key)),
        {
          routineId,
          quiet: true,
          offerDismissed: true,
          updatedAt: Date.now(),
        },
        { merge: true },
      );
    },
    {
      kind: "apunte_en_rutina",
      summary: `Apunte convertido en rutina: ${title}`,
      date: toDateKey(new Date()),
      title,
      detail: "Todos los días",
      refId: routineId,
    },
  );
}

export async function dismissHabitOffer(uid: string, habit: Pick<Habit, "key" | "text">) {
  const { db } = getFirebaseServices();
  await commitWithRecord(
    uid,
    (batch) => {
      batch.set(
        doc(db, "users", uid, "habits", habitDocId(uid, habit.key)),
        { offerDismissed: true, updatedAt: Date.now() },
        { merge: true },
      );
    },
    {
      kind: "apunte_rutina_rechazada",
      summary: `Sigue como apunte, sin rutina: ${habit.text}`,
      date: toDateKey(new Date()),
      title: habit.text,
      detail: null,
      refId: habit.key,
    },
  );
}

function asGuide(id: string, data: DocumentData): Guide {
  return {
    id,
    title: typeof data.title === "string" ? data.title : "",
    body: typeof data.body === "string" ? data.body : "",
    createdAt: typeof data.createdAt === "number" ? data.createdAt : 0,
    updatedAt: typeof data.updatedAt === "number" ? data.updatedAt : 0,
  };
}

function cleanGuideDraft(draft: GuideDraft): GuideDraft {
  const title = draft.title.replace(/\s+/g, " ").trim().slice(0, GUIDE_LIMITS.title);
  const body = draft.body.replace(/\r\n/g, "\n").trim().slice(0, GUIDE_LIMITS.body);
  if (!title) throw new Error("Escribe un título.");
  if (!body) throw new Error("Escribe qué hay que hacer.");
  return { title, body };
}

export function subscribeGuides(
  uid: string,
  onData: (guides: Guide[]) => void,
  onError: (error: unknown) => void,
) {
  const { db } = getFirebaseServices();
  return onSnapshot(
    collection(db, "users", uid, "guides"),
    (snap) => {
      const guides = snap.docs
        .filter((item) => isActive(item.data()) && inActiveWorkplace(uid, item.data()))
        .map((item) => asGuide(item.id, item.data()));
      guides.sort((a, b) => a.title.localeCompare(b.title, "es") || b.updatedAt - a.updatedAt);
      onData(guides);
    },
    (error) => onError(error),
  );
}

export async function saveGuide(uid: string, draft: GuideDraft, id?: string) {
  const clean = cleanGuideDraft(draft);
  const { db } = getFirebaseServices();
  const ref = id ? doc(db, "users", uid, "guides", id) : doc(collection(db, "users", uid, "guides"));
  const now = Date.now();
  const workplaceId = id ? null : await currentWorkplaceId(uid);
  await commitWithRecord(
    uid,
    (batch) => {
      if (id) {
        batch.update(ref, {
          title: clean.title,
          body: clean.body,
          updatedAt: now,
        });
      } else {
        batch.set(ref, {
          workplaceId,
          title: clean.title,
          body: clean.body,
          archived: false,
          createdAt: now,
          updatedAt: now,
        });
      }
    },
    {
      kind: id ? "guia_editada" : "guia_creada",
      summary: id ? `Guía editada: ${clean.title}` : `Guía creada: ${clean.title}`,
      date: toDateKey(new Date()),
      title: clean.title,
      detail: clean.body,
      refId: ref.id,
    },
  );
  return ref.id;
}

export async function deleteGuide(uid: string, guide: Pick<Guide, "id" | "title" | "body">) {
  const { db } = getFirebaseServices();
  await commitWithRecord(
    uid,
    (batch) => {
      batch.update(doc(db, "users", uid, "guides", guide.id), {
        archived: true,
        archivedAt: Date.now(),
      });
    },
    {
      kind: "guia_archivada",
      summary: `Guía quitada: ${guide.title}`,
      date: toDateKey(new Date()),
      title: guide.title,
      detail: guide.body,
      refId: guide.id,
    },
  );
}

function asShift(id: string, data: DocumentData): WorkSpan {
  return {
    id,
    date: typeof data.date === "string" ? data.date : "",
    startAt: typeof data.startAt === "number" ? data.startAt : 0,
    endAt: typeof data.endAt === "number" ? data.endAt : null,
  };
}

export function subscribeShifts(
  uid: string,
  onData: (spans: WorkSpan[]) => void,
  onError: (error: unknown) => void,
) {
  const { db } = getFirebaseServices();
  return onSnapshot(
    collection(db, "users", uid, "shifts"),
    (snap) => {
      const spans = snap.docs
        .filter((item) => isActive(item.data()) && inActiveWorkplace(uid, item.data()))
        .map((item) => asShift(item.id, item.data()))
        .filter((item) => item.date && item.startAt > 0);
      spans.sort((a, b) => a.startAt - b.startAt);
      onData(spans);
    },
    (error) => onError(error),
  );
}

async function activeShifts(uid: string): Promise<WorkSpan[]> {
  const { db } = getFirebaseServices();
  const snap = await getDocs(collection(db, "users", uid, "shifts"));
  return snap.docs
        .filter((item) => isActive(item.data()) && inActiveWorkplace(uid, item.data()))
        .map((item) => asShift(item.id, item.data()))
    .filter((item) => item.date && item.startAt > 0);
}

function assertSpanTimes(startAt: number, endAt: number | null) {
  if (!Number.isFinite(startAt) || startAt <= 0) throw new Error("Escribe la hora de entrada.");
  if (endAt === null) return;
  if (!Number.isFinite(endAt) || endAt <= startAt) {
    throw new Error("La salida tiene que ser después de la entrada.");
  }
  if (endAt - startAt > MAX_SPAN_MS) throw new Error("La jornada no puede durar más de 36 horas.");
}

function assertNoOverlap(spans: WorkSpan[], startAt: number, endAt: number | null, now: number, ignoreId?: string) {
  const clash = spans.some(
    (span) => span.id !== ignoreId && spansOverlap(startAt, endAt, span, now),
  );
  if (clash) throw new Error("Ese horario se cruza con otra jornada.");
}

export async function clockIn(uid: string) {
  const now = Date.now();
  const spans = await activeShifts(uid);
  if (spans.some((span) => span.endAt === null)) {
    throw new Error("Ya has entrado. Pulsa Salir cuando termines.");
  }
  const { db } = getFirebaseServices();
  const workplaceId = await currentWorkplaceId(uid);
  const ref = doc(collection(db, "users", uid, "shifts"));
  const date = toDateKey(new Date(now));
  await commitWithRecord(
    uid,
    (batch) => {
      batch.set(ref, {
        workplaceId,
        date,
        startAt: now,
        endAt: null,
        archived: false,
        createdAt: now,
      });
    },
    {
      kind: "jornada_entrada",
      summary: `Entrada: ${formatSpanishDateTime(date, formatClockValue(now))}`,
      date,
      title: "Entrada",
      detail: formatClockValue(now),
      refId: ref.id,
    },
  );
}

export async function clockOut(uid: string, span: Pick<WorkSpan, "id" | "date" | "startAt">) {
  const now = Date.now();
  if (now <= span.startAt) throw new Error("La salida tiene que ser después de la entrada.");
  const { db } = getFirebaseServices();
  await commitWithRecord(
    uid,
    (batch) => {
      batch.update(doc(db, "users", uid, "shifts", span.id), {
        endAt: now,
        updatedAt: now,
      });
    },
    {
      kind: "jornada_salida",
      summary: `Salida: ${formatSpanishDateTime(toDateKey(new Date(now)), formatClockValue(now))}`,
      date: span.date,
      title: "Salida",
      detail: formatClockValue(now),
      refId: span.id,
    },
  );
}

export async function saveShift(
  uid: string,
  draft: { startAt: number; endAt: number | null },
  id?: string,
) {
  const now = Date.now();
  assertSpanTimes(draft.startAt, draft.endAt);
  const spans = await activeShifts(uid);
  if (draft.endAt === null && spans.some((span) => span.endAt === null && span.id !== id)) {
    throw new Error("Ya hay una jornada abierta. Ciérrala antes de dejar otra sin salida.");
  }
  assertNoOverlap(spans, draft.startAt, draft.endAt, now, id);
  const date = toDateKey(new Date(draft.startAt));
  const { db } = getFirebaseServices();
  const ref = id ? doc(db, "users", uid, "shifts", id) : doc(collection(db, "users", uid, "shifts"));
  const workplaceId = id ? null : await currentWorkplaceId(uid);
  const detail = draft.endAt
    ? `${formatClockValue(draft.startAt)}–${formatClockValue(draft.endAt)}`
    : `${formatClockValue(draft.startAt)} · dentro`;
  await commitWithRecord(
    uid,
    (batch) => {
      if (id) {
        batch.update(ref, {
          date,
          startAt: draft.startAt,
          endAt: draft.endAt,
          updatedAt: now,
        });
      } else {
        batch.set(ref, {
          workplaceId,
          date,
          startAt: draft.startAt,
          endAt: draft.endAt,
          archived: false,
          createdAt: now,
        });
      }
    },
    {
      kind: id ? "jornada_editada" : "jornada_creada",
      summary: id ? `Jornada editada: ${detail}` : `Jornada apuntada: ${detail}`,
      date,
      title: "Jornada",
      detail,
      refId: ref.id,
    },
  );
}

export async function deleteShift(uid: string, span: WorkSpan) {
  const { db } = getFirebaseServices();
  await commitWithRecord(
    uid,
    (batch) => {
      batch.update(doc(db, "users", uid, "shifts", span.id), {
        archived: true,
        archivedAt: Date.now(),
      });
    },
    {
      kind: "jornada_archivada",
      summary: `Jornada quitada: ${formatClockValue(span.startAt)}`,
      date: span.date,
      title: "Jornada",
      detail: span.endAt ? formatClockValue(span.endAt) : null,
      refId: span.id,
    },
  );
}

function formatClockValue(timestamp: number): string {
  const date = new Date(timestamp);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export async function deleteNote(uid: string, note: Pick<Note, "id" | "text" | "date">) {
  const { db } = getFirebaseServices();
  await commitWithRecord(
    uid,
    (batch) => {
      batch.update(doc(db, "users", uid, "notes", note.id), {
        archived: true,
        archivedAt: Date.now(),
      });
    },
    {
      kind: "apunte_archivado",
      summary: `Apunte quitado: ${note.text}`,
      date: note.date,
      title: note.text,
      detail: null,
      refId: note.id,
    },
  );
}

export type WorkplaceSession = {
  activeId: string;
  legacyId: string;
  workplaces: Workplace[];
};

export function subscribeWorkplace(
  uid: string,
  onData: (session: WorkplaceSession) => void,
  onError: (error: unknown) => void,
) {
  const { db } = getFirebaseServices();
  let cancelled = false;
  let stopSession = () => {};
  let stopPlaces = () => {};
  const publish = async () => {
    const session = await getDoc(doc(db, "users", uid, "settings", "session"));
    const workplaces = await readWorkplaces(uid);
    const activeId =
      typeof session.data()?.activeWorkplaceId === "string"
        ? session.data()?.activeWorkplaceId
        : workplaces[0]?.id ?? "principal";
    const legacyId =
      typeof session.data()?.legacyWorkplaceId === "string"
        ? session.data()?.legacyWorkplaceId
        : "principal";
    const state = { activeId, legacyId, workplaces };
    workplaceCache.set(uid, state);
    if (!cancelled) onData(state);
  };
  void ensureWorkplace(uid)
    .then(() => {
      if (cancelled) return;
      stopSession = onSnapshot(
        doc(db, "users", uid, "settings", "session"),
        () => {
          void publish().catch(onError);
        },
        (error) => onError(error),
      );
      stopPlaces = onSnapshot(
        collection(db, "users", uid, "workplaces"),
        () => {
          void publish().catch(onError);
        },
        (error) => onError(error),
      );
    })
    .catch((error) => {
      if (!cancelled) onError(error);
    });
  return () => {
    cancelled = true;
    stopSession();
    stopPlaces();
  };
}

export async function createWorkplace(uid: string, name: string) {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 80);
  if (!clean) throw new Error("Escribe el nombre del nuevo destino.");
  const { db } = getFirebaseServices();
  await ensureWorkplace(uid);
  const ref = doc(collection(db, "users", uid, "workplaces"));
  const now = Date.now();
  const batch = writeBatch(db);
  batch.set(ref, { name: clean, createdAt: now, building: null });
  batch.set(
    doc(db, "users", uid, "settings", "session"),
    { activeWorkplaceId: ref.id, updatedAt: now },
    { merge: true },
  );
  await batch.commit();
  const workplaces = await readWorkplaces(uid);
  const legacyId = workplaceCache.get(uid)?.legacyId ?? "principal";
  workplaceCache.set(uid, { activeId: ref.id, legacyId, workplaces });
  return ref.id;
}

export async function switchWorkplace(uid: string, workplaceId: string) {
  const { db } = getFirebaseServices();
  const state = await ensureWorkplace(uid);
  if (!state.workplaces.some((item) => item.id === workplaceId)) {
    throw new Error("Ese destino no existe.");
  }
  const batch = writeBatch(db);
  batch.set(
    doc(db, "users", uid, "settings", "session"),
    { activeWorkplaceId: workplaceId, updatedAt: Date.now() },
    { merge: true },
  );
  await batch.commit();
  workplaceCache.set(uid, { ...state, activeId: workplaceId });
}

const WIPE_COLLECTIONS = [
  "routines",
  "completions",
  "incidents",
  "warnings",
  "matters",
  "residents",
  "notes",
  "reminders",
  "habits",
  "guides",
  "shifts",
  "records",
  "routes",
  "workplaces",
] as const;

async function deleteCollection(uid: string, name: string) {
  const { db } = getFirebaseServices();
  const snap = await getDocs(collection(db, "users", uid, name));
  for (let index = 0; index < snap.docs.length; index += 400) {
    const batch = writeBatch(db);
    for (const item of snap.docs.slice(index, index + 400)) {
      batch.delete(item.ref);
    }
    await batch.commit();
  }
}

export async function wipeAllData(uid: string) {
  const { db } = getFirebaseServices();
  for (const name of WIPE_COLLECTIONS) {
    await deleteCollection(uid, name);
  }
  await deleteDoc(doc(db, "users", uid, "settings", "building"));
  await deleteDoc(doc(db, "users", uid, "settings", "session"));
  workplaceCache.delete(uid);
  await ensureWorkplace(uid);
}
