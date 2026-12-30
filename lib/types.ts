export type TimeSlot = "manana" | "tarde";

export type TabId = "hoy" | "rutinas" | "apuntes" | "guias" | "asuntos" | "inquilinos" | "incidencias";

export type ReminderStatus = "pendiente" | "hecho" | "no";

export type MatterStatus = "recibido" | "entregado";

export type MatterItemKind = "sobre" | "carta" | "paquete";

export type NotifyChannel = "whatsapp" | "sms";

export type NamingStyle = "letras" | "numeros";

export type BuildingConfig = {
  name: string;
  address: string;
  conciergeCompany: string;
  portalNaming: NamingStyle;
  unitNaming: NamingStyle;
  portalCount: number;
  floorCount: number;
  unitsPerFloor: number;
  hasGarage: boolean;
  hasPortals: boolean;
};

export type Workplace = {
  id: string;
  name: string;
  createdAt: number;
};

export type Routine = {
  id: string;
  title: string;
  timeSlot: TimeSlot | null;
  days: number[];
  oneTimeDate: string | null;
  createdAt: number;
};

export type RoutineDraft = {
  title: string;
  timeSlot: TimeSlot | null;
  days: number[];
  oneTimeDate: string | null;
};

export type Incident = {
  id: string;
  text: string;
  location: string | null;
  resolved: boolean;
  createdAt: number;
};

export type Warning = {
  id: string;
  text: string;
  createdAt: number;
};

export type WorkSpan = {
  id: string;
  date: string;
  startAt: number;
  endAt: number | null;
};

export type Matter = {
  id: string;
  itemKind: MatterItemKind;
  packageCode: string;
  companyName: string | null;
  recipientName: string;
  recipientPhone: string | null;
  phoneOwnerName: string | null;
  location: string | null;
  receivedDate: string;
  receivedTime: string;
  receivedAt: number;
  status: MatterStatus;
  deliveredAt: number | null;
  notifiedAt: number | null;
  notifiedVia: NotifyChannel | null;
  replyText: string | null;
  replyAt: number | null;
  createdAt: number;
};

export type Resident = {
  id: string;
  name: string;
  phone: string | null;
  portal: string | null;
  floor: string;
  unit: string;
  createdAt: number;
};

export type ResidentDraft = {
  name: string;
  phone: string;
  portal: string | null;
  floor: string;
  unit: string;
};

export type MatterDraft = {
  itemKind: MatterItemKind;
  packageCode: string;
  companyName: string;
  recipientName: string;
  recipientPhone: string;
  phoneOwnerName: string;
  location: string | null;
  receivedDate: string;
  receivedTime: string;
};

export type Note = {
  id: string;
  text: string;
  key: string;
  date: string;
  createdAt: number;
};

export type Guide = {
  id: string;
  title: string;
  body: string;
  createdAt: number;
  updatedAt: number;
};

export type GuideDraft = {
  title: string;
  body: string;
};

export type Reminder = {
  id: string;
  noteId: string;
  text: string;
  key: string;
  forDate: string;
  status: ReminderStatus;
  createdAt: number;
};

export type Habit = {
  id: string;
  key: string;
  text: string;
  yesDates: string[];
  noDates: string[];
  routineId: string | null;
  offerDismissed: boolean;
  quiet: boolean;
};

export const WEEKDAYS: { label: string; day: number; name: string }[] = [
  { label: "L", day: 1, name: "lunes" },
  { label: "M", day: 2, name: "martes" },
  { label: "X", day: 3, name: "miércoles" },
  { label: "J", day: 4, name: "jueves" },
  { label: "V", day: 5, name: "viernes" },
  { label: "S", day: 6, name: "sábado" },
  { label: "D", day: 0, name: "domingo" },
];

export const ALL_DAYS = WEEKDAYS.map((item) => item.day);
