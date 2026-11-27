# T04: Seat status and final matches flows

Feature: my-plans
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T03
Covers: AT2 (status), AT6, AT13 (rule), AT27 (status at expiry)

## Goal
`src/lib/flows/plan-seat.ts` (dependency-injected, read-only, unit-tested with fakes) answers two questions from raw session rows: what status a given seat would see right now (for My Plans), and what the session's final matches are, in results order (for the snapshot).

## Context to read first
- `CLAUDE.md` ("Everyone's likes are read only when all N have finished round 1 (`needsLikes`)"; `src/lib/flows/` stays free of `server-only` and db imports)
- `src/lib/session-view.ts` (`loadSessionView`: the order of reads this mirrors, minus every write)
- `src/lib/core/session-state.ts` (`deriveSessionState`, `needsLikes`, `StateParticipant`, `SessionStateInput`)
- `src/lib/core/pool-state.ts` (`isPoolStuck`), `src/lib/core/place-view.ts` (`PoolCardRef`), `src/lib/core/plan-handoff.ts` (`planStatus`, `SeatStatus`, T03)
- `src/app/s/[code]/page.tsx` results case (pool rows come from `getPoolCards(sid, matches)`, curated rows from `getActivitiesInCatalogueOrder(matches)`; that order is what the snapshot keeps)
- `src/lib/flows/build-participant-deck.test.ts` (fake-deps style)

## Design (copied from plan.md)
```ts
export type SeatSession = {
  id: string; code: string; deck: string[] | null; expiresAt: Date; areaText: string | null;
  poolStatus: "pending" | "built" | "fallback" | null; groupSize: number;
};
export type SeatDeps = {
  getSeatSessionId(participantId: string): Promise<string | null>;
  getSessionById(id: string): Promise<SeatSession | null>;
  getParticipants(sessionId: string): Promise<StateParticipant[]>;   // join order
  getPickSubmittedAt(ids: string[]): Promise<Date[]>;
  getPoolCardIds(sessionId: string): Promise<string[]>;
  getPickDecks(ids: string[]): Promise<Map<string, string[] | null>>;
  getSwipedIds(participantId: string): Promise<string[]>;
  getLikedIds(ids: string[]): Promise<Map<string, string[]>>;
};
export type SnapshotMatches =
  | { source: "catalogue"; ids: string[] }
  | { source: "places"; ids: string[]; kinds: PlaceKind[] };
export type SnapshotDeps = Omit<SeatDeps, "getSeatSessionId"> & {
  snapshotPending(sessionId: string): Promise<boolean>;
  getPoolCards(sessionId: string, ids: readonly string[]): Promise<PoolCardRef[]>;
  getCatalogueOrder(ids: string[]): Promise<{ id: string }[]>;
  record(sessionId: string, m: SnapshotMatches): Promise<void>;
};
export async function seatStatus(deps: SeatDeps, participantId: string, now: Date): Promise<SeatStatus | null>;
export async function finalMatches(deps: SnapshotDeps, sessionId: string, now: Date):
  Promise<"nothing_pending" | "gone" | "not_final" | "recorded">;
```
Internal helper `stateFor(deps, session, callerOf: (ps: StateParticipant[]) => string | null, now)`:
1. `participants = await deps.getParticipants(session.id)`; `ids` = their ids.
2. `poolPending = session.poolStatus === "pending"`; if true and `isPoolStuck(await deps.getPickSubmittedAt(ids), session.groupSize, now)`, set it to false (that seat sees the fallback once it next opens the link). Never write anything.
3. `sharedDeck = session.deck ?? (session.poolStatus === "built" ? await deps.getPoolCardIds(session.id) : null)`.
4. `pickDecks = sharedDeck === null ? await deps.getPickDecks(ids) : new Map()`.
5. `callerId = callerOf(participants)`; `swiped = callerId ? await deps.getSwipedIds(callerId) : []`.
6. Build `SessionStateInput` without likes (`skipShare: false`); `likes = needsLikes(base) ? await deps.getLikedIds(ids) : null`.
7. Return `{ state: deriveSessionState({ ...base, likes }), participants }`.

`seatStatus`: `sid = getSeatSessionId(pid)` null → null; `session = getSessionById(sid)` null or `now >= session.expiresAt` → null; `stateFor(…, () => pid, now)`; `status = planStatus(state.view)`; null → null; else `{ code: session.code, areaText: session.areaText, status, joined: participants.length, groupSize: session.groupSize }`.

`finalMatches`: `snapshotPending(sessionId)` first; false → `"nothing_pending"` with no other call. Session null or expired → `"gone"`. `stateFor(…, (ps) => ps[0]?.id ?? null, now)`; `state.view !== "results"` or `state.results === null` → `"not_final"`. `matches = state.results.matches`. When `session.poolStatus === "built"`: `refs = getPoolCards(session.id, matches)` → `record(id, { source: "places", ids: refs.map(r => r.placeId), kinds: refs.map(r => r.kind) })`; otherwise `rows = getCatalogueOrder(matches)` → `record(id, { source: "catalogue", ids: rows.map(r => r.id) })`. Return `"recorded"`. Errors propagate (the wiring in T05 catches and logs).

No imports of `@/lib/db`, `server-only`, `@/lib/places`, `@/lib/llm`, `ensure-pool`, `ensure-participant-deck`.

## Files
- Create: `src/lib/flows/plan-seat.ts`, `src/lib/flows/plan-seat.test.ts`

## Steps
1. Write the tests with an in-memory fake `deps` (records calls); see them fail.
2. Implement; `npx vitest run src/lib/flows/plan-seat.test.ts`; `npm run check`.

## Tests
`src/lib/flows/plan-seat.test.ts` (plain names). Fixtures: curated per-person decks (`sharedDeck` null, `pickDecks` per participant), a built pool session (`poolStatus: "built"`, `getPoolCardIds` returns 8 ids, `getPoolCards` maps id → `{ id, placeId: "P"+id, kind: "bar" }`), `now` inside expiry.
- "creator with no picks: your turn" (pair, creator only joined, no picks) → `{ status: "your_turn", joined: 1, groupSize: 2, code, areaText }`.
- "picked, cards not built: your turn" (picks deck null) → `your_turn`.
- "done, others not: waiting" (group of 4, 3 joined, caller finished) → `waiting`; result has no other numbers than `joined` and `groupSize`.
- "places waiting: waiting" (`poolStatus: "pending"`, caller submitted, not stuck) → `waiting`.
- "a stuck pool reads as its fallback" (`pending`, every seat submitted 25 s before `now`) → not `waiting` (`your_turn`), and no write dep exists to call.
- "everyone finished with a match: results are in" (pair, both finished round 1, a common like) → `results`.
- "no match, round 2 cards left: your turn" (pair, both finished round 1, no common like, the caller's round 2 non-empty and unfinished) → `your_turn`.
- "likes are read only once everyone has finished round 1": in the "done, others not" case `getLikedIds` is never called; in the "results" case it is called once.
- "expired or gone: no status": `now = expiresAt` → null; `getSeatSessionId` null → null; `getSessionById` null → null.
- "snapshot: nothing pending reads nothing": `snapshotPending` false → `"nothing_pending"` and no other dep called.
- "snapshot: not final while someone hasn't finished": group of 4, 3 finished → `"not_final"`, `record` not called.
- "snapshot: curated matches in catalogue order": pair finished with likes making matches `[m2, m1]` and `getCatalogueOrder` returning `[{id: m1}, {id: m2}]` → `record` called once with `{ source: "catalogue", ids: [m1, m2] }`.
- "snapshot: pool matches as place ids and kinds": built pool, two matches → `record` with `{ source: "places", ids: ["P…","P…"], kinds: ["bar","bar"] }` in `getPoolCards` order.
- "snapshot: zero round-1 matches waits for round 2": curated group of 3, all finished round 1, no round-1 match, one round-2 seat unfinished → `"not_final"`; after it finishes (round-2 likes creating a match) → `"recorded"` with that match.
- "snapshot: zero matches records an empty list": all finished both rounds, nothing in common → `record` with `ids: []`.
- "snapshot: an expired session records nothing" → `"gone"`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/flows/plan-seat.test.ts` passes; `npm test` passes
- [ ] One commit on the feature branch: `T04: Seat status and final matches flows`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The real db wiring and `after()` scheduling (T05). Any change to `loadSessionView`.

## Notes / blocked reason
No files outside the list. `stateFor` and the deps types are exactly as designed; `finalMatches` uses the first participant (creator) as the caller so likes load once all have finished.
