# T16: Core: the moved view

Feature: my-plans (PR 2, branch `feat/my-plans-move`)
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: none (PR 2 base; T03 is already on the branch)
Covers: AT8 (rule), AT38 (rule), AT41 (rule), AT42, AT43 (rule), AT44

## Goal
`resolveView` (the security boundary) returns a new `moved` view for a browser whose cookie matches only a replaced secret of the session, after the not-found and expired checks, and changes nothing for anyone else.

## Context to read first
- `CLAUDE.md` ("`resolveView` … It's the security boundary"; the views list)
- `src/lib/core/view.ts`, `src/lib/core/view.test.ts`, `src/lib/core/session-state.ts`, `src/lib/core/session-state.test.ts`
- `src/lib/core/plan-handoff.ts` (`canSave` and `planStatus` already return false / null for unknown views)

## Design (copied from plan.md)
- `View` gains `| "moved" // this browser's seat moved to another browser`.
- `ViewInput` gains `/** The cookie matches a replaced secret of this session and no current one. Absent = false. */ callerMoved?: boolean;`.
- The rule, replacing `if (!caller) return full ? "full" : "join";`:
  ```ts
  if (!caller) {
    if (input.callerMoved) return "moved";
    return full ? "full" : "join";
  }
  ```
  It sits after `not_found` and `expired`, so an expired or deleted session shows those screens to a moved browser too. A caller matched by its current secret never reaches it (`callerMoved` is ignored when `caller` is found).
- `SessionStateInput` gains `callerMoved?: boolean`; `deriveSessionState` passes `callerMoved: input.callerMoved ?? false` to `resolveView`. For a `moved` view: `round` 1, `cards`/`remaining` `[]`, `progress` null (not a swipe/waiting view), `finishedLast` false, `results` null, `otherId` null (no caller). `needsLikes` is false (no caller), so no likes are read.
- No other file changes. `src/app/s/[code]/page.tsx` has no exhaustiveness check over `View`; T17 adds its `moved` case.

## Files
- Modify: `src/lib/core/view.ts`, `src/lib/core/view.test.ts`, `src/lib/core/session-state.ts`, `src/lib/core/session-state.test.ts`, `src/lib/core/plan-handoff.test.ts`

## Steps
1. Add the tests; see them fail.
2. Implement; `npx vitest run src/lib/core`; `npm run check`.

## Tests
`src/lib/core/view.test.ts` (use the file's `view(overrides)` helper; plain names):
- "a moved browser sees the moved screen": pair, both joined, `callerId: null`, `callerMoved: true` → `moved`.
- "moved even when seats are open or the group is full": group of 4 with 3 participants → `moved`; with 4 → `moved` (no difference by count).
- "expired and not found come first": `callerMoved: true` with `now >= expiresAt` → `expired`; `session: null` → `not_found`.
- "a current secret wins": `callerId: "c"` (a participant) with `callerMoved: true` → the view it gets without the flag (e.g. `share`/`swipe` per the fixture), never `moved`.
- "visitors are unchanged": `callerMoved` absent or false → `join` with an open seat, `full` when full (same as today's cases).
- "moved refuses swiping, picking and joining": with `callerMoved: true`, every fixture that would be `join`, and fixtures where pools are pending (`poolPending: true`) or decks unbuilt → `moved` (never `join`, `picks`, `swipe`, `waiting*`).

`src/lib/core/session-state.test.ts`:
- "moved passes through and reads nothing": `callerMoved: true`, `callerId: null`, all finished → `view: "moved"`, `cards: []`, `progress: null`, `results: null`, `otherId: null`; `needsLikes` of that input is false.
- "no flag, no change": an existing visitor case with `callerMoved` omitted deep-equals its result with `callerMoved: false`.

`src/lib/core/plan-handoff.test.ts`:
- "moved is neither saveable nor a status": `canSave("moved", k)` false for every kind; `planStatus("moved")` null.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core` passes; `npm test` passes
- [ ] One commit on the feature branch: `T16: Core: the moved view`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Loading the marker and rendering the screen (T17).

## Notes / blocked reason
