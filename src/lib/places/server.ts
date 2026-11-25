import "server-only";
import type { AreaCandidate, PlaceDetails, RawPlace, TextSearchRequest } from "@/lib/core/places";
import { fetchAvatar, fetchPhotoMedia, getPlaceDetails, type MediaResult } from "./details";
import type { RawPrediction } from "@/lib/core/area-suggest";
import { autocompleteAreas } from "./autocomplete";
import { lookupAreaById } from "./area-by-id";
import { lookupArea, searchText, type PlacesResult } from "./google";
import { loggingFetch, printPlacesCall } from "./logging-fetch";
import { openPhotoToken, photoTokenKey, sealPhotoToken, type PhotoTokenPayload } from "./photo-token";

// Server-only. Never NEXT_PUBLIC_. GOOGLE_PLACES_API_KEY is read only here.
// It is not set in CI or cloud sessions: everything then falls back to curated cards.
// Every Google call goes through this logging wrapper (beta debugging; see logging-fetch.ts).
const placesFetch = loggingFetch((input, init) => globalThis.fetch(input, init), printPlacesCall);

export function hasPlacesKey(): boolean {
  return Boolean(process.env.GOOGLE_PLACES_API_KEY);
}

export function lookupAreaWithEnv(text: string): Promise<PlacesResult<AreaCandidate | null>> {
  return lookupArea(text, { apiKey: process.env.GOOGLE_PLACES_API_KEY, fetch: placesFetch });
}

export function autocompleteAreasWithEnv(text: string): Promise<PlacesResult<RawPrediction[]>> {
  return autocompleteAreas(text, { apiKey: process.env.GOOGLE_PLACES_API_KEY, fetch: placesFetch });
}

export function lookupAreaByIdWithEnv(placeId: string): Promise<PlacesResult<AreaCandidate>> {
  return lookupAreaById(placeId, { apiKey: process.env.GOOGLE_PLACES_API_KEY, fetch: placesFetch });
}

export function getPlaceDetailsWithEnv(placeId: string, opts?: { hours: boolean }): Promise<PlacesResult<PlaceDetails>> {
  return getPlaceDetails(placeId, { apiKey: process.env.GOOGLE_PLACES_API_KEY, fetch: globalThis.fetch }, opts ?? { hours: false });
}

export function fetchPhotoMediaWithEnv(photoName: string, maxWidthPx: number): Promise<MediaResult> {
  return fetchPhotoMedia(photoName, maxWidthPx, { apiKey: process.env.GOOGLE_PLACES_API_KEY, fetch: placesFetch });
}

export function fetchAvatarWithEnv(avatarUrl: string, sizePx: number): Promise<MediaResult> {
  return fetchAvatar(avatarUrl, sizePx, { apiKey: process.env.GOOGLE_PLACES_API_KEY, fetch: placesFetch });
}

export function searchTextWithEnv(req: TextSearchRequest): Promise<PlacesResult<RawPlace[]>> {
  return searchText(req, { apiKey: process.env.GOOGLE_PLACES_API_KEY, fetch: placesFetch });
}

// The photo-token key is derived from the Google key: no key, no tokens, no photos.
function photoKey(): Buffer | null {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  return apiKey ? photoTokenKey(apiKey) : null;
}

export function sealPhotoRefWithEnv(p: PhotoTokenPayload): string | null {
  const key = photoKey();
  return key ? sealPhotoToken(key, p) : null;
}

export function openPhotoRefWithEnv(token: string): PhotoTokenPayload | null {
  const key = photoKey();
  return key ? openPhotoToken(key, token) : null;
}
