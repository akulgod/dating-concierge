# T04: Rounds rules and resolveView

Feature: async-swipe
Status: done <!-- todo → in-progress → done | blocked -->
Model: opus <!-- resolveView is the security boundary: the new round rules must fail closed and every existing view test must keep its meaning under the renamed inputs -->
Depends on: T01
Covers: AT31 (rule), AT37 (pure part), plus the view rules behind AT5–AT11, AT25, AT38

## Goal
Pure round helpers exist in `src/lib/core/rounds.ts`, and `resolveView` decides round 1, waiting, round 2 and results from finish markers and a `round1Match` boolean, with legacy shared-deck sessions behaving exactly as before. Callers compile through small interim adapters that T05–T07 replace.

## Context to read first
- `CLAUDE.md` (resolveView is the security boundary; principle 3 and the live-match gotcha)
- `.claude/features/async-swipe/spec.md` (R7–R14, R17, R21, A1)
- `src/lib/core/view.ts`, `src/lib/core/view.test.ts` (every existing case must keep its meaning)
- `src/lib/core/results.ts` (`computeResults`, symmetric)
- `src/lib/session-view.ts` (the only production caller of `resolveView`)
- `src/lib/db/sessions.ts` (`ParticipantRow`, `toParticipant`)
- `src/lib/flows/record-swipe.test.ts` (its `memorySession` fake calls `resolveView`)

## Design (copied from plan.md)
**`src/lib/core/rounds.ts`** (new):
```ts
/** Round-2 cards for the owner of `ownDeck`: otherDeck minus ownDeck, in otherDeck's order (R9). */
export function round2Cards(ownDeck: readonly string[], otherDeck: readonly string[]): string[];
/** True when some id in BOTH decks is in both like lists (R8). Likes outside the intersection are ignored. */
export function hasRound1Match(creatorDeck: readonly string[], guestDeck: readonly string[],
  creatorLiked: Iterable<string>, guestLiked: Iterable<string>): boolean;
/** a, then b's ids not in a. Results pool (R11). */
export function unionDecks(a: readonly string[], b: readonly string[]): string[];
export type FinishTimes = { finishedAt: Date; round2FinishedAt: Date | null };
/**
 * R17: whether `caller` finished last. Only meaningful on results.
 * final(p) = round1Match ? p.finishedAt
 *          : p.round2FinishedAt ?? (pRound2Empty ? max(caller.finishedAt, other.finishedAt) : p.finishedAt)
 * Compare (final, finishedAt) lexicographically; caller is last iff callerKey >= otherKey (a full tie gives both true).
 */
export function isLastFinisher(caller: FinishTimes, other: FinishTimes, round1Match: boolean,
  callerRound2Empty: boolean, otherRound2Empty: boolean): boolean;
```

**`resolveView`** (`src/lib/core/view.ts`), same `View` union:
```ts
export type ViewParticipant = { role: Role; finishedAt: Date | null; round2FinishedAt: Date | null };
export type ViewInput = {
  session: { expiresAt: Date } | null;
  participants: readonly ViewParticipant[];
  caller: ViewParticipant | null;
  /** Swipes on the caller's own deck. Only the legacy share rule uses it. */
  callerSwipeCount: number;
  now: Date;
  skipShare: boolean;
  /** sessions.deck is set: legacy shared-deck session. */
  sharedDeck: boolean;
  /** The caller has a deck: the shared deck, or their own picks.deck. */
  callerDeckBuilt: boolean;
  /** The caller has a picks row. Never the other person's picks. */
  callerSubmittedPicks: boolean;
  /** Only non-null once both participants have finished round 1. */
  round1Match: boolean | null;
  /** Only read when round1Match === false. */
  callerRound2Empty: boolean;
  otherRound2Empty: boolean;
};
```
Rules, in order:
1. `!session` → `not_found`; `now >= expiresAt` → `expired`; no caller → `full` if a guest exists, else `join`.
2. `!callerDeckBuilt`: `callerSubmittedPicks` → `waiting_picks`; creator && no guest && !skipShare → `share`; else `picks`.
3. `caller.finishedAt === null`: `sharedDeck && creator && no guest && callerSwipeCount === 0 && !skipShare` → `share`; else `swipe`. (New sessions never return `share` once the caller's deck is built.)
4. other missing or `other.finishedAt === null` → `waiting`.
5. `round1Match === null` → `waiting` (fail closed).
6. `round1Match === true` → `results`.
7. caller round-2 done = `caller.round2FinishedAt !== null || callerRound2Empty`; not done → `swipe`.
8. other round-2 done = `other.round2FinishedAt !== null || otherRound2Empty`; done → `results`, else `waiting`.

Update the file's header comment to cite async-swipe R7–R13, R21.

**`src/lib/db/sessions.ts`**: `ParticipantRow = { id; role; finishedAt; round2FinishedAt: Date | null }`; `getParticipantsAndCaller` selects `round2_finished_at` too; `toParticipant` maps it.

**Interim adapters** (exact; T07 replaces the first, T06 the second):
- `src/lib/session-view.ts`: replace `deckBuilt: session.deck !== null` with
  ```ts
  // Interim (async-swipe T04): reproduces the shared-deck behaviour until T07 switches to deriveSessionState.
  sharedDeck: session.deck !== null,
  callerDeckBuilt: session.deck !== null,
  round1Match: participants.length === 2 && participants.every((p) => p.finishedAt !== null) ? false : null,
  callerRound2Empty: true,
  otherRound2Empty: true,
  ```
- `src/lib/flows/record-swipe.test.ts` `memorySession.loadView`: same mapping with `deck` in place of `session.deck`, and every fake participant gets `round2FinishedAt: null`. No test assertion in that file changes.

## Files
- Create: `src/lib/core/rounds.ts`, `src/lib/core/rounds.test.ts`
- Modify: `src/lib/core/view.ts`, `src/lib/core/view.test.ts`
- Modify: `src/lib/db/sessions.ts`
- Modify: `src/lib/session-view.ts` (interim mapping only)
- Modify: `src/lib/flows/record-swipe.test.ts` (interim mapping in the fake only)

## Steps
1. Write `rounds.test.ts` and the new `view.test.ts` cases; see them fail.
2. Implement `rounds.ts`; then `resolveView`.
3. Update `view.test.ts`'s helper: `creator()`/`guest()` gain `round2FinishedAt: null`; `view()` defaults add `sharedDeck: true, callerDeckBuilt: true, round1Match: false, callerRound2Empty: true, otherRound2Empty: true` (a legacy session; `round1Match` is ignored by rules 1–4). In the `"resolveView: picks (preferences)"` block, `nodeck` becomes `{ sharedDeck: false, callerDeckBuilt: false }`; the two "deck built" cases there use `sharedDeck: true, callerDeckBuilt: true`; the AT29 typed-input case lists all new fields. Every existing expectation stays as it is.
4. Apply the interim adapters and `db/sessions.ts`; `npm run check`.

## Tests
File `src/lib/core/rounds.test.ts`:
- **"round2Cards: other deck minus own, in other's order"**: own `[a,b,c,d,e]`, other `[d,x,e,y,z]` → `[x,y,z]`. Identical decks → `[]`. Disjoint → whole other deck in order.
- **"hasRound1Match: only cards in both decks count"**: decks `[a,b]`/`[b,c]`; both like `b` → true; both like `a` (only in creator's deck; impossible in practice) → false; only one likes `b` → false; no likes → false.
- **"unionDecks: dedupes, a first"**: `[a,b,c]`,`[c,d]` → `[a,b,c,d]`; `new Set(unionDecks(A,B))` equals `new Set(unionDecks(B,A))`.
- **"AT37: results are symmetric over the union"**: `computeResults(unionDecks(A,B), la, lb)` and `computeResults(unionDecks(B,A), lb, la)` give the same matches set and the same near-misses set.
- **"isLastFinisher"** (t1 < t2 < t3 < t4):
  - round1Match true: caller finishedAt t2, other t1 → caller true, other false.
  - round 2 both non-empty: caller r2 t4, other r2 t3 → caller true; swapped → false.
  - caller round 2 empty, other non-empty (other r2 t4; finishedAt caller t1, other t2) → caller false, other true.
  - both empty: caller finishedAt t2, other t1 → caller true, other false.
  - exact full tie → both true.

File `src/lib/core/view.test.ts`, new describe `"resolveView: rounds (async-swipe)"` (participants built with helpers; `sharedDeck: false, callerDeckBuilt: true` unless stated):
- **"AT2: own deck built, creator alone, 0 swipes, no skipShare → swipe (no share)"**.
- **"legacy shared deck, creator alone, 0 swipes → share; skipShare → swipe"** (`sharedDeck: true`).
- **"deck not built, picks submitted → waiting_picks, with or without a guest"**.
- **"round 1: caller not finished → swipe, whatever the other did"** (other finished or not; `round1Match` any value).
- **"AT25: caller finished, other not → waiting even if round1Match were true"**.
- **"caller finished, no guest → waiting"**.
- **"both finished, round1Match null → waiting (fail closed)"**.
- **"AT5: both finished, round1Match true → results"** for creator and guest.
- **"AT6/AT7: no match, caller has round-2 cards and no marker → swipe"**.
- **"AT8: caller finished round 2, other has cards and no marker → waiting; other marker set → results"**.
- **"AT10: no match, both round 2 empty → results"**.
- **"caller round 2 empty, other has cards → waiting until other's marker"**.
- **"other's round-2 marker alone never gives results while the caller still has round-2 cards"**.
- **"AT28: expired wins in round 2"**: `now = created + 7 days + 1 min` → `expired`; `6 days 23 h` → `swipe`.
- **"visitors see full/join in any round"**: caller null with both finished and markers set → `full`.
- **"legacy: both finished, no match → results"** (`sharedDeck: true`, round-2 empty flags true).

## Done when
- [x] `npx vitest run src/lib/core/rounds.test.ts src/lib/core/view.test.ts src/lib/flows/record-swipe.test.ts` passes
- [x] `npm run check` and `npm test` pass
- [x] One commit on the feature branch: `T04: rounds rules and resolveView`
- [x] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `deriveSessionState` (T05), the loader rewrite (T07), `handleSwipe` changes (T06).
- New `View` names. Any UI.

## Notes / blocked reason
- Done as designed; no files touched outside the list.
- `isLastFinisher` treats an empty round 2 as finished at `max(caller.finishedAt, other.finishedAt)` (the moment round 2 starts), per the formula; an exact full tie gives both `true` (user's answer: both see the nudge).
- `resolveView` reads `callerRound2Empty`/`otherRound2Empty` only after `round1Match === false`; `callerSwipeCount` is only read by the legacy share rule (rule 3 now also requires `sharedDeck`).
- Interim adapters in `src/lib/session-view.ts` and the `memorySession` fake in `src/lib/flows/record-swipe.test.ts` are marked `Interim (async-swipe T04)`; T07 and T06 replace them. No assertion in `record-swipe.test.ts` changed.
- `ParticipantRow` now carries `round2FinishedAt`; `getParticipantsAndCaller` selects `round2_finished_at`.
