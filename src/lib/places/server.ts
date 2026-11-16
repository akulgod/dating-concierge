import "server-only";
import type { AreaCandidate, RawPlace, TextSearchRequest } from "@/lib/core/places";
import { lookupArea, searchText, type PlacesResult } from "./google";

// Server-only. Never NEXT_PUBLIC_. GOOGLE_PLACES_API_KEY is read only here.
// It is not set in CI or cloud sessions: everything then falls back to curated cards (R39).
export function hasPlacesKey(): boolean {
  return Boolean(process.env.GOOGLE_PLACES_API_KEY);
}

export function lookupAreaWithEnv(text: string): Promise<PlacesResult<AreaCandidate | null>> {
  return lookupArea(text, { apiKey: process.env.GOOGLE_PLACES_API_KEY, fetch: globalThis.fetch });
}

export function searchTextWithEnv(req: TextSearchRequest): Promise<PlacesResult<RawPlace[]>> {
  return searchText(req, { apiKey: process.env.GOOGLE_PLACES_API_KEY, fetch: globalThis.fetch });
}
