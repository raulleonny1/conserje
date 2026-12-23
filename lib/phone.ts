import { formatSpanishDateTime } from "@/lib/dates";
import type { Matter } from "@/lib/types";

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
  | "recipientName"
  | "phoneOwnerName"
  | "companyName"
  | "packageCode"
  | "receivedDate"
  | "receivedTime"
  | "location"
>): string {
  const lines = [
    `Hola ${matter.recipientName}.`,
    "En garita está recibido un paquete a tu nombre.",
    `Número o serie: ${matter.packageCode}`,
  ];
  if (matter.companyName) lines.push(`Empresa: ${matter.companyName}`);
  lines.push(`Recibido: ${formatSpanishDateTime(matter.receivedDate, matter.receivedTime)}`);
  if (matter.location) lines.push(`Destino: ${matter.location}`);
  if (matter.phoneOwnerName && matter.phoneOwnerName !== matter.recipientName) {
    lines.push(`Aviso enviado al teléfono de ${matter.phoneOwnerName}.`);
  }
  lines.push("Puedes pasar a recogerlo cuando te venga bien.");
  return lines.join("\n");
}

export function whatsappUrl(phone: string, text: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export function smsUrl(phone: string, text: string): string {
  return `sms:+${phone}?body=${encodeURIComponent(text)}`;
}
