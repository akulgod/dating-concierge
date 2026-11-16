import { z } from "zod";
import type { Category } from "./categories";
import {
  AVATAR_HOST_RE,
  GOOGLE_LINK_HOST_RE,
  PHOTO_NAME_RE,
  kindArt,
  kindEmoji,
  kindLabel,
  type PhotoSize,
  type PlaceDetails,
  type PlaceKind,
} from "./places";

export type PoolCardRef = { id: string; placeId: string; kind: PlaceKind };
export type PlaceCardBase = { id: string; kind: PlaceKind; label: string; emoji: string; art: Category; mapsUrl: string };
export type PlaceCredit = { name: string; profileUrl: string; avatarSrc: string | null };
export type PlaceViewOk = PlaceCardBase & {
  status: "ok";
  name: string;
  shortArea: string | null;
  rating: string | null;
  price: { text: string; label: string } | null;
  photo: { src: string; credit: PlaceCredit; viewUrl: string } | null;
};
export type PlaceViewUnavailable = PlaceCardBase & { status: "unavailable" };
export type PlaceView = PlaceViewOk | PlaceViewUnavailable;

const ownPath = z.string().startsWith("/s/");
const httpsUrl = z.string().startsWith("https://");
const baseShape = {
  id: z.string(),
  kind: z.string(),
  label: z.string(),
  emoji: z.string(),
  art: z.string(),
  mapsUrl: httpsUrl,
};
export const PlaceViewSchema = z.discriminatedUnion("status", [
  z.strictObject({
    ...baseShape,
    status: z.literal("ok"),
    name: z.string(),
    shortArea: z.string().nullable(),
    rating: z.string().nullable(),
    price: z.strictObject({ text: z.string(), label: z.string() }).nullable(),
    photo: z
      .strictObject({
        src: ownPath,
        viewUrl: httpsUrl,
        credit: z.strictObject({ name: z.string(), profileUrl: httpsUrl, avatarSrc: ownPath.nullable() }),
      })
      .nullable(),
  }),
  z.strictObject({ ...baseShape, status: z.literal("unavailable") }),
]) as unknown as z.ZodType<PlaceView>;

export type PhotoUrlFn = (size: PhotoSize, ref: string) => string | null;

export function formatRating(rating: number | null, count: number | null): string | null {
  if (rating === null) return null;
  const r = rating.toFixed(1);
  return count === null ? `${r} ★` : `${r} ★ (${count.toLocaleString("en-US")})`;
}

const SYMBOLS: Record<string, string> = { INR: "₹", GBP: "£", EUR: "€", JPY: "¥", USD: "$" };
export function currencySymbol(code: string | null): string {
  return (code !== null && SYMBOLS[code]) || "$";
}

export function formatPrice(level: 1 | 2 | 3 | 4 | null, currency: string | null): { text: string; label: string } | null {
  if (level === null) return null;
  return { text: currencySymbol(currency).repeat(level), label: `Price level ${level} of 4` };
}

export function mapsUrl(placeId: string, kind: PlaceKind): string {
  return (
    "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent(kindLabel(kind)) +
    "&query_place_id=" +
    encodeURIComponent(placeId)
  );
}

export function normaliseGoogleUrl(raw: string | null): string | null {
  if (typeof raw !== "string") return null;
  let s = raw.trim();
  if (s.startsWith("//")) s = "https:" + s;
  if (!s.startsWith("https://") || s.length > 500 || /\s/.test(s)) return null;
  try {
    new URL(s);
  } catch {
    return null;
  }
  return s;
}

export function isGoogleLink(url: string): boolean {
  try {
    return GOOGLE_LINK_HOST_RE.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

export function isAvatarUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && AVATAR_HOST_RE.test(u.hostname);
  } catch {
    return false;
  }
}

export function placeCardBase(ref: PoolCardRef): PlaceCardBase {
  return {
    id: ref.id,
    kind: ref.kind,
    label: kindLabel(ref.kind),
    emoji: kindEmoji(ref.kind),
    art: kindArt(ref.kind),
    mapsUrl: mapsUrl(ref.placeId, ref.kind),
  };
}

export function placeDeckActivity(ref: PoolCardRef): { id: string; title: string; category: string; emoji: string; blurb: string } {
  return { id: ref.id, title: kindLabel(ref.kind), category: kindArt(ref.kind), emoji: kindEmoji(ref.kind), blurb: "" };
}

export function photoSrc(code: string, cardId: string, token: string): string {
  return `/s/${code}/photo/${cardId}?t=${token}`;
}

const clean = (s: string | null, max: number): string | null => {
  const t = s?.trim().slice(0, max);
  return t ? t : null;
};

export function toPlaceView(
  ref: PoolCardRef,
  details: PlaceDetails | null,
  opts: { photo: "card" | "row" | "none"; photoUrl: PhotoUrlFn },
): PlaceView {
  const base = placeCardBase(ref);
  const name = details ? clean(details.name, 200) : null;
  if (!details || name === null) return { ...base, status: "unavailable" };

  const r = details.rating;
  const rating = typeof r === "number" && Number.isFinite(r) && r >= 1 && r <= 5 ? r : null;
  const c = details.ratingCount;
  const count = typeof c === "number" && Number.isInteger(c) && c >= 0 ? c : null;
  const currency = details.priceCurrency !== null && /^[A-Z]{3}$/.test(details.priceCurrency) ? details.priceCurrency : null;

  return {
    ...base,
    status: "ok",
    name,
    shortArea: clean(details.shortArea, 100),
    rating: formatRating(rating, count),
    price: formatPrice(details.priceLevel, currency),
    photo: buildPhoto(ref, details, opts),
  };
}

function buildPhoto(
  ref: PoolCardRef,
  details: PlaceDetails,
  opts: { photo: "card" | "row" | "none"; photoUrl: PhotoUrlFn },
): PlaceViewOk["photo"] {
  const p = details.photo;
  if (opts.photo === "none" || !p) return null;
  if (p.name.length > 1000 || !PHOTO_NAME_RE.test(p.name) || !p.name.startsWith(`places/${ref.placeId}/photos/`)) return null;
  const authorName = clean(p.authorName, 200);
  if (authorName === null) return null;
  const profileUrl = normaliseGoogleUrl(p.authorUri);
  if (profileUrl === null || !isGoogleLink(profileUrl)) return null;
  const viewUrl = normaliseGoogleUrl(p.googleMapsUri);
  if (viewUrl === null || !isGoogleLink(viewUrl)) return null;
  const src = opts.photoUrl(opts.photo, p.name);
  if (src === null) return null;
  let avatarSrc: string | null = null;
  if (opts.photo === "card") {
    const a = normaliseGoogleUrl(p.authorPhotoUri);
    if (a !== null && isAvatarUrl(a)) avatarSrc = opts.photoUrl("avatar", a);
  }
  return { src, viewUrl, credit: { name: authorName, profileUrl, avatarSrc } };
}

export function wantedPlaceIds(ids: readonly string[], index: number, have: ReadonlySet<string>): string[] {
  return [ids[index], ids[index + 1]].filter((id): id is string => id !== undefined && !have.has(id));
}
