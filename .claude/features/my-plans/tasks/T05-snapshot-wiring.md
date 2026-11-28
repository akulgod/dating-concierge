# T05: Record the snapshot after the last finisher

Feature: my-plans
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02, T04
Covers: AT13 (wiring), AT32 (swipe replies unchanged), AT37 (snapshot failure)

## Goal
Every swipe (and `finishSwiping` repair) that finishes a participant's round schedules, with `after()`, a never-throwing `recordFinalMatches(sessionId)` that copies final matches into pending saved plans. A server-only module also exposes `loadSeatStatus` and `isSeatLive` for the account area.

## Context to read first
- `CLAUDE.md` (Server Actions; `after()` callbacks must never reject; "Live match reads one card"; `src/lib/db/` returns narrow rows)
- `src/lib/flows/plan-seat.ts` (T04: `seatStatus`, `finalMatches`, `SeatDeps`, `SnapshotDeps`)
- `src/lib/flows/record-swipe.ts` and `record-swipe.test.ts`, `src/app/s/[code]/actions.ts` (`swipeDeps`, `finishSwiping`)
- `src/lib/db/sessions.ts` (`getSessionByCode` mapping, `getParticipantsAndCaller`), `src/lib/db/picks.ts`, `src/lib/db/pool.ts`, `src/lib/db/results.ts`, `src/lib/db/swipes.ts`
- `src/lib/flows/llm-call-log.ts` + `src/lib/llm/server.ts` (a scheduled write that never rejects)

## Design (copied from plan.md)
- `src/lib/db/sessions.ts`:
  - Move the row → `SessionRow` mapping of `getSessionByCode` into a private `toSessionRow(data)`; `getSessionByCode` keeps its behaviour.
  - `getSessionById(id: string): Promise<SessionRow | null>`: the same select, `.eq("id", id)`.
  - `getSeatSessionId(participantId: string): Promise<string | null>`: `participants.select("session_id").eq("id", participantId).maybeSingle()`.
- `src/lib/db/plan-snapshot.ts` (`server-only`): `snapshotPending(sessionId): Promise<boolean>` (rpc `plan_snapshot_pending`), `recordPlanMatches(sessionId, m: SnapshotMatches): Promise<void>` (rpc `record_plan_matches` with `p_source`, `p_ids`, `p_kinds` = `m.kinds` or null). Errors → `throw new Error("plan_snapshot")` (never the PostgrestError). It never names `user_id` or `saved_plans` in code.
- `src/lib/plan-seat.ts` (`server-only`) wires the real deps:
  - `getParticipants: async (sid) => (await getParticipantsAndCaller(sid, null)).participants`; `getPickSubmittedAt`, `getPoolCardIds`, `getPickDecks`, `getSwipedIds: getSwipedActivityIds`, `getLikedIds`, `getPoolCards`, `getCatalogueOrder: getActivitiesInCatalogueOrder`, `snapshotPending`, `record: recordPlanMatches`.
  - `export function loadSeatStatus(participantId: string): Promise<SeatStatus | null>` → `seatStatus(deps, participantId, new Date())` (throws on DB errors; the caller handles).
  - `export async function isSeatLive(participantId: string): Promise<boolean>`: session found by `getSeatSessionId` + `getSessionById` and `now < expiresAt`.
  - `export async function recordFinalMatches(sessionId: string): Promise<void>`: `try { await finalMatches(deps, sessionId, new Date()) } catch { logEvent("my_plans_snapshot_failed") }`. Never rejects, never logs anything else.
- `src/lib/flows/record-swipe.ts`:
  - `SwipeContext` gains `sessionId: string | null`.
  - `RecordSwipeDeps` gains optional `onFinished?(sessionId: string): void`.
  - After `if (finished) await deps.markFinished(…)`: `if (finished && ctx.sessionId !== null) { try { deps.onFinished?.(ctx.sessionId) } catch { /* the reply never depends on it */ } }`.
  - The returned object is unchanged in shape and values whether or not `onFinished` exists or throws.
- `src/app/s/[code]/actions.ts`:
  - `swipeDeps.loadView` returns `sessionId: s.view === "not_found" ? null : s.session.id` (and `null` in the not_found literal).
  - `swipeDeps.onFinished = (sid) => after(() => recordFinalMatches(sid))`.
  - `finishSwiping`: after `markFinished(...)`, `after(() => recordFinalMatches(state.session.id))`; its reply is unchanged.

## Files
- Create: `src/lib/db/plan-snapshot.ts`, `src/lib/plan-seat.ts`
- Modify: `src/lib/db/sessions.ts`, `src/lib/flows/record-swipe.ts`, `src/lib/flows/record-swipe.test.ts`, `src/app/s/[code]/actions.ts`

## Steps
1. Add the new `record-swipe.test.ts` cases (and `sessionId` to its fake contexts); see them fail.
2. Implement the flow change, the db functions, `src/lib/plan-seat.ts` and the action wiring.
3. `npx vitest run src/lib/flows`; `npm run check`; `npm test`; `npm run build`.

## Tests
`src/lib/flows/record-swipe.test.ts` (existing cases keep passing; add `sessionId: "s1"` to the fake context builder):
- "a finishing swipe schedules the snapshot once": last card of the caller's round → `onFinished` called exactly once with `"s1"`, after `markFinished`.
- "a non-finishing swipe schedules nothing": first of five cards → `onFinished` not called.
- "a refused swipe schedules nothing": view `waiting` → `{ ok: false, reason: "not_allowed" }`, `onFinished` not called, nothing inserted.
- "the reply doesn't depend on the snapshot": the same finishing swipe with (a) no `onFinished`, (b) an `onFinished` spy, (c) an `onFinished` that throws → three replies deep-equal (pair: no `progress` key; group of 3: identical `progress`).
- "the snapshot never reads the other person": in a pair finishing with a pass, `getSavedAnswers` is not called because of the snapshot (only the existing like path calls it).

Source checks, in a separate `describe("snapshot wiring source")` block in `src/lib/flows/record-swipe.test.ts` (read the files with `readFileSync`):
- `src/lib/plan-seat.ts` contains `import "server-only"`, `logEvent("my_plans_snapshot_failed")` inside a `catch`, and no `console.`.
- `src/lib/db/plan-snapshot.ts` contains `rpc("plan_snapshot_pending"` and `rpc("record_plan_matches"`, and does not contain `user_id` or `saved_plans`.
- `src/app/s/[code]/actions.ts` contains `after(() => recordFinalMatches(` twice.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows` passes; `npm test` passes; `npm run build` passes
- [ ] `src/app/accounts-separation.test.ts` still passes unchanged (session files don't name accounts)
- [ ] One commit on the feature branch: `T05: Record the snapshot after the last finisher`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The account area's use of `loadSeatStatus` / `isSeatLive` (T08, T12) and recording at save (T08).
- Any change to `loadSessionView`.

## Notes / blocked reason
Deviations: `getSessionByCode` and `getSessionById` share a `SESSION_COLUMNS` constant and `toSessionRow` takes a `Pick` of the sessions row. `recordPlanMatches` casts `null` for `p_kinds` (the generated type lacks null). `src/lib/plan-seat.ts` also wires `getSeatSessionId` into the deps. The "never reads the other person" test checks a finishing pass swipe makes zero `getSavedAnswers` calls.
