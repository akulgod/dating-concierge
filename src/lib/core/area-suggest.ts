import { z } from "zod";
import { AREA_ACCEPTED_TYPES, AREA_PRECISE_TYPES } from "./place-search";
import { PLACE_ID_RE } from "./places";
import { AREA_MAX, hasControlChars, isContactLike, parseArea } from "./text-checks";

export const SUGGEST_MIN_CHARS = 3;
export const SUGGEST_MAX_CHARS = AREA_MAX;
export const SUGGEST_DEBOUNCE_MS = 300;
export const SUGGEST_LIMIT = 5;
export const SUGGEST_MAX_REQUESTS = 15;
export const SUGGEST_MAX_FAILURES = 3;
export const AREA_SUGGEST_PATH = "/area-suggestions";
export const AREA_TEXT_HEADER = "x-area-text";
export const AREA_TEXT_HEADER_MAX = 1000;

export type RawPrediction = { placeId: string; types: string[]; main: string | null; secondary: string | null };
export type AreaSuggestion = { main: string; secondary: string | null; placeId: string };

export const SuggestReplySchema = z.object({
  suggestions: z.array(z.object({
    main: z.string().min(1).max(SUGGEST_MAX_CHARS),
    secondary: z.string().max(300).nullable(),
    placeId: z.string().regex(PLACE_ID_RE),
  }).strict()).max(SUGGEST_LIMIT),
  unavailable: z.literal(true).optional(),
}).strict();
export type SuggestReply = z.infer<typeof SuggestReplySchema>;

// The trimmed text that may be sent to Google for suggestions, or null.
export function suggestableText(raw: string): string | null {
  const t = raw.trim();
  if (t.length < SUGGEST_MIN_CHARS || t.length > SUGGEST_MAX_CHARS) return null;
  if (hasControlChars(t) || isContactLike(t)) return null;
  return t;
}

// What picking a suggestion fills into the box: it must survive parseArea unchanged.
export function fillTextFor(s: { main: string; secondary: string | null }): string | null {
  const candidates: string[] = [];
  if (typeof s.secondary === "string" && s.secondary !== "") {
    const full = `${s.main}, ${s.secondary}`;
    if (full.length <= SUGGEST_MAX_CHARS) candidates.push(full);
  }
  if (s.main.length <= SUGGEST_MAX_CHARS) candidates.push(s.main);
  for (const c of candidates) {
    const parsed = parseArea(c);
    if (parsed.ok && parsed.area === c) return c;
  }
  return null;
}

const ACCEPTED: readonly string[] = AREA_ACCEPTED_TYPES;
const PRECISE: readonly string[] = AREA_PRECISE_TYPES;

export function filterPredictions(raw: readonly RawPrediction[]): AreaSuggestion[] {
  const seen = new Set<string>();
  const out: AreaSuggestion[] = [];
  for (const r of raw) {
    if (out.length >= SUGGEST_LIMIT) break;
    if (!PLACE_ID_RE.test(r.placeId) || seen.has(r.placeId)) continue;
    if (typeof r.main !== "string" || r.main === "" || r.main.length > SUGGEST_MAX_CHARS) continue;
    if (r.types.some((t) => PRECISE.includes(t)) || !r.types.some((t) => ACCEPTED.includes(t))) continue;
    if (fillTextFor({ main: r.main, secondary: r.secondary }) === null) continue;
    seen.add(r.placeId);
    out.push({ main: r.main, secondary: r.secondary === "" ? null : r.secondary, placeId: r.placeId });
  }
  return out;
}

export function announceCount(n: number): string {
  if (n === 0) return "No suggestions";
  return n === 1 ? "1 suggestion available" : `${n} suggestions available`;
}
