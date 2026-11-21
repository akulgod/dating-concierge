import {
  KIND_INFO,
  PLACE_ID_RE,
  PLACE_KINDS,
  kindForTypes,
  type AreaCandidate,
  type Bounds,
  type LatLng,
  type PlaceKind,
  type RawPlace,
  type TextSearchRequest,
} from "./places";
import { seededRandom, shuffle } from "./random";
import type { Role } from "./view";

export const AREA_ACCEPTED_TYPES = [
  "locality", "postal_town", "sublocality", "sublocality_level_1", "sublocality_level_2",
  "sublocality_level_3", "sublocality_level_4", "sublocality_level_5", "neighborhood",
  "administrative_area_level_2", "administrative_area_level_3", "colloquial_area",
] as const;
export const AREA_PRECISE_TYPES = [
  "street_address", "route", "intersection", "premise", "subpremise", "establishment",
  "point_of_interest", "postal_code", "plus_code", "street_number",
] as const;

export type AreaClass = { kind: "ok"; placeId: string; bounds: Bounds } | { kind: "not_found" } | { kind: "too_precise" };

export function classifyArea(best: AreaCandidate | null): AreaClass {
  if (!best) return { kind: "not_found" };
  const has = (list: readonly string[]) => best.types.some((t) => list.includes(t));
  if (has(AREA_PRECISE_TYPES)) return { kind: "too_precise" };
  if (has(AREA_ACCEPTED_TYPES) && best.viewport !== null && PLACE_ID_RE.test(best.id)) {
    return { kind: "ok", placeId: best.id, bounds: best.viewport };
  }
  return { kind: "not_found" };
}

/** R48, A13: Swipe again may copy bounds only if Google returned them at most 20 days ago. */
export const BOUNDS_COPY_MAX_MS = 20 * 24 * 60 * 60 * 1000;
export function canCopyBounds(boundsAt: Date | null, now: Date): boolean {
  return boundsAt !== null && now.getTime() - boundsAt.getTime() <= BOUNDS_COPY_MAX_MS;
}

export type SearchPerson = { role: Role; kinds: readonly PlaceKind[]; query: string | null };
export type PlannedSearch =
  | { type: "kind"; kind: PlaceKind; servedBy: Role[] }
  | { type: "query"; text: string; servedBy: Role[] };
export const MAX_SEARCHES = 3;
export const SEARCH_PAGE_SIZE = 20;
export const INELIGIBLE_STATUSES = ["CLOSED_PERMANENTLY", "CLOSED_TEMPORARILY", "FUTURE_OPENING"] as const;

const ROLE_ORDER: readonly Role[] = ["creator", "guest"];
const normaliseQuery = (q: string) => q.trim().toLowerCase().replace(/\s+/g, " ");

export function planSearches(creator: SearchPerson, guest: SearchPerson, sessionId: string): PlannedSearch[] {
  const rngK = seededRandom(sessionId + ":kinds");
  const rngP = seededRandom(sessionId + ":people");
  const people = [creator, guest];
  const shared = shuffle(
    PLACE_KINDS.filter((k) => creator.kinds.includes(k) && guest.kinds.includes(k)),
    rngK,
  );
  const first = rngP() < 0.5 ? creator : guest;
  const second = first === creator ? guest : creator;
  const only = (p: SearchPerson) => PLACE_KINDS.filter((k) => p.kinds.includes(k) && !shared.includes(k));
  // Fixed rng consumption order: creator's list, then guest's.
  const cOnly = shuffle(only(creator), rngK);
  const gOnly = shuffle(only(guest), rngK);
  const firstOnly = first === creator ? cOnly : gOnly;
  const secondOnly = first === creator ? gOnly : cOnly;

  const out: PlannedSearch[] = [];
  const usedKinds = new Set<PlaceKind>();
  const usedQueries = new Set<string>();
  const full = () => out.length >= MAX_SEARCHES;
  const addKind = (kind: PlaceKind) => {
    if (full() || usedKinds.has(kind)) return;
    usedKinds.add(kind);
    out.push({ type: "kind", kind, servedBy: ROLE_ORDER.filter((r) => people.find((p) => p.role === r)!.kinds.includes(kind)) });
  };

  if (shared.length > 0) addKind(shared[0]);
  for (const p of [first, second]) {
    if (full() || p.query === null) continue;
    const norm = normaliseQuery(p.query);
    if (norm === "" || usedQueries.has(norm)) continue;
    usedQueries.add(norm);
    const servedBy = ROLE_ORDER.filter((r) => {
      const q = people.find((x) => x.role === r)!.query;
      return q !== null && normaliseQuery(q) === norm;
    });
    out.push({ type: "query", text: p.query, servedBy });
  }
  for (const k of shared.slice(1)) addKind(k);
  const a = [...firstOnly];
  const b = [...secondOnly];
  let turnA = true;
  while (!full() && (a.length > 0 || b.length > 0)) {
    const list = (turnA && a.length > 0) || b.length === 0 ? a : b;
    addKind(list.shift()!);
    turnA = !turnA;
  }
  return out;
}

export function toTextSearch(s: PlannedSearch, bounds: Bounds): TextSearchRequest {
  if (s.type === "kind") {
    return { textQuery: KIND_INFO[s.kind].term, includedType: KIND_INFO[s.kind].includedType, bounds };
  }
  return { textQuery: s.text, includedType: null, bounds };
}

export function inBounds(p: LatLng, b: Bounds): boolean {
  if (p.lat < b.south || p.lat > b.north) return false;
  return b.west <= b.east ? p.lng >= b.west && p.lng <= b.east : p.lng >= b.west || p.lng <= b.east;
}

export type Candidate = {
  ref: number;
  place: RawPlace & { name: string; location: LatLng };
  kind: PlaceKind;
  searchIndex: number;
  rankInSearch: number;
  servedBy: Role[];
};

export function collectCandidates(
  searches: readonly PlannedSearch[],
  results: readonly (readonly RawPlace[])[],
  bounds: Bounds,
): Candidate[] {
  const byId = new Map<string, Candidate>();
  const out: Candidate[] = [];
  searches.forEach((search, i) => {
    (results[i] ?? []).forEach((p, j) => {
      const name = p.name?.trim();
      if (!PLACE_ID_RE.test(p.id) || !name) return;
      if (p.businessStatus !== null && (INELIGIBLE_STATUSES as readonly string[]).includes(p.businessStatus)) return;
      if (p.location === null || !inBounds(p.location, bounds)) return;
      const kind = kindForTypes(p.types, search.type === "kind" ? search.kind : null);
      if (kind === null) return;
      const existing = byId.get(p.id);
      if (existing) {
        existing.servedBy = ROLE_ORDER.filter((r) => existing.servedBy.includes(r) || search.servedBy.includes(r));
        return;
      }
      const c: Candidate = {
        ref: out.length + 1,
        place: { ...p, name, location: p.location },
        kind,
        searchIndex: i,
        rankInSearch: j,
        servedBy: ROLE_ORDER.filter((r) => search.servedBy.includes(r)),
      };
      byId.set(p.id, c);
      out.push(c);
    });
  });
  return out;
}
