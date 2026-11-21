# T10: Pool build flow and pool data layer

Feature: real-places
Status: done
Model: sonnet
Depends on: T02 (schema, functions, types), T05 (pool rules, `PoolCardRef`), T07 (Google client, log events), T09 (ranking client)
Parallel group: E (with T14, T15; disjoint files)
Covers: AT13, AT14, AT20–AT22, AT24–AT27, AT29 (build timing), AT37, AT41, AT48 (flow parts); R15–R23, R29, R33, R40

## Goal
`buildPool` turns two complete picks into exactly one outcome: 8 stored **place IDs** (with kind and position) or a fallback. It claims the session first, makes at most 3 searches and 1 ranking call, uses the search results only in memory, and sends the stored texts and queries only where the spec allows. The `server-only` data layer for pools (including `getPoolCards` for the views) and the never-throwing `ensurePool` wrapper come with it.

## Context to read first
- `CLAUDE.md` (flows are DI and free of `server-only`/db; never log errors; `after()` callbacks must never reject)
- `.claude/features/real-places/spec.md`: R15–R24, R29, R33, R40, D24, AT13, AT14, AT20–AT29, AT37, AT41, AT48
- `.claude/features/real-places/plan.md` → *Flows → build-pool.ts*, *Data layer* (`db/pool.ts`, `ensure-pool.ts`), *Decisions* P4–P9
- `src/lib/flows/build-participant-deck.ts` (+ test: DI and fakes style), `src/lib/ensure-participant-deck.ts` (wrapper style), `src/lib/db/picks.ts`, `src/lib/db/llm-calls.ts` (fixed-error style)
- `src/lib/core/place-search.ts` (T04), `src/lib/core/pool.ts` + `src/lib/core/place-view.ts` (T05), `src/lib/core/places.ts` (T03), `src/lib/places/google.ts` + `server.ts` (T07), `src/lib/llm/rank.ts` + `server.ts` (T09), `src/lib/database.types.ts` (T02)

## Design (copied from plan.md)
**`src/lib/flows/build-pool.ts`**
```ts
export type PoolPerson = { role: Role; chips: string[]; freeText: string | null; query: string | null };
export type PoolBuildInputs = { bounds: Bounds; creator: PoolPerson; guest: PoolPerson };
export type BuildPoolDeps = {
  loadInputs(sessionId: string): Promise<PoolBuildInputs | null>;
  claim(sessionId: string): Promise<boolean>;
  hasKey: boolean;
  search(req: TextSearchRequest): Promise<PlacesResult<RawPlace[]>>;
  rank(candidates: RankCandidate[], people: [RankPerson, RankPerson]): Promise<number[] | null>;
  saveBuilt(sessionId: string, cards: PoolCardInsert[]): Promise<boolean>;
  saveFallback(sessionId: string): Promise<boolean>;
  log(event: LogEvent): void;
};
export type BuildPoolResult = "not_ready" | "already_claimed" | "built" | "fallback" | "lost_race";
export async function buildPool(deps: BuildPoolDeps, sessionId: string): Promise<BuildPoolResult>;
export function toPoolCardRows(cards: readonly PoolCardInsert[]): { position: number; place_id: string; kind: string }[];
```
Steps (pinned):
1. `inputs = await loadInputs(sessionId)`; null → `"not_ready"` (nothing claimed, no outbound call).
2. `await claim(sessionId)` false → `"already_claimed"`.
3. Helper `fallback(reason)`: `if (await saveFallback(sessionId)) log(\`places_fallback:${reason}\`)`; return `"fallback"`.
4. `!hasKey` → `fallback("no_key")`.
5. `planned = planSearches({ role: "creator", kinds: placeKindsFor(creator.chips), query: creator.query }, { role: "guest", kinds: placeKindsFor(guest.chips), query: guest.query }, sessionId)`; empty → `fallback("too_few")`.
6. `results = await Promise.all(planned.map((s) => search(toTextSearch(s, bounds)).catch(() => ({ ok: false, reason: "network" }))))`. Parallel, each with the client's own 3 s timeout. Any failed → `fallback(reason of the first failed one in plan order)`.
7. `candidates = collectCandidates(planned, results.map((r) => r.value), bounds)`; fewer than 8 → `fallback("too_few")`.
8. `[first, second] = labelPeople(sessionId)` maps roles to person 1/2. `people = [{ label: "person 1", chips: first.chips.map(chipLabel), text: first.freeText }, { label: "person 2", … }]`. `rankCandidates = candidates.map((c) => ({ ref: c.ref, name: c.place.name, kind: c.kind, rating: c.place.rating, ratingCount: c.place.ratingCount, priceLevel: c.place.priceLevel }))` (from the in-memory search results, R19).
9. `refs = await rank(rankCandidates, people).catch(() => null)`; `valid = validRankRefs(refs ?? [], candidates)`; `valid.length < 8` → `log("places_rank_fallback")`.
10. `cards = toPoolCards(selectPool(candidates, valid, sessionId))`; `(await saveBuilt(sessionId, cards)) ? "built" : "lost_race"`.
11. Exceptions from `loadInputs`, `claim`, `saveBuilt`, `saveFallback` or `toPoolCards` propagate (`ensurePool` logs `places_build_failed`; the session stays pending and the stuck rule falls back later).

The free text appears only in step 8, the queries only in step 5, and Google's result fields only in memory until the function returns (R29). Nothing is logged except the fixed names above.

**`src/lib/db/pool.ts`** (`server-only`). Every function catches the Supabase error and throws only `new Error("<function name> failed")`, never the PostgrestError (rows hold free text):
- `getPoolBuildInputs(sessionId): Promise<PoolBuildInputs | null>`: read `sessions` (`pool_status, area_south, area_west, area_north, area_east`), its `participants` (`id, role`) and their `picks` (`participant_id, categories, free_text, place_query, matched_ids`); null unless `pool_status === "pending"`, the four bounds are non-null, both roles exist and both picks have `matched_ids !== null`; map to `{ bounds, creator: { role, chips: categories, freeText: free_text, query: place_query }, guest: … }`.
- `claimPoolBuild(sessionId): Promise<boolean>`: `update sessions set pool_claimed_at = now() where id = $1 and pool_status = 'pending' and pool_claimed_at is null`, `.select("id")`; true iff one row.
- `savePoolBuilt(sessionId, cards): Promise<boolean>`: `db().rpc("decide_pool_built", { p_session_id: sessionId, p_cards: toPoolCardRows(cards) })`.
- `savePoolFallback(sessionId): Promise<boolean>`: `rpc("decide_pool_fallback", { p_session_id })`.
- `getPoolCardIds(sessionId): Promise<string[]>`: ids ordered by `position`.
- `getPoolCards(sessionId: string, ids: readonly string[]): Promise<PoolCardRef[]>`: `select id, place_id, kind from pool_cards where session_id = $1 and id in (ids)`; returned in `ids` order; unknown ids skipped; `kind` narrowed to `PlaceKind` (an unknown value throws the fixed error). Empty `ids` → `[]` with no query.

**`src/lib/ensure-pool.ts`** (`server-only`):
```ts
/** Build the session's pool if both picks are ready. Never throws or rejects (it runs inside after()). */
export async function ensurePool(sessionId: string): Promise<void>;
```
Wires `buildPool` with `getPoolBuildInputs`, `claimPoolBuild`, `hasPlacesKey()`, `searchTextWithEnv`, `rankPlacesWithEnv`, `savePoolBuilt`, `savePoolFallback`, `logEvent`, inside `try { … } catch { logEvent("places_build_failed") }` (never reads the error).

## Files
- Create: `src/lib/flows/build-pool.ts`, `src/lib/flows/build-pool.test.ts`
- Create: `src/lib/db/pool.ts`, `src/lib/ensure-pool.ts`

## Steps
1. Write `build-pool.test.ts`; see it fail.
2. Implement the flow, then the data layer and the wrapper.
3. Check `toPoolCardRows`' keys against T02's `cards8` jsonb in `supabase/tests/real_places.test.sql` (the RPC's recordset is `position, place_id, kind`).
4. `npx vitest run src/lib/flows/build-pool.test.ts`, `npm test`, `npm run check`.

## Tests
`src/lib/flows/build-pool.test.ts`. Fakes record every call; console spies as in `submit-picks.test.ts`.
- `B` = bounds. `inputs()` = creator chips `["eat","parks","museums"]`, freeText `"ramen please, near my office"`, query `"ramen"`; guest chips `["eat","drinks","games"]`, freeText `"rooftop bar with Sam"`, query `"rooftop bar"`. `places(n, prefix)` builds n eligible `RawPlace`s inside `B` with ids `ChIJ<prefix><i>`. Search stub: 20 places per search; rank stub: refs 1–8.
- "happy path → built": `built`; `saveBuilt` once with 8 cards (positions 1–8); `saveFallback` never; no log line.
- "AT13: texts never outlive the pool": the only write is `saveBuilt` (the DB function erases texts in the same transaction, T02's pgTAP); no separate erase call; `saveBuilt` is the last dep called.
- "AT20: concurrent builds": two parallel `buildPool` calls, `claim` true once then false → one `built`, one `already_claimed`; `search` ≤ 3 calls in total; `rank` exactly once.
- "not_ready": `loadInputs` null → zero `claim`/`search`/`rank`/`save*` calls.
- "AT21: what reaches Google": every `search` argument is `{ textQuery, includedType, bounds: B }` and nothing else; each `textQuery` is a `KIND_INFO` term or exactly `"ramen"` / `"rooftop bar"`; no argument (stringified) contains `"near my office"`, `"Sam"`, both queries, a chip name, `"Koregaon"` or a session/participant id.
- "AT22: plan through the flow": the three `search` calls are restaurant, then the two queries (`planSearches` order).
- "AT22/R44: no queries → kinds only": both `query: null` → every `textQuery` is a kind term.
- "AT24: what reaches the ranking call": people labelled per `labelPeople(sessionId)`; chips are labels (`"Eat"`, …); texts are the stored free texts; candidates have only `ref, name, kind, rating, ratingCount, priceLevel`; the stringified arguments contain no `"query"` key, no bounds numbers and no `ChIJ` place id.
- "AT25: partial ranking": rank `[2, 99, 2, 5]` → 8 cards including refs 2 and 5 (by place id); `places_rank_fallback` logged once.
- "AT26: ranking fails": rank rejects, or returns null → `built` with 8 cards from the rotation; the only console line is `[preferences] places_rank_fallback`.
- "AT27: fallback reasons": for each search failure `timeout`, `network`, `quota`, `rate_limit`, `auth`, `server_error`, `invalid_response` → `fallback`, `saveFallback` once, log exactly `[preferences] places_fallback:<reason>`, `rank` never called; `hasKey: false` → `places_fallback:no_key`, zero searches; 7 eligible places → `places_fallback:too_few`.
- "AT14: fallback write is the only write": in every AT27 case, `saveBuilt` never called and `saveFallback` is the last dep called.
- "fallback lost the race": `saveFallback` false → `fallback`, **no** log line.
- "lost_race": `saveBuilt` false → `lost_race`.
- "a throwing search counts as network" → `places_fallback:network`.
- "AT29: timing": fake timers; each search and the ranking resolve after 2.9 s → done within 10 s of fake time (≈ 5.8 s).
- "AT37: only place ID, kind, position are saved": each saved card's keys are exactly `["kind","placeId","position"]`; place ids are candidates' ids; `search` is the only Google dep (no details lookup at build).
- "AT41: no data in logs": a `saveBuilt` throwing `new Error("Japanese near my office Koregaon")` → `buildPool` rejects; across the file no console call contains the area, texts, queries, place names, `ChIJ` ids or `Error`; every logged string matches `/^\[preferences\] (places_fallback:[a-z_]+|places_rank_fallback)$/`.
- "AT48: call counts": one run → `search` ≤ 3, `rank` 1.
- "toPoolCardRows": `[{ position: 1, placeId: "ChIJa", kind: "bar" }]` → `[{ position: 1, place_id: "ChIJa", kind: "bar" }]` (exact keys).

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/build-pool.test.ts` passes, and `npm test` passes
- [ ] `grep -n "console\." src/lib/db/pool.ts src/lib/ensure-pool.ts src/lib/flows/build-pool.ts` → nothing
- [ ] One commit on the feature branch: `T10: pool build flow and pool data layer`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Scheduling the build (T13), the stuck fallback (T12), fetching details (T14b), rendering pool cards (T12 interim, T17, T18).

## Notes / blocked reason
Implemented as designed. `PlacesSearchResult` is a local alias of the T07 `PlacesResult<RawPlace[]>` shape (the flow can't import `places/google`, which is fine to import types from but kept DI-local). Chip ids unknown to `PLACES_CHIPS` are dropped before labelling for the ranking call. `savePoolBuilt` takes `readonly PoolCardInsert[]`. `ensurePool` wraps the failure log in a nested try so it can never reject. No out-of-list files touched.
