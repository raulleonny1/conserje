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

export function matterReceivedLine(kind: MatterItemKind): string {
  if (kind === "carta") return "En garita está recibida una carta a tu nombre.";
  if (kind === "sobre") return "En garita está recibido un sobre a tu nombre.";
  return "En garita está recibido un paquete a tu nombre.";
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
>): string {
  const lines = [`Hola ${matter.recipientName}.`, matterReceivedLine(matter.itemKind)];
  if (matter.packageCode) lines.push(`Número o serie: ${matter.packageCode}`);
  if (matter.companyName) lines.push(`Empresa: ${matter.companyName}`);
  lines.push(`Recibido: ${formatSpanishDateTime(matter.receivedDate, matter.receivedTime)}`);
  if (matter.location) lines.push(`Destino: ${matter.location}`);
  if (matter.phoneOwnerName && matter.phoneOwnerName !== matter.recipientName) {
    lines.push(`Aviso enviado al teléfono de ${matter.phoneOwnerName}.`);
  }
  lines.push(
    matter.itemKind === "carta"
      ? "Puedes pasar a recogerla cuando te venga bien."
      : "Puedes pasar a recogerlo cuando te venga bien.",
  );
  lines.push("Si puedes, responde a este mensaje.");
  return lines.join("\n");
}

export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export function smsUrl(phone: string, text: string): string {
  return `sms:+${phone}?body=${encodeURIComponent(text)}`;
}
