# T02: `handleSwipe` flow, `getSavedAnswers`, action wiring

Feature: live-match
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01
Covers: AT1 (server), AT3, AT4 (server), AT5, AT6, AT7, AT8, AT9, AT10, AT11, AT14 (server), AT18, AT19 (server), AT22 (logging), AT26, AT27

## Goal
`recordSwipe` returns `match: true` exactly when the caller's saved like completes a mutual like as the second liker, and nothing else changes. Its logic lives in a dependency-injected flow tested with an in-memory session that uses the real `resolveView`.

## Context to read first
- `CLAUDE.md` (Server Actions, `src/lib/flows/`, "Page and actions share one gate", "`server-only` throws outside React Server", logging rule)
- `.claude/features/live-match/spec.md` (R1–R6, R11, R14, abuse scenarios)
- `src/app/s/[code]/actions.ts` (current `recordSwipe`)
- `src/lib/session-view.ts` (`loadSessionView`, `SessionView`)
- `src/lib/core/view.ts` (`resolveView`, `View`, `ViewInput`), `src/lib/core/swipe.ts` (`checkSwipe`, `isComplete`), `src/lib/core/results.ts` (`computeResults`)
- `src/lib/core/live-match.ts` (T01), `src/lib/core/swipe-input.ts`
- `src/lib/db/swipes.ts` (`insertSwipe` first-answer-wins, `markFinished`)
- `src/lib/flows/submit-picks.ts` and `submit-picks.test.ts` (flow + fake + console-spy pattern to copy)

## Design (copied from plan.md)
### Flow `src/lib/flows/record-swipe.ts`
No `server-only` or db imports.
```ts
export type SwipeContext = {
  view: View;                       // from src/lib/core/view.ts (includes "not_found")
  callerId: string | null;
  callerFinishedAt: Date | null;
  otherId: string | null;           // the other participant of this session, if joined
  deck: readonly string[];          // [] when not built
  swipedIds: readonly string[];     // caller's own swiped ids
};
export type RecordSwipeDeps = {
  loadView(code: string): Promise<SwipeContext>;
  insertSwipe(participantId: string, activityId: string, liked: boolean): Promise<void>;
  markFinished(participantId: string): Promise<void>;
  getSavedAnswers(activityId: string, participantIds: string[]): Promise<Map<string, SavedAnswer>>;
};
export async function handleSwipe(deps: RecordSwipeDeps, input: unknown): Promise<SwipeResult>;
```
Steps, in this order:
1. `SwipeInputSchema.safeParse(input)`; failure → `{ ok: false, reason: "invalid" }`.
2. `ctx = await deps.loadView(code)`. If `ctx.view !== "swipe" || ctx.callerId === null` → `{ ok: false, reason: "not_allowed" }`.
3. `check = checkSwipe({ finishedAt: ctx.callerFinishedAt }, ctx.deck, activityId)`; not `"ok"` → `{ ok: false, reason: check }`.
4. `await deps.insertSwipe(callerId, activityId, liked)` (errors propagate, as today).
5. `finished = isComplete(ctx.deck, [...ctx.swipedIds, activityId])`; if `finished` → `await deps.markFinished(callerId)` (errors propagate).
6. `match = false`. Only if `liked === true`: inside `try { … } catch { match = false }` with **no logging**: `ids = ctx.otherId ? [callerId, ctx.otherId] : [callerId]`; `answers = await deps.getSavedAnswers(activityId, ids)`; `match = ctx.otherId !== null && isLiveMatch(answers.get(callerId) ?? null, answers.get(ctx.otherId) ?? null)`.
7. Return `{ ok: true, finished, match }` (exactly these three keys).

Doc comment on `handleSwipe`: acts only when resolveView says `swipe`; the match follows saved answers only (R2) and goes only to the second liker (R1, R3); a pass never reads anything (R4); a failed read gives `match: false` (R11); nothing is logged (R14).

### DB `src/lib/db/swipes.ts`
```ts
/** Saved answers on one card for the given participants (the caller and the other person of the same session). Only for the live-match check. */
export async function getSavedAnswers(activityId: string, participantIds: string[]): Promise<Map<string, SavedAnswer>>;
```
`db().from("swipes").select("participant_id, liked, created_at").eq("activity_id", activityId).in("participant_id", participantIds)`; `if (error) throw error`; return `new Map(data.map((r) => [r.participant_id, { liked: r.liked, createdAt: new Date(r.created_at) }]))`. Import `SavedAnswer` as a type from `@/lib/core/live-match`.

### Action `src/app/s/[code]/actions.ts`
Replace the body of `recordSwipe(input: unknown): Promise<SwipeResult>` with `return handleSwipe(swipeDeps, input);` and add a module-level (non-exported) `swipeDeps: RecordSwipeDeps`:
- `loadView`: `const s = await loadSessionView(code, { skipShare: true })`; if `s.view === "not_found"` return `{ view: "not_found", callerId: null, callerFinishedAt: null, otherId: null, deck: [], swipedIds: [] }`; else return `{ view: s.view, callerId: s.caller?.id ?? null, callerFinishedAt: s.caller?.finishedAt ?? null, otherId: <id of the participant in s.participants whose id !== s.caller.id, or null; null when s.caller is null>, deck: s.deck, swipedIds: s.swipedIds }`.
- `insertSwipe`, `markFinished`, `getSavedAnswers` from `@/lib/db/swipes`.
Keep the existing doc comment on `recordSwipe`, updated to: "Save one swipe (core-loop R8–R10). Logic in handleSwipe; the reply's `match` is the live-match signal (live-match R1–R6)." Remove imports that become unused (`checkSwipe`, `SwipeInputSchema`, `insertSwipe` if unused…); `finishSwiping` still uses `isComplete` and `markFinished`. `"use server"` files may only export async functions: `swipeDeps` must not be exported.

## Files
- Create: `src/lib/flows/record-swipe.ts`, `src/lib/flows/record-swipe.test.ts`
- Modify: `src/lib/db/swipes.ts`, `src/app/s/[code]/actions.ts`

## Steps
1. Write `src/lib/flows/record-swipe.test.ts` (fixture + cases below). Run it; see it fail.
2. Implement `record-swipe.ts`.
3. Add `getSavedAnswers` to `src/lib/db/swipes.ts`.
4. Wire `actions.ts`.
5. `npm run check`, `npm test`.

## Tests
File `src/lib/flows/record-swipe.test.ts`.

**Fixture (in the test file), `memorySession(opts: { deck: string[] | null })`:**
- `createdAt = new Date("2026-11-13T10:00:00.000Z")`, `expiresAt = createdAt + 7 days`, mutable `now = createdAt + 1 minute` with `setNow(d)`.
- `participants: { id: string; role: Role; finishedAt: Date | null }[]`; `join(role): string` adds one with id `${role}-<n>` and returns its id.
- `swipes = new Map<string, SavedAnswer>()` keyed `${pid}:${aid}`; a sequence counter `seq`. `insertSwipe` is first-answer-wins: if the key exists do nothing, else store `{ liked, createdAt: new Date(now.getTime() + ++seq) }` (strictly increasing).
- `markFinished(pid)` sets `finishedAt = now` if null.
- `getSavedAnswers(aid, pids)` returns a Map of the stored answers for those pids; records its call args in `reads: unknown[][]`; throws `new Error("db down")` when `failReads` is true.
- `deps(callerId: string | null): RecordSwipeDeps` whose `loadView` builds a `ViewInput` from the store and calls the **real** `resolveView`: `session = { expiresAt }`, `participants`, `caller = participants.find(p => p.id === callerId) ?? null`, `callerSwipeCount` = caller's swipes on deck ids, `now`, `skipShare: true`, `deckBuilt: deck !== null`, `callerSubmittedPicks: false`. Returns `SwipeContext` with `otherId` = the other participant's id (or null), `deck: deck ?? []`, `swipedIds` = caller's swiped ids.
- `swipe(pid, aid, liked) = handleSwipe(deps(pid), { code: "abcdefghij12", activityId: aid, liked })`. Activity ids: five fixed v4 UUIDs `c1..c5` (e.g. `"123e4567-e89b-42d3-a456-42661417400" + n`), plus 25 for the legacy deck.
- Spy on `console.log/info/warn/error/debug` (mockImplementation no-op) as in `submit-picks.test.ts`.

Cases (expected values are exact; use `toStrictEqual` for replies):
- "AT1: second liker gets match": deck c1–c5, A=creator, B=guest. A likes c2 → `{ ok: true, finished: false, match: false }`. B likes c2 → `{ ok: true, finished: false, match: true }`.
- "AT27: the first liker re-sending a like gets no match": continuing AT1 (A liked c2 first, then B liked c2), A sends like c2 again → `{ ok: true, finished: false, match: false }`; stored A answer for c2 unchanged (same `createdAt`). This also holds when A's re-send comes before B's like: A likes c3, A re-sends like c3 (`match: false`), B likes c3 (`match: true`), A re-sends like c3 again → `match: false`.
- "AT3: other passed → same reply as other not swiped": session 1: A passes c3, B likes c3; session 2: B likes c3 with A unswiped. Both replies `toStrictEqual({ ok: true, finished: false, match: false })`.
- "AT4: no pop-up for the first liker; the later liker gets it": B likes c5 (A unswiped) → `match: false`. A likes c5 → `match: true`. B's stored answer unchanged.
- "AT5: a pass reply never depends on the other": four sessions where B (or the creator, in the no-guest case) passes c1 while the other (i) liked c1, (ii) passed c1, (iii) hasn't swiped, (iv) hasn't joined (creator alone, passes c1). All four replies `toStrictEqual({ ok: true, finished: false, match: false })`, and `reads` is empty in all four (a pass reads nothing).
- "AT6: forged like after a pass": A likes c2; B passes c2; B sends like c2 → `{ ok: true, finished: false, match: false }`; stored B answer for c2 has `liked: false`.
- "AT7: legacy 25-card deck, creator alone first": deck of 25, only creator joined. Creator likes cards 1–3: every reply `match: false`; `reads` calls for these contain only `[activityId, [creatorId]]`. Guest joins, likes card 2 → `match: true`; guest likes card 10 (creator unswiped) → `match: false`.
- "AT8: finished participant is rejected with nothing about the other": deck c1–c5; B likes or passes all five (last reply `finished: true`). B sends like c1 → `{ ok: false, reason: "not_allowed" }`. Repeat after A also finishes (view `results`) → same reply. `reads` gets no new calls.
- "AT9: third browser and other session's participant": both joined. `handleSwipe(deps(null), like c1)` → `{ ok: false, reason: "not_allowed" }`. A participant id from a second `memorySession` used as caller in the first → `{ ok: false, reason: "not_allowed" }`. No insert happened in the first session's store.
- "AT10: expiry boundary": A likes c4. `setNow(createdAt + 7d − 1 min)`; B likes c4 → `{ ok: true, finished: false, match: true }`. In a fresh session with the same setup, `setNow(createdAt + 7d + 1 min)`; B likes c4 → `{ ok: false, reason: "not_allowed" }` and B has no stored swipe.
- "AT11: deckless preferences session": `deck: null`, both joined; each sends like for c1 → `{ ok: false, reason: "not_allowed" }`; no insert, no read.
- "not in deck": like for a valid UUID outside the deck → `{ ok: false, reason: "not_in_deck" }`; no insert, no read.
- "invalid input": `{ code: "x", activityId: "nope", liked: "yes" }` → `{ ok: false, reason: "invalid" }`.
- "AT14: retry of a saved like still matches": A likes c2; B likes c2 (reply `match: true`, treat as lost); B sends like c2 again → `{ ok: true, finished: false, match: true }`; one stored B swipe for c2.
- "AT18: failed match read still confirms the save": A likes c2; `failReads = true`; B likes c2 → resolves (no throw) to `{ ok: true, finished: false, match: false }`; B's c2 answer is stored as a like; nothing logged. Also with c5 as B's last unswiped card: reply `finished: true, match: false` and B's `finishedAt` is set.
- "AT19: last card match": A likes c5; B swipes c1–c4 then likes c5 → `{ ok: true, finished: true, match: true }`; B's `finishedAt` set.
- "AT26: probing by liking everything reveals only what results reveal": A likes c1, c4 and passes c2, c3, c5 (A finished). B likes c1–c5 in order. The `match` values are exactly `[true, false, false, true, false]`; the last reply has `finished: true`. `computeResults(deck, A's liked ids, B's liked ids).matches` equals `[c1, c4]`.
- "AT22: nothing is logged": after running the AT1, AT18 and AT26 scenarios, no console spy was called.
- "reply shape (AT12 server side)": every `ok: true` reply in these tests has exactly the keys `["finished", "match", "ok"]` (`Object.keys(r).sort()`).

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/record-swipe.test.ts` passes; `npm test` passes (including the unchanged `src/lib/core/results.test.ts` and `view.test.ts`)
- [ ] `git diff --stat` shows no change under `supabase/`
- [ ] One commit on the feature branch: `T02: handleSwipe flow, getSavedAnswers, action wiring`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any client change (`swipe-deck.tsx` is T05).
- Changing `resolveView`, `loadSessionView`, `insertSwipe`, `finishSwiping` logic, or results.
- Adding log events.

## Notes / blocked reason
