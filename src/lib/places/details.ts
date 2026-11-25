import type { PlacesFailure } from "@/lib/core/log-event";
import { AVATAR_HOST_RE, PHOTO_NAME_RE, PLACE_ID_RE, type PlaceDetails } from "@/lib/core/places";
import { parseOpeningHours } from "@/lib/core/opening-hours";
import { failureForStatus, parsePriceLevel, timedFetch, type PlacesOptions, type PlacesResult } from "./google";

export const DETAILS_FIELD_MASK = "id,displayName,addressComponents,rating,userRatingCount,priceLevel,priceRange,photos";
export const DETAILS_HOURS_FIELD_MASK = DETAILS_FIELD_MASK + ",currentOpeningHours,regularOpeningHours";
export const DETAILS_TIMEOUT_MS = 3000;
export const PHOTO_URI_TIMEOUT_MS = 3000; // hop 1 (JSON)
export const MEDIA_TIMEOUT_MS = 4000; // hop 2 (photo bytes) and avatars
export const PHOTO_MAX_BYTES = 5_000_000;
export const AVATAR_MAX_BYTES = 1_000_000;

export type MediaResult =
  | { ok: true; contentType: string; body: ArrayBuffer }
  | { ok: false; reason: PlacesFailure };

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_URL_CHARS = 1000;

export function detailsUrl(placeId: string): string {
  return `https://places.googleapis.com/v1/places/${placeId}?languageCode=en`;
}

export function photoUriRequestUrl(photoName: string, maxWidthPx: number): string {
  return `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=${maxWidthPx}&skipHttpRedirect=true`;
}

/** An https URL on Google's image hosts, or null. Accepts a protocol-relative "//host/path". */
export function googleImageUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let s = raw.trim();
  if (s.startsWith("//")) s = `https:${s}`;
  if (s.length === 0 || s.length > MAX_URL_CHARS) return null;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !AVATAR_HOST_RE.test(u.hostname)) return null;
  return s;
}

export function avatarUrlAtSize(url: string, px: number): string {
  return url.replace(/=s\d+((?:-[A-Za-z0-9-]*)?)$/, `=s${px}$1`);
}

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const rec = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

const AREA_TYPE_ORDER = ["neighborhood", "sublocality_level_1", "sublocality", "locality"];

function shortAreaOf(components: unknown): string | null {
  if (!Array.isArray(components)) return null;
  const list = components.map(rec);
  for (const t of AREA_TYPE_ORDER) {
    const hit = list.find((c) => Array.isArray(c.types) && c.types.includes(t));
    if (hit) return str(hit.longText);
  }
  return null;
}

function parseDetails(raw: Record<string, unknown>): PlaceDetails {
  const first = Array.isArray(raw.photos) ? rec(raw.photos[0]) : {};
  const attr = Array.isArray(first.authorAttributions) ? rec(first.authorAttributions[0]) : {};
  const name = str(first.name);
  return {
    id: str(raw.id),
    name: str(rec(raw.displayName).text),
    shortArea: shortAreaOf(raw.addressComponents),
    rating: typeof raw.rating === "number" && Number.isFinite(raw.rating) ? raw.rating : null,
    ratingCount:
      typeof raw.userRatingCount === "number" && Number.isFinite(raw.userRatingCount) ? raw.userRatingCount : null,
    priceLevel: parsePriceLevel(raw.priceLevel),
    priceCurrency: str(rec(rec(raw.priceRange).startPrice).currencyCode),
    photo: name
      ? {
          name,
          authorName: str(attr.displayName),
          authorUri: str(attr.uri),
          authorPhotoUri: str(attr.photoUri),
          googleMapsUri: str(first.googleMapsUri),
        }
      : null,
  };
}

async function readText(res: Response): Promise<string | null> {
  try {
    return await res.text();
  } catch {
    return null;
  }
}

export async function getPlaceDetails(
  placeId: string,
  o: PlacesOptions,
  opts: { hours: boolean } = { hours: false },
): Promise<PlacesResult<PlaceDetails>> {
  if (!o.apiKey) return { ok: false, reason: "no_key" };
  if (!PLACE_ID_RE.test(placeId)) return { ok: false, reason: "invalid_response" };
  try {
    const sent = await timedFetch(
      detailsUrl(placeId),
      {
        method: "GET",
        headers: { "X-Goog-Api-Key": o.apiKey, "X-Goog-FieldMask": opts.hours ? DETAILS_HOURS_FIELD_MASK : DETAILS_FIELD_MASK },
        // Keyed request: refuse redirects so the key never leaves places.googleapis.com.
        redirect: "error",
        cache: "no-store",
      },
      o.timeoutMs ?? DETAILS_TIMEOUT_MS,
      o.fetch,
    );
    if (!sent.ok) return { ok: false, reason: sent.reason };
    const { res } = sent;
    const text = await readText(res);
    if (text === null) return { ok: false, reason: "network" };
    if (res.status < 200 || res.status >= 300) return { ok: false, reason: failureForStatus(res.status, text) };
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, reason: "invalid_response" };
    }
    if (!json || typeof json !== "object" || Array.isArray(json)) return { ok: false, reason: "invalid_response" };
    const raw = json as Record<string, unknown>;
    const value = parseDetails(raw);
    if (opts.hours) {
      value.hours = {
        current: parseOpeningHours(raw.currentOpeningHours, "current"),
        regular: parseOpeningHours(raw.regularOpeningHours, "regular"),
      };
    }
    return { ok: true, value };
  } catch {
    return { ok: false, reason: "invalid_response" };
  }
}

/** Header-less, redirect-refusing image fetch with type and size checks. */
async function fetchImage(url: string, maxBytes: number, f: typeof fetch, timeoutMs: number): Promise<MediaResult> {
  try {
    const sent = await timedFetch(url, { method: "GET", redirect: "error", cache: "no-store" }, timeoutMs, f);
    if (!sent.ok) return { ok: false, reason: sent.reason };
    const { res } = sent;
    if (res.status !== 200) {
      return { ok: false, reason: failureForStatus(res.status, "") };
    }
    const contentType = (res.headers.get("content-type") ?? "").trim().toLowerCase();
    if (!IMAGE_TYPES.some((t) => contentType.startsWith(t))) return { ok: false, reason: "invalid_response" };
    const declared = Number(res.headers.get("content-length"));
    if (res.headers.get("content-length") !== null && Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, reason: "invalid_response" };
    }
    let body: ArrayBuffer;
    try {
      body = await res.arrayBuffer();
    } catch {
      return { ok: false, reason: "network" };
    }
    if (body.byteLength > maxBytes) return { ok: false, reason: "invalid_response" };
    return { ok: true, contentType, body };
  } catch {
    return { ok: false, reason: "invalid_response" };
  }
}

export async function fetchPhotoMedia(photoName: string, maxWidthPx: number, o: PlacesOptions): Promise<MediaResult> {
  if (!o.apiKey) return { ok: false, reason: "no_key" };
  if (
    typeof photoName !== "string"
    || photoName.length > MAX_URL_CHARS
    || !PHOTO_NAME_RE.test(photoName)
    || !Number.isInteger(maxWidthPx)
    || maxWidthPx < 1
    || maxWidthPx > 4800
  ) {
    return { ok: false, reason: "invalid_response" };
  }
  try {
    // Hop 1: the only request that carries the key.
    const sent = await timedFetch(
      photoUriRequestUrl(photoName, maxWidthPx),
      { method: "GET", headers: { "X-Goog-Api-Key": o.apiKey }, redirect: "error", cache: "no-store" },
      PHOTO_URI_TIMEOUT_MS,
      o.fetch,
    );
    if (!sent.ok) return { ok: false, reason: sent.reason };
    const { res } = sent;
    const text = await readText(res);
    if (text === null) return { ok: false, reason: "network" };
    if (res.status !== 200) {
      return { ok: false, reason: res.status === 403 ? "quota" : failureForStatus(res.status, text) };
    }
    let uri: string | null = null;
    try {
      uri = googleImageUrl(rec(JSON.parse(text)).photoUri);
    } catch {
      uri = null;
    }
    if (!uri) return { ok: false, reason: "invalid_response" };
    // Hop 2: no headers, so the key never leaves places.googleapis.com.
    return await fetchImage(uri, PHOTO_MAX_BYTES, o.fetch, MEDIA_TIMEOUT_MS);
  } catch {
    return { ok: false, reason: "invalid_response" };
  }
}

export async function fetchAvatar(avatarUrl: string, sizePx: number, o: PlacesOptions): Promise<MediaResult> {
  if (!o.apiKey) return { ok: false, reason: "no_key" };
  const url = googleImageUrl(avatarUrl);
  if (!url) return { ok: false, reason: "invalid_response" };
  return fetchImage(avatarUrlAtSize(url, sizePx), AVATAR_MAX_BYTES, o.fetch, MEDIA_TIMEOUT_MS);
}
