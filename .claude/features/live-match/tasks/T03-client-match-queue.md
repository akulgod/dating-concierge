# T03: Client match queue and save-retry helper

Feature: live-match
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01
Covers: AT13 (ordering), AT14 (client), AT19 (deferred finish)

## Goal
Two pure, unit-tested modules the swipe deck will use in T05: a pop-up queue reducer (`src/lib/core/match-queue.ts`) and the existing save retry loop extracted into `saveWithRetry` (`src/lib/flows/save-swipe.ts`). No UI change in this task.

## Context to read first
- `CLAUDE.md` ("Guard rapid client input with refs", flows rule)
- `.claude/features/live-match/spec.md` (R8, R9, R11, R12)
- `src/app/s/[code]/views/swipe-deck.tsx` (the `drain` loop and `BACKOFF_MS`; you are extracting its retry loop, not editing it)
- `src/lib/core/swipe-input.ts` (`SwipeResult` with `match`, from T01)

**Precondition:** the design-system restyle is on this branch (`src/app/s/[code]/views/action-button.tsx` exists). If not: `blocked`.

## Design (copied from plan.md)
`src/lib/core/match-queue.ts` (immutable; never mutate the input; no React):
```ts
export type AfterPopups = "none" | "done" | "refresh";
export type MatchQueue = { shown: ReadonlySet<string>; queue: readonly string[]; after: AfterPopups };
export const EMPTY_MATCH_QUEUE: MatchQueue; // { shown: new Set(), queue: [], after: "none" }
/** Enqueue activityId only if result is { ok: true, match: true } and it was never shown on this mount. */
export function addMatch(q: MatchQueue, activityId: string, result: SwipeResult): MatchQueue;
/** The pop-up to show now (queue head), or null. */
export function currentMatch(q: MatchQueue): string | null;
/** The save queue ran dry and wants `next`. Runs now if no pop-up is pending; otherwise deferred ("done" wins over "refresh"). */
export function deckSettled(q: MatchQueue, next: "done" | "refresh"): { q: MatchQueue; runNow: AfterPopups };
/** Close the current pop-up. When the queue empties, returns the deferred step and resets `after` to "none". */
export function dismissMatch(q: MatchQueue): { q: MatchQueue; runNow: AfterPopups };
```
Rules:
- `addMatch` adds the id to `shown` and appends to `queue` when enqueued; otherwise returns `q` unchanged (same reference is fine).
- `deckSettled`: if `queue` is empty → `{ q, runNow: next }`; else → `{ q: { ...q, after: q.after === "done" ? "done" : next }, runNow: "none" }`.
- `dismissMatch`: on an empty queue → `{ q, runNow: "none" }`. Otherwise drop the head; if the queue is now empty → `{ q: { ...rest, after: "none" }, runNow: q.after }`; else `{ q: rest, runNow: "none" }`. `shown` keeps the id (it never shows again on this mount: R8).
- Header comment: live-match R8 (once per page load, one at a time, in deck order: saves drain in deck order), R12 (finish deferred until the last pop-up closes); nothing is persisted (R14).

`src/lib/flows/save-swipe.ts`:
```ts
/** The deck's retry loop: up to backoffMs.length + 1 attempts, sleeping backoffMs[i] after failed attempt i (none after the last). null when every attempt throws. */
export async function saveWithRetry(
  send: () => Promise<SwipeResult>,
  opts: { backoffMs: readonly number[]; sleep: (ms: number) => Promise<void>; onError?: (err: unknown) => void },
): Promise<SwipeResult | null>;
```
`onError` is called once per thrown attempt with the error. It returns the first resolved result, whatever it is (including `ok: false`).

## Files
- Create: `src/lib/core/match-queue.ts`, `src/lib/core/match-queue.test.ts`, `src/lib/flows/save-swipe.ts`, `src/lib/flows/save-swipe.test.ts`

## Steps
1. Write both test files; see them fail.
2. Implement both modules.
3. `npm run check`, `npm test`.

## Tests
`src/lib/core/match-queue.test.ts` (`const M = { ok: true, finished: false, match: true } as const`, `const N = { ok: true, finished: false, match: false } as const`, `const R = { ok: false, reason: "not_allowed" } as const`):
- "adds a match": `currentMatch(addMatch(EMPTY_MATCH_QUEUE, "a", M))` → `"a"`.
- "ignores no-match and rejected replies": `addMatch(EMPTY, "a", N)` and `addMatch(EMPTY, "a", R)` → `currentMatch` is `null`.
- "AT14: the same card is shown at most once per mount": add `"a"` with M twice → queue `["a"]`; dismiss it; add `"a"` with M again → `currentMatch` `null`.
- "AT13: one at a time, in arrival (deck) order": add `"a"`, `"b"` → current `"a"`; `dismissMatch` → current `"b"`; `dismissMatch` → `null`.
- "AT19: finish deferred until the last pop-up closes": add `"a"`, `"b"`; `deckSettled(q, "done")` → `runNow: "none"`; first `dismissMatch` → `runNow: "none"`; second → `runNow: "done"`, `after` reset to `"none"`.
- "settles immediately when no pop-up is pending": `deckSettled(EMPTY, "refresh")` → `runNow: "refresh"`; `deckSettled(EMPTY, "done")` → `runNow: "done"`.
- "done wins over refresh": add `"a"`; `deckSettled(q, "done")`, then `deckSettled(q, "refresh")` → dismissing returns `runNow: "done"`.
- "refresh deferred too": add `"a"`; `deckSettled(q, "refresh")` → `"none"`; dismiss → `"refresh"`.
- "dismiss on empty is a no-op": `dismissMatch(EMPTY)` → `runNow: "none"`, `currentMatch` `null`.
- "does not mutate its input": keep a reference to `EMPTY_MATCH_QUEUE`, run `addMatch`; `EMPTY_MATCH_QUEUE.queue.length` is 0 and `shown.size` is 0.

`src/lib/flows/save-swipe.test.ts` (`sleep` is a `vi.fn(async () => {})`; `BACKOFF = [500, 1000, 2000]`):
- "returns the first result": `send` resolves `M` → result `M`; `send` called once; `sleep` never called.
- "AT14: reply lost then retry succeeds → one pop-up": `send` throws once, then resolves `M`. Result `M`; `sleep` called once with `500`; `onError` called once. Then `currentMatch(addMatch(EMPTY_MATCH_QUEUE, "a", result!))` → `"a"`, and adding the same result again leaves the queue at length 1.
- "gives up after 4 attempts": `send` always throws → `null`; `send` called 4 times; `sleep` called with `500`, `1000`, `2000` in order (3 calls).
- "AT17 (client side): save failure → no pop-up": with the `null` from the previous case, the deck adds nothing (assert there is no result to pass to `addMatch`; i.e. the returned value is `null`).
- "returns ok:false results as-is": `send` resolves `R` → `R`, called once.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/match-queue.test.ts src/lib/flows/save-swipe.test.ts` passes; `npm test` passes
- [ ] One commit on the feature branch: `T03: Client match queue and save-retry helper`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Editing `swipe-deck.tsx` (T05). Any server change (T02).

## Notes / blocked reason
