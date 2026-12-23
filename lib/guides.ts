import type { Guide } from "@/lib/types";

export const GUIDE_LIMITS = {
  title: 80,
  body: 2000,
} as const;

export function foldSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

function searchWords(value: string): string[] {
  return foldSearch(value)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function wordMatches(haystack: string, word: string): boolean {
  if (haystack.includes(word)) return true;
  if (word.length < 5) return false;
  return haystack.includes(word.slice(0, -1));
}

export function guideMatches(guide: Pick<Guide, "title" | "body">, query: string): boolean {
  const needle = foldSearch(query);
  if (!needle) return true;
  const haystack = foldSearch(`${guide.title} ${guide.body}`);
  if (haystack.includes(needle)) return true;
  const words = searchWords(query);
  return words.length > 0 && words.every((word) => wordMatches(haystack, word));
}

export function guidePreview(body: string): string {
  const line = body
    .split(/\n/)
    .map((item) => item.trim())
    .find(Boolean);
  return line ?? "";
}
