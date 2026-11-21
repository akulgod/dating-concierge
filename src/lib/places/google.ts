import { z } from "zod";
import type { PlacesFailure } from "@/lib/core/log-event";
import type { AreaCandidate, RawPlace, TextSearchRequest } from "@/lib/core/places";

export const PLACES_SEARCH_URL = "https://places.googleapis.com/v1/places:searchText";
export const PLACES_TIMEOUT_MS = 3000;
export const AREA_FIELD_MASK = "places.id,places.types,places.viewport";
export const SEARCH_FIELD_MASK =
  "places.id,places.displayName,places.types,places.location,places.businessStatus,"
  + "places.rating,places.userRatingCount,places.priceLevel";

export type PlacesOptions = { apiKey: string | undefined; fetch: typeof fetch; timeoutMs?: number };
export type PlacesResult<T> = { ok: true; value: T } | { ok: false; reason: PlacesFailure };

export function buildAreaBody(text: string): Record<string, unknown> {
  return { textQuery: text, pageSize: 1, languageCode: "en" };
}

export function buildSearchBody(req: TextSearchRequest): Record<string, unknown> {
  const { south, west, north, east } = req.bounds;
  return {
    textQuery: req.textQuery,
    pageSize: 20,
    languageCode: "en",
    locationRestriction: {
      rectangle: { low: { latitude: south, longitude: west }, high: { latitude: north, longitude: east } },
    },
    ...(req.includedType ? { includedType: req.includedType, strictTypeFiltering: true } : {}),
  };
}

/** One attempt with an abort timer. Never throws, never logs. */
export async function timedFetch(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  f: typeof fetch,
): Promise<{ ok: true; res: Response } | { ok: false; reason: "timeout" | "network" }> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const res = await f(url, { ...init, signal: controller.signal });
    return { ok: true, res };
  } catch {
    return { ok: false, reason: timedOut ? "timeout" : "network" };
  } finally {
    clearTimeout(timer);
  }
}

export function failureForStatus(status: number, bodyText: string): PlacesFailure {
  if (status === 429) return /quota/i.test(bodyText) ? "quota" : "rate_limit";
  if (status === 401 || status === 403) return "auth";
  if (status >= 500) return "server_error";
  return "http_error";
}

const PRICE_LEVELS: Record<string, 1 | 2 | 3 | 4> = {
  PRICE_LEVEL_INEXPENSIVE: 1,
  PRICE_LEVEL_MODERATE: 2,
  PRICE_LEVEL_EXPENSIVE: 3,
  PRICE_LEVEL_VERY_EXPENSIVE: 4,
};
export function parsePriceLevel(v: unknown): 1 | 2 | 3 | 4 | null {
  return typeof v === "string" && Object.hasOwn(PRICE_LEVELS, v) ? PRICE_LEVELS[v] : null;
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const rec = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" ? (v as Record<string, unknown>) : {};

const ResponseSchema = z.object({ places: z.array(z.unknown()).optional() });

function parsePlace(raw: unknown): RawPlace | null {
  const p = rec(raw);
  if (typeof p.id !== "string") return null;
  const loc = rec(p.location);
  return {
    id: p.id,
    name: str(rec(p.displayName).text),
    types: Array.isArray(p.types) ? p.types.filter((t): t is string => typeof t === "string") : [],
    location: finite(loc.latitude) && finite(loc.longitude) ? { lat: loc.latitude, lng: loc.longitude } : null,
    businessStatus: str(p.businessStatus),
    rating: finite(p.rating) ? p.rating : null,
    ratingCount: finite(p.userRatingCount) ? p.userRatingCount : null,
    priceLevel: parsePriceLevel(p.priceLevel),
  };
}

export function parseAreaCandidate(raw: unknown): AreaCandidate | null {
  const p = rec(raw);
  if (typeof p.id !== "string") return null;
  const low = rec(rec(p.viewport).low);
  const high = rec(rec(p.viewport).high);
  const ok = finite(low.latitude) && finite(low.longitude) && finite(high.latitude) && finite(high.longitude);
  return {
    id: p.id,
    types: Array.isArray(p.types) ? p.types.filter((t): t is string => typeof t === "string") : [],
    viewport: ok
      ? { south: low.latitude as number, west: low.longitude as number, north: high.latitude as number, east: high.longitude as number }
      : null,
  };
}

async function post<T>(
  body: Record<string, unknown>,
  mask: string,
  o: PlacesOptions,
  parse: (places: unknown[]) => T,
): Promise<PlacesResult<T>> {
  if (!o.apiKey) return { ok: false, reason: "no_key" };
  try {
    const sent = await timedFetch(
      PLACES_SEARCH_URL,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": o.apiKey, "X-Goog-FieldMask": mask },
        body: JSON.stringify(body),
        // Keyed request: refuse redirects so the key never leaves places.googleapis.com.
        redirect: "error",
        cache: "no-store",
      },
      o.timeoutMs ?? PLACES_TIMEOUT_MS,
      o.fetch,
    );
    if (!sent.ok) return { ok: false, reason: sent.reason };
    const { res } = sent;
    let text: string;
    try {
      text = await res.text();
    } catch {
      return { ok: false, reason: "network" };
    }
    if (res.status < 200 || res.status >= 300) return { ok: false, reason: failureForStatus(res.status, text) };
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, reason: "invalid_response" };
    }
    const parsed = ResponseSchema.safeParse(json);
    if (!parsed.success) return { ok: false, reason: "invalid_response" };
    return { ok: true, value: parse(parsed.data.places ?? []) };
  } catch {
    return { ok: false, reason: "invalid_response" };
  }
}

export function lookupArea(text: string, o: PlacesOptions): Promise<PlacesResult<AreaCandidate | null>> {
  return post(buildAreaBody(text), AREA_FIELD_MASK, o, (places) => (places.length ? parseAreaCandidate(places[0]) : null));
}

export function searchText(req: TextSearchRequest, o: PlacesOptions): Promise<PlacesResult<RawPlace[]>> {
  return post(buildSearchBody(req), SEARCH_FIELD_MASK, o, (places) =>
    places.map(parsePlace).filter((p): p is RawPlace => p !== null),
  );
}
