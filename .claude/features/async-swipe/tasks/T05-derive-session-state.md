# T05: deriveSessionState

Feature: async-swipe
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T04
Covers: AT1, AT2, AT4, AT10, AT17, AT21, AT25, AT26, AT27, AT28, AT31, AT36, AT38, AT40, AT41, AT44, AT45 (state parts)

## Goal
A pure `deriveSessionState` turns raw session rows into `{ view, round, cards, remaining, decks, finishedLast }`, and `needsLikes` says when the loader may read both people's likes. Nothing uses it yet (T06, T07 do).

## Context to read first
- `CLAUDE.md`
- `.claude/features/async-swipe/spec.md` (R1, R4, R7–R15, R17, R21, R22)
- `src/lib/core/view.ts` and `src/lib/core/rounds.ts` (from T04)
- `src/lib/session-view.ts` (what the loader does today; T07 moves its logic onto this function)

## Design (copied from plan.md)
**`src/lib/core/session-state.ts`** (new):
```ts
export type StateParticipant = { id: string; role: Role; finishedAt: Date | null; round2FinishedAt: Date | null };
export type SessionStateInput = {
  session: { expiresAt: Date; sharedDeck: readonly string[] | null } | null;
  participants: readonly StateParticipant[];
  callerId: string | null;
  /** participant id → their picks.deck (null = submitted, not built). Absent key = no picks. Ignored when sharedDeck is set. */
  pickDecks: ReadonlyMap<string, readonly string[] | null>;
  /** The caller's own swiped activity ids. */
  callerSwipedIds: readonly string[];
  /** participant id → liked ids. Must be null unless needsLikes(input) is true. */
  likes: ReadonlyMap<string, readonly string[]> | null;
  now: Date;
  skipShare: boolean;
};
export type SessionState = {
  view: View;
  /** 1 while caller.finishedAt is null, else 2. */
  round: 1 | 2;
  /** The caller's whole current-round card list, in order; [] unless view === "swipe". */
  cards: string[];
  /** cards minus callerSwipedIds, in order. */
  remaining: string[];
  /** Server-only. Both decks (the shared deck for both in legacy sessions). */
  decks: { creator: string[] | null; guest: string[] | null };
  /** results only: isLastFinisher for the caller; false on every other view. */
  finishedLast: boolean;
};
/** True only when session exists, not expired, caller and other both exist and both finishedAt are set. */
export function needsLikes(input: Omit<SessionStateInput, "likes">): boolean;
export function deriveSessionState(input: SessionStateInput): SessionState;
```
`deriveSessionState` steps (pinned):
1. `deckOf(p) = session?.sharedDeck ?? pickDecks.get(p.id) ?? null` (legacy: both decks are the shared deck).
2. `caller` = participant with `id === callerId` (else null); `other` = the participant with the other role (null when caller is null).
3. `decks = { creator: deckOf(creator) | null, guest: deckOf(guest) | null }` (copies as `string[]`).
4. `callerDeck`, `otherDeck` from `deckOf`.
5. `round1Match = caller?.finishedAt && other?.finishedAt && callerDeck && otherDeck && likes ? hasRound1Match(decks.creator, decks.guest, likes.get(creator.id) ?? [], likes.get(guest.id) ?? []) : null`.
6. `callerR2 = callerDeck && otherDeck ? round2Cards(callerDeck, otherDeck) : []`; `otherR2 = callerDeck && otherDeck ? round2Cards(otherDeck, callerDeck) : []`.
7. `callerSwipeCount` = number of `callerSwipedIds` in `callerDeck` (0 without a deck).
8. `view = resolveView({ session: session && { expiresAt }, participants, caller, callerSwipeCount, now, skipShare, sharedDeck: session?.sharedDeck != null, callerDeckBuilt: callerDeck !== null, callerSubmittedPicks: caller ? pickDecks.has(caller.id) : false, round1Match, callerRound2Empty: callerR2.length === 0, otherRound2Empty: otherR2.length === 0 })`.
9. `round = caller?.finishedAt == null ? 1 : 2`.
10. `cards = view === "swipe" ? (round === 1 ? callerDeck : callerR2) : []`; `remaining = cards.filter(id => !swiped.has(id))`.
11. `finishedLast = view === "results" && isLastFinisher(caller, other, round1Match === true, callerR2.length === 0, otherR2.length === 0)`.

The output never contains picks categories or matched ids (none are inputs). `decks` is server-only (T07 documents that on `SessionView`).

## Files
- Create: `src/lib/core/session-state.ts`
- Create: `src/lib/core/session-state.test.ts`

## Steps
1. Write the tests below; see them fail.
2. Implement; green.

## Tests
File `src/lib/core/session-state.test.ts`. Helpers: `created = 2026-11-15T10:00:00Z`, `expiresAt = created + 7 days`, `now = created + 1 h`; ids `c` (creator) / `g` (guest); decks `A = [a1,a2,a3,a4,a5]`, `B = [a4,a5,b1,b2,b3]` (2 shared); `state(overrides)` builds a full input with `session: { expiresAt, sharedDeck: null }`, empty maps, `likes: null`, `skipShare: false`; `t(n)` = `created + n min`.
- **"AT1: new session, creator alone, no picks: share; skipShare → picks"**.
- **"AT44: creator not started, guest joined → picks (no share)"**.
- **"AT41: a just-created session (creator only, nothing else) → share"**.
- **"AT2: creator alone with own deck, no swipes → swipe round 1, cards = A, remaining = A"** (`skipShare: false`).
- **"AT21: picks submitted, deck null → waiting_picks, cards [] and remaining []"** (with and without a guest; with the guest's deck present).
- **"AT4: guest's own deck while the creator finished round 1 → guest swipe round 1 with cards = B"**.
- **"AT17: a 4-card deck gives cards of length 4"**.
- **"AT25: creator finished round 1, guest mid round 1 → needsLikes false; view waiting"**; also with `likes` supplied anyway (defensive) → still `waiting`, `cards []`.
- **"needsLikes"**: false for visitor, one finished, expired, no session; true when both `finishedAt` set (either caller).
- **"AT26: the done screen state doesn't depend on the other person"**: caller = creator with `finishedAt t(5)`; for each guest state — joined/no picks; picks with deck null; deck B and `finishedAt` null; (with `likes` and both finished, no match) guest round 2 not finished — plus round-2 cases (no match; creator `round2FinishedAt` set; guest r2 marker null, guest on their first or last round-2 card — the guest's swipes are never an input, so these differ only in the guest's markers) — the creator's state minus `decks` is `{ view: "waiting", round: 2, cards: [], remaining: [], finishedLast: false }` in every case (`toEqual`). `decks` is excluded from the comparison (server-only, never rendered).
- **"AT45: creator never started, guest finished round 1 → guest waiting"**.
- **"AT5: both finished, a shared like → results for both, round-2 cards never computed into cards"**.
- **"AT6/AT7: no match → guest cards [a1,a2,a3], creator cards [b1,b2,b3]"** (likes with no common id in A∩B).
- **"AT10: identical decks, no match → results for both"**.
- **"AT27: visitor → join without guest, full with guest, in every round; cards [] and finishedLast false"**.
- **"AT28: round 2 at 7 days + 1 min → expired for both; at 6 days 23 h → swipe"**.
- **"AT31: finishedLast"**: match in round 1, creator `finishedAt t(1)`, guest `t(2)` → guest `finishedLast` true, creator false. Round 2: creator r2 `t(4)`, guest r2 `t(3)` → creator true, guest false. On any non-results view → false.
- **"AT38: legacy 25-card shared deck"**: creator alone, 0 swipes → `share`; with 10 swiped ids and `skipShare: true` → `swipe`, `cards.length 25`, `remaining[0]` = deck[10]; both finished, no match → `results` (round 2 empty), `cards []`.
- **"legacy ignores pickDecks"**: `sharedDeck` set and `pickDecks` holding other ids → `cards` = shared deck.
- **"AT40: in-flight session (no shared deck, picks, no deck)"**: creator with picks/deck null → `waiting_picks`; guest without picks → `picks`; visitor → `full`/`join`; no case throws.
- **"AT36: output carries no picks data"**: `Object.keys(deriveSessionState(...))` equals exactly `["view","round","cards","remaining","decks","finishedLast"]`.

## Done when
- [ ] `npx vitest run src/lib/core/session-state.test.ts` passes
- [ ] `npm run check` and `npm test` pass
- [ ] One commit on the feature branch: `T05: deriveSessionState`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Calling it from the loader or the swipe flow (T06, T07).
- Changing `resolveView` or `rounds.ts` (T04); if a rule there looks wrong, mark this task blocked.

## Notes / blocked reason
