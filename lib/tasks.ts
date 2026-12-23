import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
} from "firebase/firestore";
import { normalizeBuilding } from "@/lib/building";
import { isDateKey } from "@/lib/dates";
import { getFirebaseServices } from "@/lib/firebase";
import type {
  BuildingConfig,
  Incident,
  Routine,
  RoutineDraft,
  TimeSlot,
  Warning,
} from "@/lib/types";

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
      const routines = snap.docs.map((item) => asRoutine(item.id, item.data()));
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
      onData(new Set(snap.docs.map((item) => String(item.data().routineId ?? ""))));
    },
    (error) => onError(error),
  );
}

export async function setTaskCompleted(
  uid: string,
  routineId: string,
  date: string,
  completed: boolean,
) {
  const { db } = getFirebaseServices();
  const ref = doc(db, "users", uid, "completions", `${routineId}_${date}`);
  if (completed) {
    await setDoc(ref, { routineId, date, completedAt: Date.now() });
    return;
  }
  await deleteDoc(ref);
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
  };
  if (id) {
    await updateDoc(doc(db, "users", uid, "routines", id), payload);
    return id;
  }
  const created = await addDoc(collection(db, "users", uid, "routines"), {
    ...payload,
    createdAt: Date.now(),
  });
  return created.id;
}

export async function deleteRoutine(uid: string, routineId: string) {
  const { db } = getFirebaseServices();
  const related = await getDocs(
    query(collection(db, "users", uid, "completions"), where("routineId", "==", routineId)),
  );
  await Promise.all(related.docs.map((item) => deleteDoc(item.ref)));
  await deleteDoc(doc(db, "users", uid, "routines", routineId));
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
      const incidents = snap.docs.map((item) => asIncident(item.id, item.data()));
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
  const { db } = getFirebaseServices();
  await addDoc(collection(db, "users", uid, "incidents"), {
    text: clean,
    location: location?.trim() || null,
    resolved: false,
    createdAt: Date.now(),
  });
}

export async function setIncidentResolved(uid: string, id: string, resolved: boolean) {
  const { db } = getFirebaseServices();
  await updateDoc(doc(db, "users", uid, "incidents", id), { resolved });
}

export async function deleteIncident(uid: string, id: string) {
  const { db } = getFirebaseServices();
  await deleteDoc(doc(db, "users", uid, "incidents", id));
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
      const warnings = snap.docs.map((item) => asWarning(item.id, item.data()));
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
  await addDoc(collection(db, "users", uid, "warnings"), {
    text: clean,
    createdAt: Date.now(),
  });
}

export async function deleteWarning(uid: string, id: string) {
  const { db } = getFirebaseServices();
  await deleteDoc(doc(db, "users", uid, "warnings", id));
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
  await setDoc(doc(db, "users", uid, "settings", "building"), {
    ...clean,
    updatedAt: Date.now(),
  });
}
