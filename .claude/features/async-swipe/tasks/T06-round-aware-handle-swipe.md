# T06: Round-aware handleSwipe

Feature: async-swipe
Status: done
Model: sonnet
Depends on: T03, T05
Covers: AT3, AT5, AT6, AT7, AT8, AT9, AT10, AT11, AT20, AT24, AT25, AT27, AT28, AT33, AT34, AT38, AT39 (flow level)

## Goal
`handleSwipe` accepts only a card of the caller's **current round** and marks that round finished; live match is unchanged and now works in both rounds. The flow test's in-memory session runs on the real `deriveSessionState`, which proves the whole async walkthrough end to end without a database.

## Context to read first
- `CLAUDE.md` (Live match gotcha: only `handleSwipe` reads one card of the other person, only for a like, only in `swipe`; pass replies identical)
- `.claude/features/async-swipe/spec.md` (R7–R13, R19, AT3–AT11, AT24, AT25, AT33, AT34, AT38, AT39)
- `src/lib/flows/record-swipe.ts`, `src/lib/flows/record-swipe.test.ts` (existing live-match tests must stay green)
- `src/lib/core/session-state.ts` (`deriveSessionState`, `needsLikes`, from T05), `src/lib/core/rounds.ts` (`unionDecks`), `src/lib/core/results.ts`
- `src/lib/core/swipe.ts` (`checkSwipe`, `isComplete`)
- `src/lib/db/swipes.ts` (`markFinished`)
- `src/app/s/[code]/actions.ts` (`swipeDeps`, `finishSwiping`)

## Design (copied from plan.md)
```ts
export type SwipeContext = {
  view: View;
  callerId: string | null;
  otherId: string | null;
  round: 1 | 2;
  /** The caller's cards for the current round, in order; [] unless view is swipe. */
  cards: readonly string[];
  /** finishedAt in round 1, round2FinishedAt in round 2. */
  roundFinishedAt: Date | null;
  /** The caller's own swiped ids (all rounds). */
  swipedIds: readonly string[];
};
export type RecordSwipeDeps = {
  loadView(code: string): Promise<SwipeContext>;
  insertSwipe(participantId: string, activityId: string, liked: boolean): Promise<void>;
  markFinished(participantId: string, round: 1 | 2): Promise<void>;
  getSavedAnswers(activityId: string, participantIds: string[]): Promise<Map<string, SavedAnswer>>;
};
```
`handleSwipe`: parse → `loadView` → `view !== "swipe" || callerId === null` → `{ ok: false, reason: "not_allowed" }`; `checkSwipe({ finishedAt: ctx.roundFinishedAt }, ctx.cards, activityId)` → non-ok reason returned as today; `insertSwipe`; `finished = isComplete(ctx.cards, [...ctx.swipedIds, activityId])`; if finished `markFinished(callerId, ctx.round)`; live-match block **unchanged** (like only; reads only `[callerId, otherId]` for this one card; failure → `match: false`; never logs). `SwipeResult` unchanged.

**`src/lib/db/swipes.ts`** `markFinished(participantId: string, round: 1 | 2)`:
- round 1: `update participants set finished_at = now where id = $1 and finished_at is null` (as today);
- round 2: `update participants set round2_finished_at = now where id = $1 and round2_finished_at is null and finished_at is not null`.

**`src/app/s/[code]/actions.ts`** interim mapping (T07 replaces it once `SessionView` carries rounds):
```ts
// Interim (async-swipe T06): the old loader only knows the shared deck; T07 maps round/cards from SessionView.
round: 1,
cards: s.deck,
roundFinishedAt: caller?.finishedAt ?? null,
```
and `finishSwiping` calls `markFinished(state.caller.id, 1)`.

## Files
- Modify: `src/lib/flows/record-swipe.ts`
- Modify: `src/lib/flows/record-swipe.test.ts`
- Modify: `src/lib/db/swipes.ts`
- Modify: `src/app/s/[code]/actions.ts` (interim mapping + `finishSwiping` round arg)

## Steps
1. Rewrite the test file's `memorySession` (below) and add the new tests; see them fail.
2. Change `SwipeContext`, `RecordSwipeDeps` and `handleSwipe`; green.
3. Update `markFinished` and `actions.ts`; `npm run check`.

## Tests
File `src/lib/flows/record-swipe.test.ts`.

**Fake (replace T04's interim one):** `memorySession({ shared?: string[] | null; decks?: { creator: string[]; guest?: string[] } })`. State: `participants: { id, role, finishedAt, round2FinishedAt }[]`, `swipes: Map<"pid:aid", SavedAnswer>`, `now`, counters `inserts`, `reads` (getSavedAnswers calls), `likesLoads`. `join(role)` adds a participant and, if `decks[role]` is given, a `pickDecks` entry for it (`setDeck(pid, deck)` helper for later). `loadView(callerId)`: build `SessionStateInput` (`session: { expiresAt, sharedDeck: shared ?? null }`, `pickDecks`, `callerSwipedIds` = the caller's keys, `skipShare: true`); `likes = needsLikes(base) ? (likesLoads++, likes map from swipes where liked) : null`; `st = deriveSessionState(...)`; return `{ view: st.view, callerId, otherId, round: st.round, cards: st.cards, roundFinishedAt: st.round === 1 ? caller.finishedAt : caller.round2FinishedAt, swipedIds }` (visitor: `round: 1, cards: [], roundFinishedAt: null`). `markFinished(pid, round)` sets the right marker if null (round 2 only when `finishedAt` is set). Also expose `state(pid)` (the derived state) and `results()` = `computeResults(unionDecks(creatorDeck, guestDeck), likedCreator, likedGuest)`. Existing live-match tests use `pair(deck)` → `memorySession({ shared: deck })` and stay unchanged; the "AT11: deckless preferences session" test uses `memorySession({})`.

Ids: `u(n)` = `` `323e4567-e89b-42d3-a456-4266141740${String(n).padStart(2, "0")}` ``. `A = [u1..u5]`, `B = [u4, u5, u6, u7, u8]` (shares u4, u5), `C = [u1..u5]` (identical to A). `walk(pid, deck, likes: Set)` swipes every card in order (like if in `likes`).

New describe `"handleSwipe: rounds (async-swipe)"`:
- **"AT3: creator alone finishes round 1 → waiting"**: decks `{ creator: A }`, only creator joined; walk A → last reply `{ ok: true, finished: true, match: false }`; `state(c).view === "waiting"`; creator `finishedAt` set, `round2FinishedAt` null.
- **"AT5/AT33: a card in both decks liked by both → results, no round 2"**: creator walks A liking u4 (all replies `match: false`); guest walks B liking u4 → the u4 reply is `match: true`; guest finishes → `state(g).view === "results"`, `state(c).view === "results"`, `results().matches` equals `[u4]`. The creator's state didn't change while the guest swiped (still `waiting` until the guest's last card).
- **"AT6: zero round-1 matches → guest goes into round 2 with A minus B"**: creator walks A liking u1; guest walks B liking u6 → after the guest's last card `state(g)`: `view "swipe"`, `round 2`, `cards [u1,u2,u3]`, `remaining [u1,u2,u3]`.
- **"AT7: creator's round 2 is B minus A"**: same setup → `state(c)`: `swipe`, round 2, `cards [u6,u7,u8]`.
- **"AT8: guest finishes round 2 first → waiting; then creator → results with a cross-deck match"**: from AT6, guest walks `[u1,u2,u3]` (passes) → last reply `finished: true`; `state(g).view "waiting"`; guest `round2FinishedAt` set. Creator walks `[u6,u7,u8]` liking u6 → the u6 reply is `match: true` (AT34); after the last card both views `results`; `results().matches` equals `[u6]`.
- **"AT9: no match after round 2 → near-misses over all cards"**: AT6 setup; round 2 all passes → both `results`; `matches []`; `new Set(nearMisses)` equals `{u1, u6}`.
- **"AT10: identical decks, no match → straight to results"**: decks `{ creator: A, guest: C }`; creator likes u1, guest likes u2 → after the second finisher's last card both `results`; neither ever has `view "swipe"` with `round 2`.
- **"AT11: guest finishes first, creator then goes straight into round 2"**: interleave: creator swipes u1,u2; guest walks B (passes) → guest `waiting`; creator swipes u3–u5 (passes) → creator `state` is `swipe` round 2; guest's state (as the poll would see it) is now `swipe` round 2.
- **"AT24: the server rejects cards outside the current round"**: guest in round 1 sends u1 (only in A) → `{ ok: false, reason: "not_in_deck" }`, `inserts` unchanged, `stored(g, u1)` undefined. In round 2 (AT6 state), guest sends u4 (own deck, already swiped, now with `liked` flipped) → `not_in_deck`, saved answer unchanged; sends `u(9)` (in neither deck) → `not_in_deck`.
- **"AT25: a finished creator can learn nothing while the guest swipes"**: creator walked A liking u4; guest liked u4 on card 1 and is on card 3; the creator's crafted like and pass on u4 and on u6 → each `NOT_ALLOWED` (identical replies); `reads` unchanged by these calls; `likesLoads === 0` so far.
- **"AT34: round 2 live matches both ways; a like on a passed card replies like a pass"**: AT6 setup with creator liking u1 and passing u2 in round 1, guest liking u6 in round 1. Guest round 2: like u1 → `match: true`; like u2 (the creator passed it) → `{ ok: true, finished: false, match: false }`, `toEqual` the reply a **pass** on u2 gets in a second, identically prepared session. Creator round 2: like u6 → `match: true`.
- **"AT20: a retired card in a built deck can still be swiped"**: the flow never consults the catalogue: a deck containing an id not in any catalogue fixture is swiped in round 1 and round 2 with `ok: true`.
- **"AT27: third browser and other session's participant are not allowed in any round"**: `swipe(null, …)` in round 1 and round 2 → `NOT_ALLOWED`; a participant id from another `memorySession` → `NOT_ALLOWED`; both sessions' swipes unchanged.
- **"AT28: expiry in round 2"**: AT6 state; `setNow(created + 7 days + 1 min)` → guest swipe u1 → `NOT_ALLOWED`; at `6 days 23 h` → `ok: true`.
- **"AT38: legacy 25-card session: resume at card 11; zero matches → results, no round 2"**: `memorySession({ shared: legacy25 })`; creator swipes 10 cards → `state(c).remaining[0] === legacy25[10]`, `cards.length 25`; both walk all 25 with no common like → both `results`; neither ever `swipe` in round 2.
- **"AT39: preferences-era shared 5-card deck → results, no round 2"**: `shared: A`, same checks.

## Done when
- [ ] `npx vitest run src/lib/flows/record-swipe.test.ts` passes (old live-match tests included)
- [ ] `npm run check` and `npm test` pass
- [ ] One commit on the feature branch: `T06: round-aware handleSwipe`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `loadSessionView`, the page and the real `SessionView` mapping (T07).
- `isLiveMatch` (unchanged), `SwipeDeck` and the client match queue (unchanged).

## Notes / blocked reason
Done. Test fake `memorySession` also exposes `walk`, `setDeck`, `likesLoads` and a `sawRound2` flag (set if anyone is ever in the swipe view of round 2 after a swipe call). `actions.ts` keeps the interim round-1 mapping until T07. The existing live-match tests now use `memorySession({ shared })`.
