# T13: loadSessionView for N: likes, progress, stuck rule

Feature: plan-setup (PR 2)
Status: done
Model: sonnet
Depends on: T09, T12
Covers: AT47 (stuck rule), plus AT21/AT45/AT52 wiring (progress reaches the page)

## Goal
`loadSessionView` returns `groupSize` and the group-only `progress`, applies the pool-stuck rule only once all N picks are in, and still reads everyone's likes only when everyone has finished round 1.

## Context to read first
- `CLAUDE.md` (*Next 16 gotchas*: "`loadSessionView` may write", "The other person's likes are read only when…")
- `.claude/features/plan-setup/spec.md`: R13, R28, R33
- `src/lib/session-view.ts` (after T12), `src/lib/core/pool-state.ts`, `src/lib/core/pool-state.test.ts`, `src/lib/core/session-state.ts` (`Progress`)

## Design (copied from plan.md)
- `pool-state.ts`: `isPoolStuck(submittedAt: readonly Date[], groupSize: number, now: Date): boolean` returns false unless `submittedAt.length === groupSize` (and ≥ 1). Otherwise it's today's rule: `now − max(submittedAt) ≥ POOL_STUCK_MS`.
- `session-view.ts`:
  - The stuck check calls `isPoolStuck(times, session.groupSize, now)`. Everything else in that block is unchanged (participants only, never visitors).
  - The `SessionView` success variant gains `groupSize: number` and `progress: Progress | null`, where `progress = state.progress`. The core already returns null outside groups and outside `swipe`, `waiting` and `waiting_pool`.
  - The doc comment says everyone's likes are read only once everyone has finished round 1.
  - Nothing else changes: the repair path, the pool fallback re-read and `visibleArea` stay as they are.

## Files
- Modify: `src/lib/core/pool-state.ts`, `src/lib/core/pool-state.test.ts`
- Modify: `src/lib/session-view.ts`

## Steps
1. Update `pool-state.test.ts`: existing calls gain `groupSize` 2, with the same expectations. Add the new cases below.
2. Implement both changes. `npm run check`, `npm test`, `npm run build`.

## Tests
`pool-state.test.ts`:
- "AT47: stuck counts from the last of N":
  - `groupSize 4`, 4 times with the latest at t → `isPoolStuck(times, 4, t + 21 s) === true`, and at `t + 19 s` false;
  - 3 of 4 times, even 1 hour old → false.
- "solo": `groupSize 1`, one time 21 s old → true.
- "pairs unchanged": the existing cases with `groupSize 2` keep their results. One time with `groupSize 2` → false.

Source check (add to `src/lib/core/pool-state.test.ts` or a new `src/lib/session-view-source.test.ts`):
- "likes only behind needsLikes": `session-view.ts` contains exactly one `getLikedIds(` call, inside an expression guarded by `needsLikes(base)`.
- "progress comes from the core": `session-view.ts` contains `progress: state.progress` and no other `progress:` assignment.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/pool-state.test.ts` passes
- [ ] `npm test` and `npm run build` pass
- [ ] One commit on the feature branch: `T13: loadSessionView for N people`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The swipe reply (T14), UI (T18, T19).

## Notes / blocked reason
Done. Source checks live in `pool-state.test.ts`. Only `session-view.ts` calls `isPoolStuck`, so no other callers changed. `progress` is now on SessionView for T18/T19.
