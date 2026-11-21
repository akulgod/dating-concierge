import { PLACE_ID_RE, type AreaCandidate } from "@/lib/core/places";
import { detailsUrl } from "./details";
import {
  PLACES_TIMEOUT_MS,
  failureForStatus,
  parseAreaCandidate,
  timedFetch,
  type PlacesOptions,
  type PlacesResult,
} from "./google";

export const AREA_ID_FIELD_MASK = "id,types,viewport";

/** Resolves a place ID to an area candidate with one Place Details call (Essentials SKU). Never logs. */
export async function lookupAreaById(placeId: string, o: PlacesOptions): Promise<PlacesResult<AreaCandidate>> {
  if (!o.apiKey) return { ok: false, reason: "no_key" };
  if (!PLACE_ID_RE.test(placeId)) return { ok: false, reason: "invalid_response" };
  try {
    const sent = await timedFetch(
      detailsUrl(placeId),
      {
        method: "GET",
        headers: { "X-Goog-Api-Key": o.apiKey, "X-Goog-FieldMask": AREA_ID_FIELD_MASK },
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
    const value = parseAreaCandidate(json);
    if (!value) return { ok: false, reason: "invalid_response" };
    return { ok: true, value };
  } catch {
    return { ok: false, reason: "invalid_response" };
  }
}
