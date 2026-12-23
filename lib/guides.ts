import type { Guide } from "@/lib/types";

export const GUIDE_LIMITS = {
  title: 80,
  body: 2000,
} as const;

const STOP_WORDS = new Set([
  "a",
  "al",
  "algo",
  "como",
  "con",
  "cuando",
  "de",
  "del",
  "dime",
  "el",
  "ella",
  "en",
  "es",
  "esta",
  "este",
  "esto",
  "hacer",
  "hago",
  "hay",
  "la",
  "las",
  "le",
  "lo",
  "los",
  "me",
  "mi",
  "necesito",
  "o",
  "para",
  "por",
  "puedo",
  "que",
  "quiero",
  "se",
  "si",
  "sobre",
  "un",
  "una",
  "ver",
  "y",
]);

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

function contentWords(query: string): string[] {
  const words = searchWords(query);
  const meaningful = words.filter((word) => word.length > 1 && !STOP_WORDS.has(word));
  return meaningful.length > 0 ? meaningful : words;
}

function wordMatches(haystack: string, word: string): boolean {
  if (haystack.includes(word)) return true;
  if (word.length < 5) return false;
  return haystack.includes(word.slice(0, -1));
}

export function guideScore(guide: Pick<Guide, "title" | "body">, query: string): number {
  const needle = foldSearch(query);
  if (!needle) return 1;
  const title = foldSearch(guide.title);
  const haystack = foldSearch(`${guide.title} ${guide.body}`);
  if (haystack.includes(needle)) return 100;
  const words = contentWords(query);
  if (words.length === 0) return 0;
  let hits = 0;
  let titleHits = 0;
  for (const word of words) {
    if (wordMatches(haystack, word)) hits += 1;
    if (wordMatches(title, word)) titleHits += 1;
  }
  if (hits === 0) return 0;
  return hits * 10 + titleHits * 5 + (hits === words.length ? 20 : 0);
}

export function guideMatches(guide: Pick<Guide, "title" | "body">, query: string): boolean {
  return guideScore(guide, query) > 0;
}

export function guidePreview(body: string): string {
  const line = body
    .split(/\n/)
    .map((item) => item.trim())
    .find(Boolean);
  return line ?? "";
}
