import type { RawPrediction } from "@/lib/core/area-suggest";
import { failureForStatus, timedFetch, type PlacesOptions, type PlacesResult } from "./google";

export const AUTOCOMPLETE_URL = "https://places.googleapis.com/v1/places:autocomplete";
export const AUTOCOMPLETE_FIELD_MASK =
  "suggestions.placePrediction.placeId,suggestions.placePrediction.types,suggestions.placePrediction.structuredFormat";
// Google accepts at most 5 primary types; an unknown name makes every request fail with 400.
export const AUTOCOMPLETE_PRIMARY_TYPES = ["locality", "sublocality", "sublocality_level_1", "neighborhood", "postal_town"] as const;
export const AUTOCOMPLETE_TIMEOUT_MS = 3000;

/** No bias or restriction on purpose: Google then biases by our server's IP, never the user's. */
export function buildAutocompleteBody(text: string): Record<string, unknown> {
  return { input: text, languageCode: "en", includedPrimaryTypes: [...AUTOCOMPLETE_PRIMARY_TYPES] };
}

const rec = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" ? (v as Record<string, unknown>) : {};
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);

function parsePrediction(entry: unknown): RawPrediction | null {
  const p = rec(rec(entry).placePrediction);
  if (typeof p.placeId !== "string") return null;
  const sf = rec(p.structuredFormat);
  return {
    placeId: p.placeId,
    types: Array.isArray(p.types) ? p.types.filter((t): t is string => typeof t === "string") : [],
    main: str(rec(sf.mainText).text),
    secondary: str(rec(sf.secondaryText).text),
  };
}

/** Never throws, never logs. */
export async function autocompleteAreas(text: string, o: PlacesOptions): Promise<PlacesResult<RawPrediction[]>> {
  if (!o.apiKey) return { ok: false, reason: "no_key" };
  try {
    const sent = await timedFetch(
      AUTOCOMPLETE_URL,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": o.apiKey, "X-Goog-FieldMask": AUTOCOMPLETE_FIELD_MASK },
        body: JSON.stringify(buildAutocompleteBody(text)),
        // Keyed request: refuse redirects so the key never leaves places.googleapis.com.
        redirect: "error",
        cache: "no-store",
      },
      o.timeoutMs ?? AUTOCOMPLETE_TIMEOUT_MS,
      o.fetch,
    );
    if (!sent.ok) return { ok: false, reason: sent.reason };
    const { res } = sent;
    let body: string;
    try {
      body = await res.text();
    } catch {
      return { ok: false, reason: "network" };
    }
    if (res.status < 200 || res.status >= 300) return { ok: false, reason: failureForStatus(res.status, body) };
    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      return { ok: false, reason: "invalid_response" };
    }
    if (!json || typeof json !== "object") return { ok: false, reason: "invalid_response" };
    const suggestions = (json as Record<string, unknown>).suggestions;
    if (suggestions === undefined) return { ok: true, value: [] };
    if (!Array.isArray(suggestions)) return { ok: false, reason: "invalid_response" };
    const value: RawPrediction[] = [];
    for (const s of suggestions) {
      const p = parsePrediction(s);
      if (p) value.push(p);
    }
    return { ok: true, value };
  } catch {
    return { ok: false, reason: "invalid_response" };
  }
}
