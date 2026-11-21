# T06: Core: places view rule and pool state

Feature: real-places
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01b (must be `done`)
Parallel group: B (with T02, T03, T16b; disjoint files)
Covers: AT8 (view part), AT17 (view part), AT18 (state part), AT19, AT29 (stuck rule), AT31, AT38 (no round 2), AT44 (expired), AT45 (state part); R6 (`visibleArea`), R13, R14, R22, R24, R30, R38

## Goal
`resolveView` knows about a pending pool: a participant who has submitted picks sees the new `waiting_pool` view, nobody gets `swipe` until the pool is decided, and a built pool behaves like the legacy shared deck. A small pure module holds the stuck rule and the area-visibility rule. The page renders the new view with an interim screen.

## Context to read first
- `CLAUDE.md` (resolveView is the security boundary; `needsLikes`)
- `.claude/features/real-places/spec.md`: R6, R13, R14, R22–R24, R30, R38, AT17–AT19, AT29, AT31, AT38
- `.claude/features/real-places/plan.md` → *Server logic → Pure core* (`view.ts` / `session-state.ts` / `pool-state.ts`), *Decisions* P2, P3, P5
- `src/lib/core/view.ts` (+ `view.test.ts`), `src/lib/core/session-state.ts` (+ `session-state.test.ts`), `src/lib/flows/record-swipe.ts` (+ test)
- `src/app/s/[code]/page.tsx`, `src/app/s/[code]/views/waiting-picks.tsx`

## Design (copied from plan.md)
- `View` gains `| "waiting_pool" // submitted picks; the session's pool isn't decided yet (real-places R13)`.
- `ViewInput` gains `/** The session has an area and its pool isn't decided (real-places). */ poolPending?: boolean` (absent = false).
- New rule in `resolveView`, placed **right after** `if (!caller) return guest ? "full" : "join";` and **before** the `callerDeckBuilt` rule:
  ```
  // real-places R13, R14: until the pool is decided nobody swipes, whatever decks exist.
  if (input.poolPending) {
    if (input.callerSubmittedPicks) return "waiting_pool";
    if (caller.role === "creator" && !guest && !skipShare) return "share";
    return "picks";
  }
  ```
  Expired, not_found, join and full keep winning (the new rule comes after them).
- `SessionStateInput.session` becomes `{ expiresAt: Date; sharedDeck: readonly string[] | null; poolPending?: boolean } | null`; `deriveSessionState` passes `poolPending: session?.poolPending ?? false` to `resolveView`. Nothing else changes. A built pool arrives as `sharedDeck` (the 8 pool card ids in position order), so round 2 is empty and results are over the pool in its order (`unionDecks(pool, pool)` = pool).
- `needsLikes` is unchanged (it never fires while pending: nobody can have finished).
- **`src/lib/core/pool-state.ts`** (new):
  ```ts
  export const POOL_STUCK_MS = 20_000;
  export type PoolStatus = "pending" | "built" | "fallback";
  /** R24: both picks are in and the later one is at least 20 s old. */
  export function isPoolStuck(submittedAt: readonly Date[], now: Date): boolean; // submittedAt.length >= 2 && now - max >= POOL_STUCK_MS
  /** R6, R23: the area is shown only while pending or built; never after a fallback or without an area. */
  export function visibleArea(areaText: string | null, poolStatus: PoolStatus | null): string | null;
  ```
- **Interim page** (`src/app/s/[code]/page.tsx`): add `case "waiting_pool": return <WaitingPicksView />;` (T16 replaces it with the real screen).

## Files
- Modify: `src/lib/core/view.ts`, `src/lib/core/view.test.ts`
- Modify: `src/lib/core/session-state.ts`, `src/lib/core/session-state.test.ts`
- Create: `src/lib/core/pool-state.ts`, `src/lib/core/pool-state.test.ts`
- Modify: `src/app/s/[code]/page.tsx` (one `case`), `src/lib/flows/record-swipe.test.ts` (one test)

## Steps
1. Write the tests; see them fail.
2. Implement; keep every existing test green unchanged.
3. `npx vitest run src/lib/core src/lib/flows/record-swipe.test.ts`, `npm test`, `npm run check`.

## Tests
`src/lib/core/view.test.ts`. Base: a session not expired, `poolPending: true`, `sharedDeck: false`.
- "AT17: creator submitted, no guest → waiting_pool": `callerSubmittedPicks: true`, `callerDeckBuilt: true` (a curated deck already built) → `waiting_pool`.
- "AT17: guest joined, creator submitted → waiting_pool", and the guest (`callerSubmittedPicks: false`) → `picks`.
- "pending, creator not submitted, no guest → share"; with `skipShare: true` → `picks`.
- "AT19: never swipe while pending": every combination of `callerDeckBuilt`, `callerSubmittedPicks` and `finishedAt` with `poolPending: true` → never `swipe`, `waiting` or `results`.
- "AT8/AT44: expired, full and join win over pending": expired → `expired`; visitor with a guest → `full`; visitor without → `join`.
- "no area (poolPending absent) → today's rules": the existing behaviour is unchanged (existing tests cover it; add one with `poolPending: false` explicitly).

`src/lib/core/session-state.test.ts`:
- "AT18: a built pool is a shared deck": `sharedDeck = P` (8 ids), `poolPending: false`, both participants, caller not finished → `swipe`, `cards = P`, round 1; the guest sees the same `cards`.
- "AT38: zero matches → results, no round 2": both finished, likes with no overlap → `results`, `results.matches = []`, `nearMisses` in pool order.
- "AT38: matches in pool order": both liked `P[5]` and `P[2]` → `results.matches = [P[2], P[5]]`.
- "AT31: fallback → per-person decks and round 2": `sharedDeck: null`, `poolPending: false`, `pickDecks` with two different 5-card decks, both finished with zero matches → `swipe` round 2 for the caller.
- "AT45: pre-deploy shared-deck session unchanged": `sharedDeck` = 25 ids, no `poolPending` → today's result (`share` for a creator with no guest and no swipes).
- "pending hides decks": `poolPending: true`, both `pickDecks` built, caller submitted → `waiting_pool`, `cards = []`.

`src/lib/core/pool-state.test.ts`:
- "AT29: 21 s after the second submission → stuck"; "19 s → not stuck"; "exactly 20 s → stuck"; "one submission only → never stuck" (even 1 hour later); uses `max` (the second date is the later one in one case and the earlier one in another).
- "visibleArea": `("Pune","pending")` and `("Pune","built")` → `"Pune"`; `("Pune","fallback")` → null; `(null, null)` → null.

`src/lib/flows/record-swipe.test.ts`:
- "AT19 waiting_pool": `loadView` returns `view: "waiting_pool"` with a caller → `{ ok: false, reason: "not_allowed" }`, and `insertSwipe` is never called.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core src/lib/flows/record-swipe.test.ts` passes, and `npm test` passes
- [ ] One commit on the feature branch: `T06: core: places view rule and pool state`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Loading `pool_status` or deciding the stuck fallback (T12).
- The real waiting screen (T16).

## Notes / blocked reason

No deviations. Files outside the list: none. Unrelated lint warnings exist in design-system reference bundle.js. The `waiting_pool` page case renders `WaitingPicksView` until T16.
