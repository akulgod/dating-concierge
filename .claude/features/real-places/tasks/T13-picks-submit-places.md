# T13: Picks submit for places sessions

Feature: real-places
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T03 (`chipsMatchSet`, `keepableFreeText`, `toCatalogueCategories`), T08 (`matchPlacesInterestsWithEnv`), T12 (`SessionView.chipSet`, `session.poolStatus`; `db/picks.ts` edited after T12)
Parallel group: G (with T14b; disjoint files)
Covers: AT6 (submit part), AT9, AT10 (variant choice), AT11, AT12, AT16, AT27 (fallback decks), AT41, AT45, AT48, AT53 (flow parts); R8–R12, R15 (trigger), R33, R38, R44

## Goal
Submitting picks accepts only the session's own chip set, uses the places variant of the per-person call while the pool is pending, stores the keepable raw text and the accepted query through `fill_pick`, builds the curated deck from mapped chips as before, and schedules the pool build with `after()`.

## Context to read first
- `CLAUDE.md` (Server Actions; `after()` from `next/server`; never log text; "use server" exports)
- `.claude/features/real-places/spec.md`: R8–R12, R15, R43, R44, AT9–AT12, AT53
- `.claude/features/real-places/plan.md` → *Flows → handlePicksSubmission*, *Data layer* (`db/picks.ts` T13 part), *Actions and routes → submitPicks*, *Decisions* P3, P4
- `src/lib/flows/submit-picks.ts` (+ test), `src/lib/flows/build-participant-deck.ts` (+ test), `src/lib/db/picks.ts`, `src/app/s/[code]/actions.ts`
- `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md`
- `src/lib/core/places.ts`, `src/lib/core/text-checks.ts`, `src/lib/core/picks-input.ts` (T03), `src/lib/llm/server.ts` (T08), `src/lib/ensure-pool.ts` (T10), `src/lib/session-view.ts` (T12)

## Design (copied from plan.md)
**`src/lib/flows/submit-picks.ts`**: `SubmitPicksDeps` becomes
```ts
export type SubmitPicksDeps = {
  loadView(code: string): Promise<{ view: View; sessionId: string | null; participantId: string | null; chipSet: ChipSet; poolPending: boolean }>;
  claim(participantId: string, categories: string[], pending: boolean): Promise<"claimed" | "exists">;
  matchInterests(text: string, sessionId: string, places: boolean): Promise<{ ids: string[]; query: string | null }>;
  fill(participantId: string, f: { matchedIds: string[]; freeText: string | null; query: string | null }): Promise<void>;
  ensureDeck(participantId: string): Promise<void>;
  schedulePoolBuild(sessionId: string): void;
  log(event: LogEvent): void;
};
```
Logic (only these changes from today):
1. Parse with `PicksInputSchema` (accepts either set) → `invalid` on failure, as today.
2. `loadView` (try/catch → `picks_failed`, as today); not `picks` or no ids → `done`.
3. **New:** `!chipsMatchSet(categories, v.chipSet)` → `invalid` (nothing claimed).
4. Claim as today.
5. If `text !== null`:
   - `{ ids, query } = await deps.matchInterests(text, sessionId, v.poolPending)` (throw → `picks_match_failed`, `{ ids: [], query: null }`);
   - `deps.fill(participantId, { matchedIds: ids, freeText: v.poolPending ? keepableFreeText(text) : null, query: v.poolPending ? query : null })` (throw → `picks_fill_failed`).
6. `ensureDeck` as today.
7. **New:** if `v.poolPending`: `try { deps.schedulePoolBuild(sessionId) } catch { deps.log("places_build_failed") }`. It runs with or without text.

The raw text goes only to `matchInterests` and (when keepable) `fill`. It never reaches a log, a return value or an error.

**`src/lib/flows/build-participant-deck.ts`**: pass `toCatalogueCategories(pick.categories)` as `categories` to `selectDeck` (R12). Classic ids pass through unchanged, so old sessions behave as before.

**`src/lib/db/picks.ts`**:
- Add `fillPick(participantId, { matchedIds, freeText, query }): Promise<void>` → `db().rpc("fill_pick", { p_participant_id, p_matched_ids, p_free_text, p_place_query })`. On error, `throw new Error("fillPick failed")` (never the PostgrestError: the call carries free text).
- Remove `fillMatchedIds`.
- `claimPicks` accepts `categories: string[]`, and its thrown error becomes a fixed `new Error("claimPicks failed")`.

**`src/app/s/[code]/actions.ts`** (`picksDeps`):
- `loadView`: `const s = await loadSessionView(c, { skipShare: true }); return { view: s.view, sessionId: s.session?.id ?? null, participantId: s.caller?.id ?? null, chipSet: s.view === "not_found" ? "classic" : s.chipSet, poolPending: s.view !== "not_found" && s.session.poolStatus === "pending" };`
- `matchInterests: async (text, sessionId, places) => { const catalogue = await listActiveCatalogue(); return places ? matchPlacesInterestsWithEnv(text, catalogue, sessionId) : { ids: await matchInterestsWithEnv(text, catalogue, sessionId), query: null }; }`
- `fill: fillPick`
- `schedulePoolBuild: (id) => after(() => ensurePool(id))` (`import { after } from "next/server"`; `ensurePool` never rejects).

## Files
- Modify: `src/lib/flows/submit-picks.ts`, `src/lib/flows/submit-picks.test.ts`
- Modify: `src/lib/flows/build-participant-deck.ts`, `src/lib/flows/build-participant-deck.test.ts`
- Modify: `src/lib/db/picks.ts`, `src/app/s/[code]/actions.ts`

## Steps
1. Update the fakes in `submit-picks.test.ts` to the new deps type (existing tests keep their assertions; their `loadView` fake returns `chipSet: "classic", poolPending: false`). Write the new tests; see them fail.
2. Implement.
3. `npx vitest run src/lib/flows`, `npm test`, `npm run check`, `npm run build`.

## Tests
`src/lib/flows/submit-picks.test.ts` (add). The places fake returns `chipSet: "places"`, `poolPending: true`, `sessionId: "s1"`, `participantId: "p1"`.
- "AT9: wrong chip set rejected": a places session with `["chill","active","culture"]` → `invalid`, zero `claim` calls; a classic session with `["eat","drinks","coffee"]` → `invalid`.
- "AT9: 2 chips / duplicate rejected" (shape check, before `loadView`).
- "AT45: classic session unchanged": classic chips, `poolPending: false`, text `"pottery"` → `matchInterests` called with `places: false`; `fill` got `freeText: null, query: null`; `schedulePoolBuild` never called.
- "AT6: places chips without an area": `chipSet: "places"`, `poolPending: false`, text → `places: false`, `fill` with `freeText: null, query: null`, no schedule.
- "AT10: pending → places variant": `matchInterests` called once with `(text, "s1", true)`.
- "AT11: text and query stored": text `"Japanese food, somewhere cosy"` and the fake returning `{ ids: [x], query: "japanese restaurant" }` → `fill("p1", { matchedIds: [x], freeText: "Japanese food, somewhere cosy", query: "japanese restaurant" })`; outcome `done`; `schedulePoolBuild("s1")` called once, after `ensureDeck`.
- "AT12: contact-like text not kept":
  - for `"call me 9876543210"`, `"me@x.com"` and `"see www.x.in"`: `matchInterests` is still called, and `fill` gets `freeText: null`;
  - `"call me 9876543210, japanese food"` with query `"japanese restaurant"` → `freeText: null`, `query: "japanese restaurant"`.
- "AT12: blank text": `"   "` → no `matchInterests`, no `fill`, claim with `pending: false`, and `schedulePoolBuild` is still called.
- "AT53: no query": the fake returns `{ ids: [...], query: null }` → `fill` with `query: null` and `freeText` kept; outcome `done`, no error log.
- "matchInterests throws": → log `picks_match_failed`, and `fill` gets `{ matchedIds: [], freeText: <keepable text>, query: null }`.
- "schedule throws": → log `places_build_failed`, outcome `done`.
- "AT41: no text in logs": `fill` throws `new Error("Japanese near my office")` → log `picks_fill_failed` only; across all tests, no console call contains the text, the query or `Error`.
- "AT48: one free-text call per participant": a second submit for the same participant (`claim` → `exists`) → zero `matchInterests` calls.

`src/lib/flows/build-participant-deck.test.ts` (add):
- "AT16/AT27: places chips map to catalogue categories": pick categories `["eat","drinks","coffee"]` with `matchedIds: []` → the deck equals `selectDeck(catalogue, { categories: ["food-drink","chill"], matchedIds: [] }, participantId)`.
- "classic chips unchanged": `["chill","active","culture"]` → equals `selectDeck` with the same categories (in `CATEGORY_IDS` order; same set as before, so the deck is identical to today's for the same seed). Assert this against a deck computed with today's input order too: `selectDeck` sorts candidates by position, so the category order doesn't change the result. If it does, keep the pick's order for classic ids and record that in *Notes*.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows` passes, and `npm test` passes
- [ ] `npm run build` passes
- [ ] `grep -rn "fillMatchedIds" src` → nothing
- [ ] One commit on the feature branch: `T13: picks submit for places sessions`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The picks UI (places chips, area sub-line) and the waiting screen (T16).
- The pool build itself (T10) and the stuck rule (T12).

## Notes / blocked reason
No deviations. `fillPick` casts the null `freeText`/`query` to `string` because the generated rpc types mark them non-null (the SQL function accepts null). Classic chips reach `selectDeck` in `CATEGORY_IDS` order via `toCatalogueCategories`; the test asserts the deck equals today's for the same seed.
