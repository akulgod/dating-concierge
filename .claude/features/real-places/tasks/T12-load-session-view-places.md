# T12: loadSessionView and page data for places sessions

Feature: real-places
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T06 (view rule, `isPoolStuck`, `visibleArea`), T10 (`getPoolCardIds`, `getPoolDeckCards`, `savePoolFallback`)
Parallel group: F
Covers: AT7, AT14 (stuck), AT18, AT29, AT38 (data), AT44 (expired, no writes); R6, R13, R14, R22, R24, R30, R35

## Goal
The shared gate loads each session's chip set, area and pool status, decides the stuck fallback for a participant's load, treats a built pool as the shared deck, and returns `chipSet`, the visible `area` and `pool` to the page. The swipe and results screens render pool cards (with the interim plain card until T17).

## Context to read first
- `CLAUDE.md` (loadSessionView may write the caller's deck; likes only behind `needsLikes`; views stream in)
- `.claude/features/real-places/spec.md`: R6, R13, R14, R22–R24, R30, AT7, AT18, AT29
- `.claude/features/real-places/plan.md` → *Data layer* (`db/sessions.ts`, `db/picks.ts` T12 part), *`loadSessionView`*
- `src/lib/session-view.ts`, `src/lib/db/sessions.ts`, `src/lib/db/picks.ts`, `src/app/s/[code]/page.tsx`
- `src/app/s/[code]/views/swipe-privacy.test.ts`, `src/app/s/[code]/views/async-swipe-copy.test.ts` (they pin page lines: keep them passing)
- `src/lib/core/pool-state.ts` (T06), `src/lib/db/pool.ts` (T10), `src/app/places-privacy.test.ts` (T07)

## Design (copied from plan.md)
**`src/lib/db/sessions.ts`**: `SessionRow` becomes `{ id; code; deck; expiresAt; chipSet: ChipSet; areaText: string | null; poolStatus: PoolStatus | null }`. `getSessionByCode` selects `id, code, deck, expires_at, chip_set, area_text, pool_status` (never `area_place_id` or the bounds), and narrows `chip_set` / `pool_status` to the unions (an unknown value throws a fixed error).

**`src/lib/db/picks.ts`**: add `getPickSubmittedAt(participantIds: string[]): Promise<Date[]>` (`select created_at from picks where participant_id in (...)`).

**`src/lib/session-view.ts`** (`loadSessionView`):
1. Unchanged up to `getParticipantsAndCaller`.
2. `let poolStatus = session.poolStatus; const now = new Date();`
3. **Stuck (R24):** if `poolStatus === "pending" && caller && now < session.expiresAt`:
   - `times = await getPickSubmittedAt(ids)`;
   - if `isPoolStuck(times, now)`: `if (await savePoolFallback(session.id)) logEvent("places_fallback:stuck")`, then `poolStatus = (await getSessionByCode(code))?.poolStatus ?? poolStatus` (re-read: a build may have won).

   Visitors never trigger it.
4. `const sharedDeck = session.deck ?? (poolStatus === "built" ? await getPoolCardIds(session.id) : null);`
5. `pickDecks` and the caller-deck repair as today, but keyed on `sharedDeck === null` (not `session.deck === null`) in both places. The repair is still the single `ensureParticipantDeck(caller.id)` call.
6. `deriveSessionState({ …, session: { expiresAt: session.expiresAt, sharedDeck, poolPending: poolStatus === "pending" } })`.
7. `SessionView` (non-`not_found` branch) gains `chipSet: ChipSet`, `area: string | null` (= `visibleArea(session.areaText, poolStatus)`) and `pool: boolean` (= `poolStatus === "built"`). Return `session` with the possibly updated `poolStatus`.

**`src/app/s/[code]/page.tsx`** (interim pool rendering):
- `swipe`: `const cards = state.pool ? await getPoolDeckCards(state.session.id, state.remaining, code) : await getDeckActivities(state.remaining);`. **Keep** the line `<SwipeView code={code} cards={cards} total={state.cards.length} startIndex={startIndex} round={state.round} />` unchanged.
- `results`: `state.pool ? getPoolDeckCards(state.session.id, matches, code)` (and `nearMisses`) `: getActivitiesInCatalogueOrder(…)`. Pool order comes from `state.results` (computed over the pool). Keep `nudge={state.finishedLast}` and `getActivitiesInCatalogueOrder(`.
- No area or chip set is passed to any view yet (T16).

**`src/app/places-privacy.test.ts`** (add):
- "AT7: no bounds or place id leave the server": `src/lib/db/sessions.ts` contains none of `area_place_id`, `area_south`, `area_west`, `area_north`, `area_east`; under `src/`, those column names appear only in `src/lib/db/pool.ts`, `src/lib/db/create-session.ts` and `src/lib/database.types.ts`.
- "AT11: stored text and query are read only by the build": the strings `free_text` and `place_query` appear only in `src/lib/db/pool.ts`, `src/lib/db/picks.ts` (T13 writes through `fill_pick`) and `src/lib/database.types.ts`. Today `db/picks.ts` doesn't contain them yet, so the test allows those files without requiring them.
- "R6: area only via visibleArea": in `src/lib/session-view.ts`, `areaText` is used only as an argument of `visibleArea(`.

## Files
- Modify: `src/lib/db/sessions.ts`, `src/lib/db/picks.ts`, `src/lib/session-view.ts`, `src/app/s/[code]/page.tsx`, `src/app/places-privacy.test.ts`

## Steps
1. Add the privacy-test cases; see them fail where expected.
2. Implement.
3. Manual DB check with local Supabase and `npm run dev` (psql; see CLAUDE.md "Manual testing without the UI"):
   - (a) A places session with an area (`chip_set 'places'`, all six area columns, `pool_status 'pending'`), creator and guest, a picks row for the creator only (`categories array['eat','parks','museums']`, `matched_ids '{}'`), and the creator's cookie set → the page shows the interim waiting screen ("Getting your cards ready…").
   - (b) Add the guest's picks (`matched_ids '{}'`) with `created_at = now() - interval '21 seconds'`, and set the creator's to the same → a reload shows card "1 of 5" (curated fallback); the server log has `[preferences] places_fallback:stuck`; `select pool_status from sessions` → `fallback`.
   - (c) A second session, `pool_status 'built'`, with 8 `pool_cards` rows inserted by hand → the creator sees "1 of 8" with the place name as the card title.
4. `npm test`, `npm run check`, `npm run build`.

## Tests
- `src/app/places-privacy.test.ts`: the three cases above.
- The existing `swipe-privacy.test.ts` and `async-swipe-copy.test.ts` must pass unchanged (they pin the SwipeView line, `getActivitiesInCatalogueOrder(`, `state.results`, the single `getLikedIds(` behind `needsLikes`, and the single `ensureParticipantDeck(caller.id)`).
- The stuck and pool-as-shared-deck rules are unit-tested in T06 (`pool-state.test.ts` "AT29", `session-state.test.ts` "AT18"/"AT38"). This task wires them.
- **Manual** (PR, M9): Step 3 (a)–(c) above, with the expected results stated there.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes (including the unchanged page-pinning tests)
- [ ] `npm run build` passes
- [ ] Manual checks 3 (a)–(c) give the stated results (record them in *Notes*)
- [ ] One commit on the feature branch: `T12: loadSessionView and page data for places sessions`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Picks submit and scheduling the build (T13).
- The real waiting screen, area lines and chips (T16); place cards (T17); place result rows (T18).

## Notes / blocked reason
