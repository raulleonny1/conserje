import { formatSpanishDateTime } from "@/lib/dates";
import type { Matter, MatterItemKind } from "@/lib/types";

export function matterItemLabel(kind: MatterItemKind): string {
  if (kind === "sobre") return "Sobre";
  if (kind === "carta") return "Carta";
  return "Paquete";
}

export function matterItemArticle(kind: MatterItemKind): string {
  if (kind === "carta") return "una carta";
  if (kind === "sobre") return "un sobre";
  return "un paquete";
}

export const GARITA_LOCATION = "Garita";
export const BUZON_LOCATION = "Buzón";

export type MatterPickupPlace = "garita" | "buzon" | "departamento";

function cleanLocation(location: string | null | undefined): string {
  return location?.trim() || "";
}

function isLegacyPortalOnly(location: string): boolean {
  return /^Portal\s+\S+$/i.test(location) && !location.includes("Piso");
}

export function matterPickupPlace(location: string | null | undefined): MatterPickupPlace {
  const clean = cleanLocation(location);
  if (!clean || clean === GARITA_LOCATION) return "garita";
  if (clean === BUZON_LOCATION || clean.startsWith(`${BUZON_LOCATION} ·`) || isLegacyPortalOnly(clean)) {
    return "buzon";
  }
  return "departamento";
}

export function matterReceivedLine(kind: MatterItemKind, location?: string | null): string {
  const place = matterPickupPlace(location);
  const item = matterItemArticle(kind);
  if (place === "buzon") return `Hay ${item} a tu nombre en el buzón.`;
  if (place === "departamento") return `Te he dejado ${item} en el departamento.`;
  if (kind === "carta") return "En la garita del edificio hay una carta a tu nombre.";
  if (kind === "sobre") return "En la garita del edificio hay un sobre a tu nombre.";
  return "En la garita del edificio hay un paquete a tu nombre.";
}

export function matterHomeLabel(location: string | null | undefined): string | null {
  if (matterPickupPlace(location) !== "departamento") return null;
  return cleanLocation(location) || null;
}

export function matterMailboxLabel(location: string | null | undefined): string | null {
  if (matterPickupPlace(location) !== "buzon") return null;
  const clean = cleanLocation(location);
  if (clean.startsWith(`${BUZON_LOCATION} ·`)) {
    return clean.slice(`${BUZON_LOCATION} ·`.length).trim() || null;
  }
  if (isLegacyPortalOnly(clean)) return clean;
  return null;
}

export function matterPickupLabel(location: string | null | undefined): string {
  const place = matterPickupPlace(location);
  const clean = cleanLocation(location);
  if (place === "garita") return GARITA_LOCATION;
  if (place === "buzon") {
    if (clean.startsWith(`${BUZON_LOCATION} ·`)) return clean;
    if (isLegacyPortalOnly(clean)) return `${BUZON_LOCATION} · ${clean}`;
    return BUZON_LOCATION;
  }
  return clean ? `Departamento · ${clean}` : "Departamento";
}

export function matterSavedPlace(location: string | null | undefined): string {
  const place = matterPickupPlace(location);
  if (place === "buzon") return "en el buzón";
  if (place === "departamento") return "en el departamento";
  return "en garita";
}

export const DEFAULT_PHONE_PREFIX = "34";

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

export function normalizePhone(phone: string, prefix = DEFAULT_PHONE_PREFIX): string | null {
  let digits = digitsOnly(phone);
  if (!digits) return null;
  if (digits.startsWith("00")) digits = digits.slice(2);
  const cleanPrefix = digitsOnly(prefix) || DEFAULT_PHONE_PREFIX;
  if (digits.startsWith(cleanPrefix) && digits.length > cleanPrefix.length + 6) {
    return digits;
  }
  if (digits.length >= 9 && digits.length <= 11) {
    return `${cleanPrefix}${digits}`;
  }
  if (digits.length > 11) return digits;
  return null;
}

export function formatPhoneDisplay(phone: string | null): string | null {
  if (!phone) return null;
  if (phone.startsWith(DEFAULT_PHONE_PREFIX) && phone.length === 11) {
    const local = phone.slice(2);
    return `+34 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
  }
  return `+${phone}`;
}

export function packageNoticeText(matter: Pick<
  Matter,
  | "itemKind"
  | "recipientName"
  | "phoneOwnerName"
  | "companyName"
  | "packageCode"
  | "receivedDate"
  | "receivedTime"
  | "location"
>, conciergeCompany?: string | null): string {
  const place = matterPickupPlace(matter.location);
  const home = matterHomeLabel(matter.location);
  const mailbox = matterMailboxLabel(matter.location);
  const company = conciergeCompany?.replace(/\s+/g, " ").trim() || "";
  const lines = [
    `Hola ${matter.recipientName}.`,
    matterReceivedLine(matter.itemKind, matter.location),
    `Tipo: ${matterItemLabel(matter.itemKind)}`,
  ];
  if (matter.packageCode) lines.push(`Número o serie: ${matter.packageCode}`);
  if (matter.companyName) lines.push(`Empresa: ${matter.companyName}`);
  if (home) lines.push(`Departamento: ${home}`);
  if (mailbox) lines.push(`Buzón: ${mailbox}`);
  lines.push(`Recogida: ${matterPickupLabel(matter.location)}`);
  lines.push(`Recibido: ${formatSpanishDateTime(matter.receivedDate, matter.receivedTime)}`);
  if (matter.phoneOwnerName && matter.phoneOwnerName !== matter.recipientName) {
    lines.push(`Aviso enviado al teléfono de ${matter.phoneOwnerName}.`);
  }
  const feminine = matter.itemKind === "carta";
  if (place === "buzon") {
    lines.push(
      feminine
        ? "Puedes retirarla del buzón cuando te venga bien."
        : "Puedes retirarlo del buzón cuando te venga bien.",
    );
  } else if (place === "departamento") {
    lines.push(
      feminine
        ? "La he dejado en tu departamento."
        : "Lo he dejado en tu departamento.",
    );
  } else {
    lines.push(
      feminine
        ? "Puedes pasar a recogerla por garita cuando te venga bien."
        : "Puedes pasar a recogerlo por garita cuando te venga bien.",
    );
  }
  lines.push("Si puedes, responde a este mensaje.");
  if (company) lines.push(`Conserjería: ${company}`);
  return lines.join("\n");
}

export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export function smsUrl(phone: string, text: string): string {
  return `sms:+${phone}?body=${encodeURIComponent(text)}`;
}
