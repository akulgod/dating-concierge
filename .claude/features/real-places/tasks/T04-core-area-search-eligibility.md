# T04: Core: area classification, bounds age, search plan, eligibility

Feature: real-places
Status: done
Model: sonnet
Depends on: T03
Parallel group: C (with T07, T08; disjoint files)
Covers: AT4, AT5 (classification), AT22 (order), AT23, AT57 (bounds-age rule); R3, R17, R18, R44, R48

## Goal
Pure functions that classify the area lookup's best result, decide whether stored bounds may be copied by "Swipe again", choose up to 3 place searches in the spec's order with seeded per-session randomness, and turn Google results into deduplicated eligible candidates with reference numbers and "serves" tags.

## Context to read first
- `CLAUDE.md`
- `.claude/features/real-places/spec.md`: R3, R16–R18, R21 ("serves"), R44, R48, A13, AT4, AT5, AT22, AT23, AT57
- `.claude/features/real-places/plan.md` → *Fixed lists* (area types, business status), *Server logic → Pure core* (`place-search.ts`)
- `src/lib/core/places.ts` (T03), `src/lib/core/random.ts` (`seededRandom`), `src/lib/core/select-deck.ts` (its private Fisher–Yates `shuffle`, to copy)

## Design (copied from plan.md)
**`src/lib/core/random.ts`**: add `export function shuffle<T>(items: readonly T[], rng: () => number): T[]` (Fisher–Yates, identical to `select-deck.ts`'s private one; leave `select-deck.ts` unchanged).

**`src/lib/core/place-search.ts`**
```ts
export const AREA_ACCEPTED_TYPES = ["locality", "postal_town", "sublocality", "sublocality_level_1", "sublocality_level_2",
  "sublocality_level_3", "sublocality_level_4", "sublocality_level_5", "neighborhood",
  "administrative_area_level_2", "administrative_area_level_3", "colloquial_area"] as const;
export const AREA_PRECISE_TYPES = ["street_address", "route", "intersection", "premise", "subpremise", "establishment",
  "point_of_interest", "postal_code", "plus_code", "street_number"] as const;
export type AreaClass = { kind: "ok"; placeId: string; bounds: Bounds } | { kind: "not_found" } | { kind: "too_precise" };
export function classifyArea(best: AreaCandidate | null): AreaClass;
// null → not_found; any type in PRECISE → too_precise (precise wins); any type in ACCEPTED, viewport !== null and
// PLACE_ID_RE.test(id) → ok; else not_found

/** R48, A13: Swipe again may copy bounds only if Google returned them at most 20 days ago. */
export const BOUNDS_COPY_MAX_MS = 20 * 24 * 60 * 60 * 1000;
export function canCopyBounds(boundsAt: Date | null, now: Date): boolean; // boundsAt !== null && now - boundsAt <= BOUNDS_COPY_MAX_MS

export type SearchPerson = { role: Role; kinds: readonly PlaceKind[]; query: string | null };
export type PlannedSearch =
  | { type: "kind"; kind: PlaceKind; servedBy: Role[] }
  | { type: "query"; text: string; servedBy: Role[] };
export const MAX_SEARCHES = 3;
export const SEARCH_PAGE_SIZE = 20;
export const INELIGIBLE_STATUSES = ["CLOSED_PERMANENTLY", "CLOSED_TEMPORARILY", "FUTURE_OPENING"] as const;
export function planSearches(creator: SearchPerson, guest: SearchPerson, sessionId: string): PlannedSearch[];
export function toTextSearch(s: PlannedSearch, bounds: Bounds): TextSearchRequest;
// kind → { textQuery: KIND_INFO[kind].term, includedType: KIND_INFO[kind].includedType, bounds }
// query → { textQuery: s.text, includedType: null, bounds }
export function inBounds(p: LatLng, b: Bounds): boolean;
// b.south <= lat <= b.north, and lng: b.west <= b.east ? b.west <= lng <= b.east : (lng >= b.west || lng <= b.east)
export type Candidate = { ref: number; place: RawPlace & { name: string; location: LatLng }; kind: PlaceKind;
  searchIndex: number; rankInSearch: number; servedBy: Role[] };
export function collectCandidates(searches: readonly PlannedSearch[], results: readonly (readonly RawPlace[])[], bounds: Bounds): Candidate[];
```
**`planSearches`** (R17, pinned so tests are deterministic):
1. `rngK = seededRandom(sessionId + ":kinds")`, `rngP = seededRandom(sessionId + ":people")`.
2. `shared` = kinds in both lists, in `PLACE_KINDS` order, then `shuffle(shared, rngK)`.
3. `first = rngP() < 0.5 ? creator : guest`; `second` = the other.
4. `cOnly = shuffle(creator kinds not in shared (PLACE_KINDS order), rngK)`, **then** `gOnly = shuffle(guest kinds not in shared, rngK)`. This rng consumption order is fixed.
5. Build the list, stopping as soon as it has 3 entries:
   - (1) `shared[0]` if any;
   - (2) `first.query`, then `second.query` (skip null). Normalise with `trim().toLowerCase().replace(/\s+/g, " ")`; equal queries are one search with `servedBy` both roles;
   - (3) `shared[1..]`;
   - (4) alternate between `first`'s only-list and `second`'s, starting with `first`; when one runs out, continue with the other.
6. No kind twice, no normalised query twice.
7. A kind search's `servedBy` = every role whose `kinds` include it, in the order `["creator", "guest"]`. A query search's `servedBy` = `[owner]`, or both roles for a shared query. The search text is the owner's query as given (the first owner's for a shared query).

**`collectCandidates`** (R18, pinned):
- For search `i` (plan order) and result `j` (Google order), a result is **eligible** iff:
  - `PLACE_ID_RE.test(place.id)` (T01b G5: Google sets no maximum place-ID length; dropping such a result keeps `toPoolCards` (T05) from throwing and failing a whole build);
  - `name?.trim()` is non-empty;
  - `businessStatus` is not in `INELIGIBLE_STATUSES` (a missing status, `OPERATIONAL`, `BUSINESS_STATUS_UNSPECIFIED` or any other value is fine);
  - `location !== null && inBounds(location, bounds)`;
  - `kindForTypes(types, search.type === "kind" ? search.kind : null) !== null`.
- Deduplicate by `place.id`. The **first** eligible occurrence fixes `kind`, `searchIndex = i`, `rankInSearch = j` and `place` (with `name` trimmed). Later eligible occurrences only add their search's `servedBy` roles (union, in `["creator","guest"]` order).
- `ref` = 1..n in first-appearance order. Ineligible results are dropped silently.

## Files
- Create: `src/lib/core/place-search.ts`, `src/lib/core/place-search.test.ts`
- Modify: `src/lib/core/random.ts` (export `shuffle`)

## Steps
1. Write the tests; see them fail.
2. Implement.
3. `npx vitest run src/lib/core/place-search.test.ts`, `npm test`, `npm run check`.

## Tests
`src/lib/core/place-search.test.ts`. Helpers: `place(id, over?)` builds an eligible `RawPlace` inside `B = { south: 18.53, west: 73.88, north: 18.55, east: 73.91 }` with `types: ["restaurant"]`; `C(kinds, query)` / `G(kinds, query)` build `SearchPerson`s.
- **classifyArea**
  - "AT4": best types `["street_address"]`, `["route"]`, `["premise"]`, `["establishment","point_of_interest","restaurant"]`, `["postal_code"]` → `too_precise` each; `["sublocality","political","postal_code"]` → `too_precise` (precise wins).
  - "AT5": `null` → `not_found`; `["country","political"]` → `not_found`; `["locality"]` with `viewport: null` → `not_found`; `["locality"]` with id `"a b"` → `not_found`.
  - "AT3": `{ id: "ChIJx", types: ["sublocality_level_1","sublocality","political"], viewport: B }` → `{ kind: "ok", placeId: "ChIJx", bounds: B }`; `["neighborhood"]` and `["locality","political"]` → ok.
- **canCopyBounds**
  - "AT57: exactly 20 days → copy": `boundsAt = now - 20 days` → true.
  - "AT57: 20 days and 1 minute → no": false.
  - "AT57: null → no"; "a moment ago → yes".
- **planSearches**
  - "AT22: shared first, then both queries": creator kinds = `placeKindsFor(["eat","parks","museums"])`, query `"ramen"`; guest = `placeKindsFor(["eat","drinks","games"])`, `"rooftop bar"` → `{kind restaurant, servedBy [creator, guest]}`, then the two queries in `first`/`second` order. Assert the order matches `seededRandom(sid + ":people")() < 0.5`; over 20 session ids both orders occur.
  - "AT22: no queries, no shared kinds → alternate": creator `["park","museum"]`, guest `["bar","cafe"]` → 3 kind searches alternating first/second/first, each a single role.
  - "AT22: same query twice → one search": `"Ramen "` and `"ramen"` → one query search, `servedBy ["creator","guest"]`.
  - "AT22: only the guest has a query": shared `restaurant` only → `[restaurant (both), guest query, step 4's first kind]`, step 4 starts with `first`'s list.
  - "R44: no queries at all → kinds only": every search is `type: "kind"`.
  - "at most 3, no duplicates": 5 shared kinds and 2 queries → length 3, all distinct.
  - "deterministic": same inputs → deep-equal; 20 session ids give ≥ 2 different shared-kind choices when 3 kinds are shared.
  - "toTextSearch": `escape_room` → `{ textQuery: "escape room", includedType: null, bounds: B }`; `arcade` → `{ textQuery: "arcade", includedType: "video_arcade" }`; `restaurant` → `includedType: "restaurant"`; a query → `{ textQuery: "ramen", includedType: null }`.
- **collectCandidates**
  - "AT23": one search with results:
    - excluded: `CLOSED_PERMANENTLY`, `CLOSED_TEMPORARILY`, `FUTURE_OPENING`, a place at lat 18.60 (outside), `name: "  "`, `types ["climbing_gym"]`, `location: null`, an `id` of 301 `"A"`s, an `id` of `"a b"`;
    - included: a `video_arcade` (in a query search → kind `arcade`), a `city_park` (→ `park`), a place with `businessStatus: null`, one with `"BUSINESS_STATUS_UNSPECIFIED"`;
    - the same eligible place again in a second search.

    → exactly the eligible places once each, refs in order; the duplicate adds its second search's `servedBy` role.
  - "first occurrence fixes kind and search": `["amusement_center"]` in an `escape_room` kind search (index 0) and also in a query search (index 1) → kind `escape_room`, `searchIndex 0`, `servedBy` the union.
  - "query search uses global kinds": `["amusement_center"]` → `arcade`; `["tourist_attraction"]` → excluded.
  - "inBounds": inside, edge, outside; a wrapped box (`west 170, east -170`) accepts lng 175 and -175, rejects 0.
  - "refs follow first appearance": three searches × 2 results → refs 1..6 in (search, rank) order.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/place-search.test.ts` passes, and `npm test` passes
- [ ] One commit on the feature branch: `T04: core: area classification, bounds age, search plan, eligibility`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Ranking validation, fairness, shuffle, pool cards and place views (T05). Calling Google (T07) or wiring (T10, T11).

## Notes / blocked reason

No deviations. `shuffle` added to random.ts (select-deck.ts untouched). Step 4 alternation falls back to the other list when one is empty.
