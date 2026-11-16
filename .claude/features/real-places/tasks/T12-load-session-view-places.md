# T12: loadSessionView and page data for places sessions

Feature: real-places
Status: done
Model: sonnet
Depends on: T06 (view rule, `isPoolStuck`, `visibleArea`), T10 (`getPoolCardIds`, `getPoolCards`, `savePoolFallback`; T05's `placeDeckActivity`)
Parallel group: F
Covers: AT7, AT11 (read confinement), AT14 (stuck), AT18, AT29, AT38 (data), AT44 (expired, no writes); R6, R13, R14, R22, R24, R30, R35

## Goal
The shared gate loads each session's chip set, area and pool status, decides the stuck fallback for a participant's load, treats a built pool as the shared deck, and returns `chipSet`, the visible `area` and `pool` to the page. The swipe and results screens render pool cards with an **interim** plain card titled with the kind's label (no Google content) until T17/T18 add fetch on view.

## Context to read first
- `CLAUDE.md` (loadSessionView may write the caller's deck; likes only behind `needsLikes`; views stream in)
- `.claude/features/real-places/spec.md`: R6, R13, R14, R22–R24, R30, AT7, AT18, AT29
- `.claude/features/real-places/plan.md` → *Data layer* (`db/sessions.ts`, `db/picks.ts` T12 part), *`loadSessionView`*
- `src/lib/session-view.ts`, `src/lib/db/sessions.ts`, `src/lib/db/picks.ts`, `src/app/s/[code]/page.tsx`
- `src/app/s/[code]/views/swipe-privacy.test.ts`, `src/app/s/[code]/views/async-swipe-copy.test.ts` (they pin page lines: keep them passing)
- `src/lib/core/pool-state.ts` (T06), `src/lib/db/pool.ts` (T10), `src/lib/core/place-view.ts` (T05), `src/app/places-privacy.test.ts` (T07, for the file-scan helper style)

## Design (copied from plan.md)
**`src/lib/db/sessions.ts`**: `SessionRow` becomes `{ id; code; deck; expiresAt; chipSet: ChipSet; areaText: string | null; poolStatus: PoolStatus | null }`. `getSessionByCode` selects `id, code, deck, expires_at, chip_set, area_text, pool_status` (never `area_place_id`, the bounds or `area_bounds_at`) and narrows `chip_set` / `pool_status` (an unknown value throws a fixed error).

**`src/lib/db/picks.ts`**: add `getPickSubmittedAt(participantIds: string[]): Promise<Date[]>` (`select created_at from picks where participant_id in (...)`).

**`src/lib/session-view.ts`** (`loadSessionView`):
1. Unchanged up to `getParticipantsAndCaller`.
2. `let poolStatus = session.poolStatus; const now = new Date();`
3. **Stuck (R24):** if `poolStatus === "pending" && caller && now < session.expiresAt`: `times = await getPickSubmittedAt(ids)`; if `isPoolStuck(times, now)`: `if (await savePoolFallback(session.id)) logEvent("places_fallback:stuck")`, then `poolStatus = (await getSessionByCode(code))?.poolStatus ?? poolStatus` (re-read: a build may have won). Visitors never trigger it.
4. `const sharedDeck = session.deck ?? (poolStatus === "built" ? await getPoolCardIds(session.id) : null);`
5. `pickDecks` and the caller-deck repair as today, keyed on `sharedDeck === null` (not `session.deck === null`) in both places. Still the single `ensureParticipantDeck(caller.id)` call.
6. `deriveSessionState({ …, session: { expiresAt: session.expiresAt, sharedDeck, poolPending: poolStatus === "pending" } })`.
7. `SessionView` (non-`not_found`) gains `chipSet: ChipSet`, `area: string | null` (= `visibleArea(session.areaText, poolStatus)`) and `pool: boolean` (= `poolStatus === "built"`). Return `session` with the possibly updated `poolStatus`.

**`src/app/s/[code]/page.tsx`** (interim pool rendering; no Google content yet):
- `swipe`: `const cards = state.pool ? (await getPoolCards(state.session.id, state.remaining)).map(placeDeckActivity) : await getDeckActivities(state.remaining);`. **Keep** the line `<SwipeView code={code} cards={cards} total={state.cards.length} startIndex={startIndex} round={state.round} />` unchanged.
- `results`: when `state.pool`, `matchCards`/`nearMissCards` = `(await getPoolCards(state.session.id, matches)).map(placeDeckActivity)` (and `nearMisses`), else `getActivitiesInCatalogueOrder(…)` as today. Pool order comes from `state.results`. Keep `nudge={state.finishedLast}` and `getActivitiesInCatalogueOrder(`.
- No area or chip set is passed to any view yet (T16).

**`src/app/places-view-privacy.test.ts`** (new; this task's scans):
- "AT7: no bounds or area place id leave the server": `src/lib/db/sessions.ts` contains none of `area_place_id`, `area_south`, `area_west`, `area_north`, `area_east`, `area_bounds_at`; under `src/` (non-test) those names appear only in `src/lib/db/pool.ts`, `src/lib/db/create-session.ts` and `src/lib/database.types.ts`.
- "AT11: stored text and query are read only by the build": `free_text` and `place_query` appear (non-test, under `src/`) only in `src/lib/db/pool.ts`, `src/lib/db/picks.ts` and `src/lib/database.types.ts` (allowed, not required: T13 adds the write in `db/picks.ts`).
- "R6: area only via visibleArea": in `src/lib/session-view.ts`, `areaText` appears only inside `visibleArea(`.
- "AT37: pool rows carry no Google content": `src/lib/db/pool.ts` selects from `pool_cards` only the columns `id`, `place_id`, `kind`, `position` (no other `pool_cards` column name exists; assert the strings `name`, `rating`, `photo` don't appear in a `.select(` argument there).

## Files
- Modify: `src/lib/db/sessions.ts`, `src/lib/db/picks.ts`, `src/lib/session-view.ts`, `src/app/s/[code]/page.tsx`
- Create: `src/app/places-view-privacy.test.ts`

## Steps
1. Write the privacy-test cases; see them fail where expected.
2. Implement.
3. **Manual DB check** (local Supabase + `npm run dev`; psql; see CLAUDE.md "Manual testing without the UI"):
   - (a) A places session with an area (`chip_set 'places'`, text, place id, bounds, `area_bounds_at now()`, `pool_status 'pending'`), creator and guest, picks for the creator only (`array['eat','parks','museums']`, `matched_ids '{}'`), creator cookie set → the interim waiting screen ("Getting your cards ready…").
   - (b) Add the guest's picks (`matched_ids '{}'`), set both picks' `created_at = now() - interval '21 seconds'` → a reload shows "1 of 5" (curated fallback); log `[preferences] places_fallback:stuck`; `pool_status` is `fallback`.
   - (c) A second session, `pool_status 'built'`, with 8 `pool_cards` rows inserted by hand (`position`, `place_id 'ChIJtest1'…`, `kind`) → the creator sees "1 of 8" with a card titled with the kind's label (e.g. "Restaurant").
4. `npm test`, `npm run check`, `npm run build`.

## Tests
- `src/app/places-view-privacy.test.ts`: the four cases above.
- The existing `swipe-privacy.test.ts` and `async-swipe-copy.test.ts` pass unchanged (they pin the SwipeView line, `getActivitiesInCatalogueOrder(`, `state.results`, the single `getLikedIds(` behind `needsLikes`, the single `ensureParticipantDeck(caller.id)`).
- The stuck and pool-as-shared-deck rules are unit-tested in T06; this task wires them.
- **Manual** (PR, M9): step 3 (a)–(c).

## Done when
- [x] `npm run check` passes
- [x] `npm test` passes (including the unchanged page-pinning tests)
- [x] `npm run build` passes
- [x] Manual checks 3 (a)–(c) give the stated results (record them in *Notes*)
- [x] One commit on the feature branch: `T12: loadSessionView and page data for places sessions`
- [x] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Picks submit and scheduling the build (T13). Fetching details (T14b, T17, T18). Area lines, chips and the waiting screen (T16).

## Notes / blocked reason
Manual checks 3 (a)-(c) run against local Supabase with curl and cookies:
- (a) pending, creator picks only: "Getting your cards ready…" on repeated loads.
- (b) both picks, created_at 21 s ago: the load swipes with 5 curated cards (total 5), `[preferences] places_fallback:stuck` logged, `pool_status` = `fallback`.
- (c) built pool of 8 rows: swipe with total 8, cards titled "Restaurant" (interim, no Google content).
Notes: the picks check constraint needs 3-6 chips, so the manual guest picks used three. `SessionView.session` is returned with the possibly updated `poolStatus`. The AT37 scan matches `.from("pool_cards").select(...)` calls in `src/lib/db/pool.ts`. No files outside the list were touched. Test data was deleted afterwards.
