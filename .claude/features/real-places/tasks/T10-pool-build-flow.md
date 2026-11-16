# T10: Pool build flow and pool data layer

Feature: real-places
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02 (schema, functions, types), T05 (pool rules), T07 (Google client, log events), T09 (ranking client)
Parallel group: E
Covers: AT13, AT14, AT20–AT22, AT24–AT27, AT29 (build timing), AT37, AT41, AT48 (flow parts); R15–R23, R29, R33, R40

## Goal
`buildPool` turns two complete picks into exactly one outcome: 8 stored cards or a fallback. It claims the session first, makes at most 3 searches and 1 ranking call, and sends the stored texts and queries only where the spec allows. The `server-only` data layer for pools and the never-throwing `ensurePool` wrapper come with it.

## Context to read first
- `CLAUDE.md` (flows are DI and free of `server-only`/db; never log errors; `after()` callbacks must never reject)
- `.claude/features/real-places/spec.md`: R15–R24, R29, R33, R40, AT13, AT14, AT20–AT29, AT37, AT41, AT48
- `.claude/features/real-places/plan.md` → *Flows → build-pool.ts*, *Data layer* (`db/pool.ts`, `ensure-pool.ts`), *Decisions* P4–P9
- `src/lib/flows/build-participant-deck.ts` (+ test: DI and fakes style), `src/lib/ensure-participant-deck.ts` (wrapper style), `src/lib/db/picks.ts`, `src/lib/db/llm-calls.ts` (fixed-error style)
- `src/lib/core/place-search.ts` (T04), `src/lib/core/pool.ts` + `src/lib/core/place-card.ts` (T05), `src/lib/core/places.ts` (T03), `src/lib/places/google.ts` + `server.ts` (T07), `src/lib/llm/rank.ts` + `server.ts` (T09), `src/lib/database.types.ts` (T02)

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
  saveBuilt(sessionId: string, cards: PoolCardSnapshot[]): Promise<boolean>;
  saveFallback(sessionId: string): Promise<boolean>;
  log(event: LogEvent): void;
};
export type BuildPoolResult = "not_ready" | "already_claimed" | "built" | "fallback" | "lost_race";
export async function buildPool(deps: BuildPoolDeps, sessionId: string): Promise<BuildPoolResult>;
```
Steps (pinned):
1. `inputs = await loadInputs(sessionId)`; null → `"not_ready"` (nothing claimed, no outbound call).
2. `await claim(sessionId)` false → `"already_claimed"`.
3. Helper `fallback(reason)`: `if (await saveFallback(sessionId)) log(\`places_fallback:${reason}\`)`; return `"fallback"`.
4. `!hasKey` → `fallback("no_key")`.
5. `planned = planSearches({ role: "creator", kinds: placeKindsFor(creator.chips), query: creator.query }, { role: "guest", kinds: placeKindsFor(guest.chips), query: guest.query }, sessionId)`; empty → `fallback("too_few")`.
6. `results = await Promise.all(planned.map((s) => search(toTextSearch(s, bounds)).catch(() => ({ ok: false, reason: "network" }))))`. The searches run in parallel, each with the client's own 3 s timeout. If any failed, `fallback(reason of the first failed one in plan order)`.
7. `candidates = collectCandidates(planned, results.map((r) => r.value), bounds)`; `candidates.length < 8` → `fallback("too_few")`.
8. `[first, second] = labelPeople(sessionId)` maps roles to person 1/2. `people = [{ label: "person 1", chips: first.chips.map(chipLabel), text: first.freeText }, { label: "person 2", … }]`. `rankCandidates = candidates.map((c) => ({ ref: c.ref, name: c.place.name, kind: c.kind, rating: c.place.rating, ratingCount: c.place.ratingCount, priceLevel: c.place.priceLevel }))`.
9. `refs = await rank(rankCandidates, people).catch(() => null)`; `valid = validRankRefs(refs ?? [], candidates)`; if `valid.length < 8` → `log("places_rank_fallback")`.
10. `cards = toSnapshot(selectPool(candidates, valid, sessionId))`; `(await saveBuilt(sessionId, cards)) ? "built" : "lost_race"`.
11. Exceptions from `loadInputs`, `claim`, `saveBuilt`, `saveFallback` or `toSnapshot` propagate to the caller (`ensurePool` logs `places_build_failed`; the session stays pending and the stuck rule falls back later).

The free text appears only in step 8 and the queries only in step 5. Nothing is logged except the fixed names above.

**`src/lib/db/pool.ts`** (`server-only`). Every function catches the Supabase error and throws only `new Error("<function name> failed")`, never the PostgrestError (rows hold free text and snapshot content):
- `getPoolBuildInputs(sessionId): Promise<PoolBuildInputs | null>`:
  - read `sessions` (`pool_status, area_south, area_west, area_north, area_east`), the session's `participants` (`id, role`) and their `picks` (`participant_id, categories, free_text, place_query, matched_ids`);
  - return null unless `pool_status === "pending"`, the four bounds are non-null, both roles exist and both picks exist with `matched_ids !== null`;
  - map to `{ bounds: { south, west, north, east }, creator: { role, chips: categories, freeText: free_text, query: place_query }, guest: … }`.
- `claimPoolBuild(sessionId): Promise<boolean>`: `update sessions set pool_claimed_at = now() where id = $1 and pool_status = 'pending' and pool_claimed_at is null`, `.select("id")`; true iff one row.
- `savePoolBuilt(sessionId, cards): Promise<boolean>`: `db().rpc("decide_pool_built", { p_session_id, p_cards })`, where `p_cards` maps each snapshot to snake_case keys `position, place_id, kind, name, short_area, rating, rating_count, price_level, price_currency, photo_name, photo_author_name, photo_author_uri`. Returns the boolean.
- `savePoolFallback(sessionId): Promise<boolean>`: `rpc("decide_pool_fallback", { p_session_id })`.
- `getPoolCardIds(sessionId): Promise<string[]>`: ids ordered by `position`.
- `getPoolDeckCards(sessionId: string, ids: readonly string[], code: string): Promise<DeckCard[]>`:
  - selects `id, place_id, kind, name, short_area, rating, rating_count, price_level, price_currency, photo_name, photo_author_name, photo_author_uri` for the session;
  - builds `PoolCardRow`s with `hasPhoto: photo_name !== null` (the photo name itself is dropped right there, never returned);
  - maps them with `poolRowToDeckCard(row, code)` (T05, `src/lib/core/place-card.ts`) and returns them in `ids` order (ids not found are skipped).

  `DeckCard` is a superset of `DeckActivity`, so the existing `ActivityCard` renders it until T17.

**`src/lib/ensure-pool.ts`** (`server-only`):
```ts
/** Build the session's pool if both picks are ready. Never throws or rejects (it runs inside after()). */
export async function ensurePool(sessionId: string): Promise<void>;
```
It wires `buildPool` with `loadInputs: getPoolBuildInputs`, `claim: claimPoolBuild`, `hasKey: hasPlacesKey()`, `search: searchTextWithEnv`, `rank: rankPlacesWithEnv`, `saveBuilt: savePoolBuilt`, `saveFallback: savePoolFallback`, `log: logEvent`. It wraps everything in `try { … } catch { logEvent("places_build_failed") }` and never reads the error.

## Files
- Create: `src/lib/flows/build-pool.ts`, `src/lib/flows/build-pool.test.ts`
- Create: `src/lib/db/pool.ts`, `src/lib/ensure-pool.ts`

## Steps
1. Write `build-pool.test.ts`; see it fail.
2. Implement the flow, then the data layer and the wrapper.
3. Manual DB check (local Supabase, after `npx supabase migration up`): in a `node --env-file=.env.local` REPL is not possible with `server-only`. Instead, verify `savePoolBuilt`'s snake_case mapping against the pgTAP `cards8` shape by reading T02's test, and keep the mapping in one small function covered by a unit test (export `toPoolCardRows(cards)` from `src/lib/flows/build-pool.ts` and test it there; `db/pool.ts` calls it).
4. `npx vitest run src/lib/flows/build-pool.test.ts`, `npm test`, `npm run check`.

## Tests
`src/lib/flows/build-pool.test.ts`. Fake deps record every call, with console spies as in `submit-picks.test.ts`.
- `B` = bounds. `inputs()` = creator chips `["eat","parks","museums"]` with freeText `"ramen please, near my office"` and query `"ramen"`, guest chips `["eat","drinks","games"]` with freeText `"rooftop bar with Sam"` and query `"rooftop bar"`.
- `places(n, prefix)` builds n eligible `RawPlace`s inside `B`.
- The search stub returns 20 places per search by default; the rank stub returns refs 1–8.
- "happy path → built": result `built`; `saveBuilt` called once with 8 snapshot cards (positions 1–8); `saveFallback` never; no log line.
- "AT13: texts never outlive the pool": the only write is `saveBuilt` (the DB function erases texts in the same transaction, proven by T02's pgTAP). The flow makes no separate erase call, and `saveBuilt` is the last dep called.
- "AT20: concurrent builds":
  - two `buildPool` calls on the same deps run in parallel, with a `claim` fake that returns true once and false afterwards;
  - one returns `built` and the other `already_claimed`;
  - `search` is called ≤ 3 times in total and `rank` exactly once.
- "not_ready": `loadInputs` → null → zero `claim`/`search`/`rank`/`save*` calls.
- "AT21: what reaches Google":
  - every `search` argument is `{ textQuery, includedType, bounds: B }` and nothing else;
  - each `textQuery` is a kind term from `KIND_INFO` or exactly `"ramen"` or `"rooftop bar"`;
  - no request contains `"near my office"`, `"Sam"`, both queries, the chip names, `"Koregaon"` or a session/participant id (stringify each argument and search it).
- "AT22: plan through the flow": the three `search` calls are restaurant, then the two queries (in `planSearches`' order).
- "AT22/R44: no queries → kinds only": both `query: null` → every `textQuery` is a kind term.
- "AT24: what reaches the ranking call":
  - `rank`'s people are labelled `"person 1"`/`"person 2"` in `labelPeople(sessionId)` order;
  - chips are labels (`"Eat"`, …); the texts are the stored free texts;
  - candidates have only `ref, name, kind, rating, ratingCount, priceLevel`;
  - the stringified arguments contain neither `"ramen"` as a query field nor `"rooftop bar"` as a query field (only inside the guest's text if it's there), and no bounds numbers or place ids.
- "AT25: partial ranking": rank returns `[2, 99, 2, 5]` → 8 cards, includes refs 2 and 5, and `places_rank_fallback` is logged once.
- "AT26: ranking fails": rank rejects, or returns null → `built` with 8 cards from the rotation; the only console line is `[preferences] places_rank_fallback`; no fallback.
- "AT27: fallback reasons":
  - for each search failure reason `timeout`, `network`, `quota`, `rate_limit`, `auth`, `server_error`, `invalid_response` (stub one search failing) → `fallback`, `saveFallback` called once, the log is exactly `[preferences] places_fallback:<reason>`, and `rank` is never called;
  - `hasKey: false` → `places_fallback:no_key` with zero searches;
  - 7 eligible places in total → `places_fallback:too_few`.
- "AT14: fallback write is the only write": in every AT27 case, `saveBuilt` is never called and `saveFallback` is the last dep called.
- "fallback lost the race": `saveFallback` → false → result `fallback`, **no** log line.
- "lost_race": `saveBuilt` → false → `lost_race`.
- "a throwing search counts as network": the `search` fake throws → `places_fallback:network`.
- "AT29: timing": fake timers; each search resolves after 2.9 s and rank after 2.9 s → the build resolves within 10 s of fake time (searches run in parallel: total ≈ 5.8 s).
- "AT37: snapshot only": every saved card's keys are exactly `PoolCardSnapshot`'s, and no search was a details lookup (`search` is the only Google dep).
- "AT41: no data in logs":
  - deps whose `saveBuilt` throws `new Error("Japanese near my office Koregaon")` → `buildPool` rejects (the wrapper handles it). Across every test in this file, no console call contains the area, texts, queries, place names, `places/` photo names or an `Error`;
  - every logged string matches `/^\[preferences\] (places_fallback:[a-z_]+|places_rank_fallback)$/`.
- "AT48: call counts": one run → `search` ≤ 3 calls, `rank` 1 call.
- "toPoolCardRows": maps a snapshot to the 12 snake_case keys, with values unchanged.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/build-pool.test.ts` passes, and `npm test` passes
- [ ] `grep -n "console\." src/lib/db/pool.ts src/lib/ensure-pool.ts src/lib/flows/build-pool.ts` → nothing
- [ ] One commit on the feature branch: `T10: pool build flow and pool data layer`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Scheduling the build from the picks submit (T13) and the stuck fallback (T12).
- Rendering pool cards (T12 interim page, T17).

## Notes / blocked reason
