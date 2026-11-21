# T12: Core: resolveView, deriveSessionState and progress for N

Feature: plan-setup (PR 2)
Status: done <!-- todo → in-progress → done | blocked -->
Model: opus — this is the security boundary (`resolveView`), and the existing 500-line view and session-state suites must be reshaped to a new input shape without changing a single expected view. Judgment is needed to keep every pair case provably identical and to place the fail-closed rules.
Depends on: T09 (for `SessionRow.groupSize`), T10
Covers: AT14, AT16, AT17, AT21, AT23b, AT24, AT25, AT26, AT27, AT30, AT37, AT38, AT39, AT41, AT45, AT46, AT51, AT52 (core parts)

## Goal
`resolveView` and `deriveSessionState` decide join/full by count against N, wait for everyone, run the N-person rounds and results, and produce the group-only `progress`. Pairs get exactly today's views.

## Context to read first
- `CLAUDE.md` (*Stack & architecture* on `resolveView`, *Next 16 gotchas*: "The other person's likes are read only when both have finished round 1", "Page and actions share one gate")
- `.claude/features/plan-setup/spec.md`: R10, R13–R16, R18, R21, R22, R24–R26, R28, R33, D18, D19
- `src/lib/core/view.ts`, `view.test.ts`, `session-state.ts`, `session-state.test.ts`
- `src/lib/core/group.ts`, `results.ts`, `rounds.ts` (T10)
- `src/lib/session-view.ts` (the only caller of `deriveSessionState` / `needsLikes`; you update its call minimally so it compiles)

## Design (copied from plan.md)
`view.ts`:
```ts
export type ViewParticipant = { id: string; role: Role; finishedAt: Date | null; round2FinishedAt: Date | null; round2Empty: boolean };
export type ViewInput = {
  session: { expiresAt: Date; groupSize: number } | null;
  participants: readonly ViewParticipant[];   // everyone, join order
  callerId: string | null;                     // replaces `caller`
  callerSwipeCount: number; now: Date; skipShare: boolean; sharedDeck: boolean;
  callerDeckBuilt: boolean; callerSubmittedPicks: boolean;
  round1Match: boolean | null;
  poolPending?: boolean;
};   // callerRound2Empty / otherRound2Empty are removed (now per participant)
```
Rules, in order:
1. no session → `not_found`;
2. `now ≥ expiresAt` → `expired`;
3. `caller = participants.find(p => p.id === callerId) ?? null`; `full = participants.length >= groupSize`;
4. no caller → `full ? "full" : "join"`;
5. `poolPending`: `callerSubmittedPicks` → `waiting_pool`; else `role === "creator" && !full && !skipShare` → `share`; else `picks`;
6. `!callerDeckBuilt`: submitted → `waiting_picks`; else creator && !full && !skipShare → `share`; else `picks`;
7. `caller.finishedAt === null`: `sharedDeck && creator && !full && callerSwipeCount === 0 && !skipShare` → `share`; else `swipe`;
8. `!(full && participants.every(p => p.finishedAt !== null))` → `waiting`;
9. `round1Match === null` → `waiting` (fail closed); `true` → `results`;
10. `caller.round2FinishedAt === null && !caller.round2Empty` → `swipe`;
11. `participants.every(p => p.round2FinishedAt !== null || p.round2Empty)` → `results`, else `waiting`.

`session-state.ts`:
- `StateParticipant` is unchanged (`id, role, finishedAt, round2FinishedAt`).
- `SessionStateInput.session` gains `groupSize: number`. `participants` are in join order (documented). `likes` maps **every** participant id → liked ids, and must be null unless `needsLikes`.
- `needsLikes(input)`: session exists and isn't expired, the caller is a participant, `participants.length === groupSize`, and every participant has `finishedAt`.
- `decks[i] = sharedDeck ?? pickDecks.get(p.id) ?? null`. `allDecks = decks.every(d => d !== null)`.
- `round1Match`: `needsLikes && allDecks && likes` → `hasRound1MatchIn(decks, participants.map(p => likes.get(p.id) ?? []), groupSize)`, else `null`.
- `r2[i] = allDecks ? round2CardsFor(i, decks) : []`; `round2Empty[i] = r2[i].length === 0`.
- `view = resolveView({... participants mapped with round2Empty, callerId, session: { expiresAt, groupSize } })`.
- `round`, `cards` and `remaining` work as today, using the caller's `r2` for round 2.
- `finishedLast`: `view === "results" && groupSize >= 2` → `isLastFinisherAmong(callerIndex, …, round1Match === true, round2Empty)`, else `false`. Solo never gets the nudge (R22).
- `results`: `view === "results" && likes` → `computeGroupResults(unionAll(decks), participants.map(p => likes.get(p.id) ?? []), groupSize)`.
- `decks` (state field): `ReadonlyMap<string, readonly string[] | null>` keyed by participant id (server-only).
- New `progress: Progress | null` from `groupProgress`.
```ts
export type Progress = { size: number; here: number; count: number; kind: "finished" | "picked" };
export function groupProgress(i: {
  groupSize: number; view: View;
  participants: readonly { finishedAt: Date | null; round2FinishedAt: Date | null; round2Empty: boolean }[];
  pickedCount: number; round1Match: boolean | null;
}): Progress | null;
//   null unless groupSize >= 3 and view in {"swipe","waiting","waiting_pool"}
//   here = participants.length
//   waiting_pool → { kind: "picked", count: pickedCount }
//   else round2 = here === groupSize && all finishedAt && round1Match === false
//        count = round2 ? #(round2FinishedAt !== null || round2Empty) : #(finishedAt !== null); kind "finished"
```
- `pickedCount` = the number of participants whose id is a key of `pickDecks`.
- `session-view.ts` (minimal, so it compiles; T13 does the rest):
  - pass `groupSize: session.groupSize` in `base.session`;
  - load likes as `needsLikes(base) ? await getLikedIds(participants.map(p => p.id)) : null`;
  - drop `decks` from `SessionView` (it's unused outside);
  - leave `isPoolStuck` and `progress` for T13.

## Files
- Modify: `src/lib/core/view.ts`, `src/lib/core/view.test.ts`
- Modify: `src/lib/core/session-state.ts`, `src/lib/core/session-state.test.ts`
- Modify: `src/lib/session-view.ts` (only the three changes above)

## Steps
1. **Reshape the existing tests mechanically:**
   - in `view.test.ts`, the builders `creator()` / `guest()` gain `id: "c"` / `id: "g"` and `round2Empty` (default `true`);
   - `caller: X` becomes `callerId: X.id`;
   - overrides of `callerRound2Empty` / `otherRound2Empty` move onto the matching participant's `round2Empty`;
   - the `session` default gains `groupSize: 2`.

   No `it` may be removed, and no expected view may change. If a case passed a `caller` object that wasn't in `participants`, add it to `participants`, because that's the only legal state (the caller is always a participant). Note each such edit in the commit message. Do the same for `session-state.test.ts` (add `groupSize: 2` to the session default; the `decks` key assertions follow the new Map type). Run both suites and confirm they're green **before** writing new code paths.
2. Write the new tests below and watch them fail.
3. Implement `view.ts`, `session-state.ts` and the minimal `session-view.ts` change.
4. Run `npx vitest run src/lib/core/view.test.ts src/lib/core/session-state.test.ts`, `npm test` and `npm run check`.

## Tests
`view.test.ts` (add; `g(id, …)` helpers for several guests):
- "AT14: join until N, full at N": `groupSize 4`.
  - Visitors with 1, 2 and 3 participants → `join`.
  - With 4 → `full`.
- "AT17: solo is full at once": `groupSize 1`, creator only → a visitor gets `full`. The creator with no deck and no picks gets `picks`, not `share`, even with `skipShare false`.
- "AT16: a participant never sees join": `groupSize 4`, 3 joined, the caller is guest 2 with no deck → `picks` (never `join`).
- "R16: share while not full": `groupSize 4`, creator with 3 joined and no picks → `share`. With 4 joined → `picks`.
- "AT30: waiting until everyone finishes": `groupSize 4`, all joined, 3 finished round 1 including the caller → `waiting`, whatever `round1Match` is.
- "AT25: waiting while not full": `groupSize 3`, 2 joined, both finished → `waiting`.
- "round 2 for groups": `groupSize 3`, everyone finished round 1, `round1Match false`:
  - the caller has round2Empty false and is unfinished → `swipe`;
  - the caller is finished in round 2 and one other is unfinished and not empty → `waiting`;
  - everyone done or empty → `results`.
- "pool pending for groups": `groupSize 4`, `poolPending`:
  - the caller has submitted → `waiting_pool`;
  - the creator hasn't submitted and the group isn't full → `share`; with `skipShare` → `picks`.

`session-state.test.ts` (add; three- and four-person fixtures with decks from `rounds.test.ts` AT38):
- "AT37: round-1 match for 4": decks where x is in 3 decks and those 3 liked it → every caller gets `results`, `results.matches` contains x, and `round === 2` isn't reached (the view is results directly).
- "AT38: round-2 cards for 3": no round-1 match. Caller A's `cards` are `["6","7","8","9","10","11","12"]` and `view` is `swipe`, `round` 2.
- "AT39: empty round 2 means done": three identical decks, no match → every caller with finished round 1 gets `waiting` until all have `finishedAt`, then `results` (round 2 empty for all).
- "AT51 (curated or pool, N = 5)": a shared deck (`sharedDeck` = 8 ids), x liked by 4 of 5 → `results.matches` contains x.
- "AT26: solo":
  1. a `groupSize 1` creator with no picks → `picks`;
  2. after the deck is built → `swipe`;
  3. after finishing with 2 likes → `results` with those 2 in deck order, `finishedLast === false` and `progress === null`;
  4. after finishing with 0 likes → `results` with empty lists (an empty round 2 counts as done).
- "AT21: progress while not full": `groupSize 4`, 3 joined, the creator finished, the others not → the creator's view is `waiting` with `progress` `{ size: 4, here: 3, count: 1, kind: "finished" }`.
- "AT27: progress when full": 4 joined and the caller finished → `here 4`.
- "AT24: round-2 count restarts": `groupSize 3`, all finished round 1, no match. One has `round2FinishedAt` and two don't (non-empty) → `count 1`. Before any round-2 finish → `count 0`.
- "AT41: no round info": the waiting state in round 2 carries only `progress` (no round field other than `round`, which is the caller's own).
- "AT45/AT52: picked count": places `poolPending`, `groupSize 4`, 3 joined with 3 picks rows → the caller's view is `waiting_pool` with `progress` `{ size: 4, here: 3, count: 3, kind: "picked" }`.
- "AT46: solo pool pending": `groupSize 1` with picks submitted → `waiting_pool`, `progress === null`.
- "AT23b: no progress for pairs or solo": every view of every existing pair fixture has `progress === null`. So does solo.
- "progress only on swipe, waiting and waiting_pool": a group fixture on `picks`, `share` or `results` → `progress === null`.
- "needsLikes for groups": false with 3 of 4 joined (even if all 3 finished), and false with 4 joined and 3 finished. True with 4 joined and 4 finished.
- "AT36 via state": `groupSize 3`, results with known finish times → only the latest finisher has `finishedLast`.

## Done when
- [x] `npm run check` passes
- [x] `npx vitest run src/lib/core/view.test.ts src/lib/core/session-state.test.ts` passes, and the count of pre-existing `it(` cases is unchanged
- [x] `npm test` passes
- [x] One commit on the feature branch: `T12: resolveView and session state for N people`
- [x] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `isPoolStuck`, passing `progress` out of `loadSessionView`, and the swipe reply (T13, T14). No UI.

## Notes / blocked reason
- Pre-existing `it(` counts unchanged: `view.test.ts` 71, `session-state.test.ts` 28 (all expected views unchanged). Reshape edits: `caller: X` → `callerId: X.id`; round-2-empty overrides moved onto the participants (`creator(f, r2, round2Empty)`); `session` gains `groupSize: 2`. One case passed a caller absent from `participants` ("not_found wins even if a caller were somehow passed"): its `participants` is now `[creator()]`. `session-state.test.ts`: the AT26 expected object and the AT36 key list gain `progress` (null / `"progress"`).
- `deriveSessionState` ignores `likes` unless `needsLikes(input)` (defence in depth; tested by "likes passed while not all have finished are ignored"). With that, `round1Match` is `likes && allDecks ? … : null`, which is the design's `needsLikes && allDecks && likes`.
- `groupProgress` is exported from `session-state.ts`; `SessionState.progress` is set but `loadSessionView` doesn't pass it out yet (T13).
- Outside the file list: `src/lib/flows/record-swipe.test.ts` (minimal compile fix: `groupSize: 2` in its session, and `st.decks.get(id)` for the new Map type).
- `session-view.ts`: only the three planned changes (groupSize in `base.session`, likes for all participants behind `needsLikes`, `decks` dropped from `SessionView`) plus its doc comment.
