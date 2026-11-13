# T01: Core live-match rule and `match` in SwipeResult

Feature: live-match
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: none
Covers: AT3, AT6, AT21 (rule level; flow level in T02)

## Goal
A pure, unit-tested `isLiveMatch` rule exists in `src/lib/core/live-match.ts`, and `SwipeResult`'s success branch carries `match: boolean`. The Server Actions return `match: false` for now (T02 makes `recordSwipe` compute it).

## Context to read first
- `CLAUDE.md` (Stack & architecture, Next 16 gotchas)
- `.claude/features/live-match/spec.md` (R1–R4)
- `src/lib/core/swipe-input.ts`, `src/lib/core/swipe.ts`, `src/lib/core/swipe.test.ts` (style to copy)
- `src/app/s/[code]/actions.ts` (`recordSwipe`, `finishSwiping`)

**Precondition:** `src/app/s/[code]/views/ui.tsx` exports `ScreenHeader` and `src/app/s/[code]/views/action-button.tsx` exists (the design-system restyle is on this branch). If not, set `Status: blocked` with reason "design-system not on branch" and stop.

## Design (copied from plan.md)
```ts
// src/lib/core/live-match.ts
export type SavedAnswer = { liked: boolean; createdAt: Date };
/** live-match R1–R3: true only when both saved answers are likes and the other's like was saved strictly before the caller's. */
export function isLiveMatch(caller: SavedAnswer | null, other: SavedAnswer | null): boolean;
// = caller?.liked === true && other?.liked === true && other.createdAt.getTime() < caller.createdAt.getTime()
```
- Equal timestamps → `false` (two likes in the same instant: R1 allows neither to see it).
- "Other liked strictly first" is what makes the pop-up go only to the second liker, and stops the first liker from re-sending a like later to learn when the other person reached that card (R3, R5).
- Add a file header comment: rule for live-match spec R1–R3; the caller's saved answer, not the request, decides (R2).

```ts
// src/lib/core/swipe-input.ts
export type SwipeResult =
  | { ok: true; finished: boolean; match: boolean }
  | { ok: false; reason: "invalid" | "not_allowed" | "finished" | "not_in_deck" };
```
In `src/app/s/[code]/actions.ts`: `recordSwipe` returns `{ ok: true, finished, match: false }` and `finishSwiping` returns `{ ok: true, finished: true, match: false }`. No other change there.

## Files
- Create: `src/lib/core/live-match.ts`, `src/lib/core/live-match.test.ts`
- Modify: `src/lib/core/swipe-input.ts`, `src/app/s/[code]/actions.ts`

## Steps
1. Write `src/lib/core/live-match.test.ts` with the cases below; run it and see it fail (module missing).
2. Implement `src/lib/core/live-match.ts`.
3. Change `SwipeResult` and add `match: false` to the two `ok: true` returns in `actions.ts`.
4. `npm run check`, `npm test`.

## Tests
File `src/lib/core/live-match.test.ts`. Use `const t0 = new Date("2026-11-13T10:00:00.000Z")`, `const t1 = new Date("2026-11-13T10:00:01.000Z")`, and helpers `like(d) = { liked: true, createdAt: d }`, `pass(d) = { liked: false, createdAt: d }`.
- "R1/AT1: other liked first, caller liked second → true": `isLiveMatch(like(t1), like(t0))` → `true`.
- "R3: caller liked first (re-send after the other's like) → false": `isLiveMatch(like(t0), like(t1))` → `false`.
- "AT21: equal timestamps → false": `isLiveMatch(like(t0), like(t0))` → `false`.
- "AT3: other passed → false": `isLiveMatch(like(t1), pass(t0))` → `false`.
- "AT6: caller saved pass, other liked → false": `isLiveMatch(pass(t1), like(t0))` → `false`.
- "both passed → false": `isLiveMatch(pass(t1), pass(t0))` → `false`.
- "AT4: other hasn't swiped → false": `isLiveMatch(like(t1), null)` → `false`.
- "caller not saved → false": `isLiveMatch(null, like(t0))` → `false`.
- "nothing saved → false": `isLiveMatch(null, null)` → `false`.
- "sub-ms order is not reversed": `isLiveMatch(like(new Date(t0.getTime() + 1)), like(t0))` → `true`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/live-match.test.ts` passes; `npm test` passes
- [ ] One commit on the feature branch: `T01: Core live-match rule and match in SwipeResult`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Reading the other person's answer, the flow, the db function (T02).
- Any client change (T03–T05).

## Notes / blocked reason
