export function isContactLike(text: string): boolean {
  return /@|http|www\./i.test(text) || /\p{Nd}{7,}/u.test(text);
}

export function hasControlChars(text: string): boolean {
  return /\p{Cc}/u.test(text);
}

export const AREA_MIN = 2;
export const AREA_MAX = 60;
export type AreaParse = { ok: true; area: string } | { ok: false; error: "empty" | "invalid" };

export function parseArea(raw: unknown): AreaParse {
  if (typeof raw !== "string" || raw.length > 2000) return { ok: false, error: "invalid" };
  const t = raw.trim();
  if (t === "") return { ok: false, error: "empty" };
  if (t.length < AREA_MIN || t.length > AREA_MAX) return { ok: false, error: "invalid" };
  if (hasControlChars(t) || isContactLike(t)) return { ok: false, error: "invalid" };
  return { ok: true, area: t };
}

export function keepableFreeText(text: string | null): string | null {
  const t = text?.trim() ?? "";
  if (t === "" || isContactLike(t)) return null;
  return t;
}

export const QUERY_MIN = 3;
export const QUERY_MAX = 40;
export const QUERY_MAX_WORDS = 6;

export function acceptQuery(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.trim();
  if (t === "" || t.length < QUERY_MIN || t.length > QUERY_MAX) return null;
  if (t.split(/\s+/).length > QUERY_MAX_WORDS) return null;
  if (!/^[\p{L}\p{M}\p{N} '\-&,]+$/u.test(t)) return null;
  if (isContactLike(t)) return null;
  return t;
}
