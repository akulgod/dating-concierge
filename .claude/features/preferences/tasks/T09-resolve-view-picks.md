# T09: resolveView picks states and session-view inputs

Feature: preferences
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T08
Parallel group: E (may run alongside T07)
Covers: AT1, AT2, AT4, AT25, AT26, AT27, AT28, AT29 (booleans only), AT30, AT33, AT34 (view rules)

## Goal
`resolveView` knows about sessions without a deck. It returns `picks` for a participant who hasn't submitted and `waiting_picks` for one who has, and it never returns `swipe`, `waiting` or `results` without a deck. `loadSessionView` supplies the two new boolean inputs. Behaviour for sessions that have a deck (all existing sessions, and every session until T13) is unchanged.

## Context to read first
- `CLAUDE.md` (*Next 16 gotchas*: "Page and actions share one gate")
- `src/lib/core/view.ts`, `src/lib/core/view.test.ts`
- `src/lib/session-view.ts`
- `src/lib/db/picks.ts` (T08: `getSubmittedParticipantIds`)
- `.claude/features/preferences/spec.md`: R1, R6, R9, R10, R17, R18, R19; *Notes for planning* "resolveView"

## Design (copied from plan.md)
`src/lib/core/view.ts`:
- `View` adds `| "picks"` ("participant, no deck yet, hasn't submitted picks") and `| "waiting_picks"` ("submitted picks; deck not built yet").
- `ViewInput` adds:
  ```ts
  /** sessions.deck is set. False only for sessions created after preferences shipped, until both have submitted picks. */
  deckBuilt: boolean;
  /** The caller has a picks row. Ignored for visitors. Never the other person's picks (R17). */
  callerSubmittedPicks: boolean;
  ```
- Rules, in order:
  1. `not_found`, then `expired`, unchanged. Expired wins over everything, including `waiting_picks`.
  2. No caller → `full` if a guest exists, else `join` (unchanged; `deckBuilt` irrelevant).
  3. `!deckBuilt`:
     - caller has not submitted → `share` if creator, no guest and `!skipShare`; otherwise `picks`;
     - caller has submitted → `waiting_picks`.

     `callerSwipeCount` and `finishedAt` are ignored in this branch: no deck means no `swipe`, `waiting` or `results` (R10).
  4. `deckBuilt` → the existing core-loop rules, **unchanged**. This covers legacy sessions (R19) and new sessions once built.
- Update the header comment to mention the new views and spec `.claude/features/preferences/spec.md` R1, R6, R9, R10.

`src/lib/session-view.ts` (`loadSessionView`):
- After `getParticipantsAndCaller`: `const submitted = await getSubmittedParticipantIds(participants.map((p) => p.id));`.
- Pass `deckBuilt: session.deck !== null` and `callerSubmittedPicks: caller ? submitted.has(caller.id) : false` to `resolveView`.
- (`SessionRow.deck` is still `string[]` because of T03's guard, so `deckBuilt` is `true` for now. T12 makes the deck nullable and adds the repair.)
- Don't add the other person's submission state, or anything else, to `SessionView`.

`page.tsx` gets no new cases in this task. Its `switch` simply doesn't render for `picks`/`waiting_picks`, which is unreachable until T13 creates deck-less sessions. T12 adds both cases.

## Files
- Modify: `src/lib/core/view.ts`, `src/lib/core/view.test.ts`, `src/lib/session-view.ts`

## Steps
1. In `view.test.ts`, add `deckBuilt: true, callerSubmittedPicks: false` to the `view()` helper's defaults, so every existing test keeps its meaning and stays green.
2. Add the new tests (below) and watch them fail.
3. Implement `view.ts`, then wire `session-view.ts`.
4. `npx vitest run src/lib/core/view.test.ts`, `npm test`, `npm run check`.

## Tests
`src/lib/core/view.test.ts`, a new `describe("resolveView: picks (preferences)")`. Use `nodeck = { deckBuilt: false }`.
- "AT1: creator on share, no guest, taps 'Pick what you're into' (skipShare) → picks": `{ ...nodeck, participants: [creator()], caller: creator(), skipShare: true }` → `picks`.
- "creator, no guest, no skipShare, not submitted → share" → `share`.
- "AT2: guest who just joined → picks, not a card": `{ ...nodeck, participants: [creator(), guest()], caller: guest() }` → `picks`.
- "creator after guest joined, not submitted → picks (no share)" → `picks`.
- "AT4a: creator submitted, no guest → waiting_picks": `{ ...nodeck, participants: [creator()], caller: creator(), callerSubmittedPicks: true }` → `waiting_picks`; the same with `skipShare: true` → `waiting_picks`.
- "AT4b: creator submitted, guest joined but not submitted → waiting_picks".
- "AT30: guest submitted, creator not → waiting_picks".
- "both submitted, deck not built yet → waiting_picks (poll repairs)".
- "AT28: without a deck a caller never gets swipe, whatever their swipe count or finished_at": for `callerSwipeCount` in `[0, 3, 25]` and `finishedAt` in `[null, done]`, the result is `picks` or `waiting_picks`, never `swipe`, `waiting` or `results`.
- "AT25: visitor on a full deck-less session → full"; "visitor, no guest → join" (with `callerSubmittedPicks: true` passed too, to show it's ignored for visitors).
- "AT27: a participant of another session is a visitor here": `caller: null`, so the result is `join` or `full` exactly as above.
- "AT26/AT33: expired wins over picks and waiting_picks": `now = created + 7d + 1min` with a caller who submitted, and with one who didn't → `expired`.
- "AT33: at 6 days 23 hours a submitted creator still waits" → `waiting_picks`.
- "deck built: picks inputs are ignored (core-loop rules)": `{ deckBuilt: true, callerSubmittedPicks: true, participants: [creator(), guest()], caller: guest() }` → `swipe`.
- "AT34: legacy session (deck built, no picks rows): creator on card 11 → swipe; a new guest → swipe": `{ deckBuilt: true, callerSubmittedPicks: false, participants: [creator(), guest()], caller: creator(), callerSwipeCount: 10 }` → `swipe`; `caller: guest(), callerSwipeCount: 0` → `swipe`.
- "AT29: ViewInput carries only booleans about picks": a type-level check. `// @ts-expect-error` on passing `otherPicks: [...]` in an object literal typed `ViewInput` (excess property). It documents that the other person's picks can't be an input.

## Done when
- [ ] `npx vitest run src/lib/core/view.test.ts` passes, with all pre-existing tests unchanged apart from the helper defaults
- [ ] `npm test` and `npm run check` pass
- [ ] One commit on the feature branch: `T09: resolveView picks states and session-view inputs`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Rendering the new views and the deck repair (T12); nullable `SessionRow` (T12).
- `submitPicks` (T10).

## Notes / blocked reason
