# T14: Swipe and join server for N: pair-only live match, reply counts

Feature: plan-setup (PR 2)
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T13
Covers: AT23 (reply), AT23b (pair reply), AT26 (no live match solo), AT42, AT43, AT44, AT62 (swipe), AT64 (swipe part)

## Goal
In groups and solo sessions, a swipe never reads anyone else's swipe and never reports a match. Group replies carry the current joined and finished counts. Pair replies are byte-identical to today's.

## Context to read first
- `CLAUDE.md` (*Next 16 gotchas*: "Live match reads one card of the other person", live-match R4)
- `.claude/features/plan-setup/spec.md`: R13, R27, D6, D24
- `src/lib/flows/record-swipe.ts`, `src/lib/flows/record-swipe.test.ts` (the harness builds `SwipeContext` from `deriveSessionState`)
- `src/lib/core/swipe-input.ts` (`SwipeResult`), `src/app/s/[code]/actions.ts` (`swipeDeps.loadView`, `joinSession`)
- `src/lib/core/session-state.ts` (`Progress`)

## Design (copied from plan.md)
- `SwipeContext` gains `groupSize: number` and `progress: Progress | null`. `otherId` is the other participant **only when `groupSize === 2`**, else `null`.
- `handleSwipe`:
  - the validation, view check, `checkSwipe`, `insertSwipe` and `markFinished` are unchanged;
  - `match`:
    - `if (liked && ctx.groupSize === 2)` → today's block, verbatim (including its try/catch and the `[callerId]`-only read when the other hasn't joined);
    - otherwise `match = false`, and **`getSavedAnswers` is not called** (R27, AT43);
  - reply:
    - `ctx.progress !== null` → `{ ok: true, finished, match, progress: { ...ctx.progress, count: ctx.progress.count + (finished ? 1 : 0) } }`;
    - else `{ ok: true, finished, match }`, with **no `progress` key** (AT23b).
- `SwipeResult` ok variant: `{ ok: true; finished: boolean; match: boolean; progress?: Progress }`.
- `actions.ts` `swipeDeps.loadView`:
  - `groupSize: s.session.groupSize`, `progress: s.progress`;
  - `otherId: s.session.groupSize === 2 && caller ? (s.participants.find(p => p.id !== caller.id)?.id ?? null) : null`;
  - for `not_found`, `groupSize: 2` and `progress: null`.
- `joinSession` is unchanged. It relies on `insertGuest` (T09) returning `"taken"` on `session_full`; update its comment from "unique(session_id, role) violation" to "the capacity trigger (session full)".
- `finishSwiping` is unchanged. Its reply has no progress; the client refreshes on `finished`.

## Files
- Modify: `src/lib/flows/record-swipe.ts`, `src/lib/flows/record-swipe.test.ts`
- Modify: `src/lib/core/swipe-input.ts`
- Modify: `src/app/s/[code]/actions.ts`

## Steps
1. In the test harness, make `loadView` return `groupSize` (from the fixture) and `progress: st.progress`, and set `otherId` only for `groupSize === 2`. Existing pair tests keep every expectation.
2. Write the tests below and watch them fail. Implement. `npx vitest run src/lib/flows/record-swipe.test.ts`, `npm test`, `npm run check`.

## Tests
`record-swipe.test.ts` (add; the harness gains three- and four-person fixtures with `groupSize`):
- "AT42: no pop-up in a group of 3": A and B liked X earlier, and C likes X → the reply is `{ ok: true, finished: false, match: false, progress: … }`, and `reads` is empty. The same reply comes back (deep-equal) when nobody else liked X: the reply doesn't depend on others' answers.
- "AT43: N = 4 and solo read nothing": for a like and a pass, in a `groupSize 4` session and a `groupSize 1` session, `getSavedAnswers` is never called (`reads.length === 0`).
- "AT23: the reply carries counts":
  - N = 5, 4 joined, 1 finished, and the caller swipes a non-last card → `progress` `{ size: 5, here: 4, count: 1, kind: "finished" }`;
  - after another participant finishes (mutate the fixture), the next swipe → `count: 2`;
  - when the caller's swipe finishes their deck → `count` includes them.
- "AT23b: pair replies have no progress key": for every existing pair case, `"progress" in reply === false`.
- "AT44: pairs keep the live match": the existing live-match tests (second liker gets `match: true`, first liker doesn't, a pass reads nothing) pass unchanged.
- "AT64: a visitor on a full group can't swipe": `groupSize 4` with 4 joined and `callerId null` → `{ ok: false, reason: "not_allowed" }`, with no insert and no read.
- "AT62: no logging": the swipe flow calls no logger. Assert that `handleSwipe` deps have no `log`, and that `console.error` / `console.log` spies aren't called across the group tests.

Manual (for the PR; run once T17 lets you create an N = 4 session):
- **M12 (AT14, AT16):**
  1. Create an N = 4 session and join from 2 more browsers. Join from a 4th. Expected: it lands on the picks screen.
  2. Open the link in a 5th browser. Expected: "This session is full." with no occasion or other session data.
  3. In the 2nd browser, open an old tab still showing the join screen and tap Join. Expected: it lands on its current screen, and the creator's done screen (once it's reached) shows the same "here" count as before (no extra spot taken).

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/record-swipe.test.ts` passes
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T14: swipe and join for N people`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Showing counts on the swipe screen (T19).

## Notes / blocked reason
