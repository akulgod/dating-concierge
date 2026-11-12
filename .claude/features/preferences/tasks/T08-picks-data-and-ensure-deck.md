# T08: Picks data layer and ensureDeck flow

Feature: preferences
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T03, T04, T06
Parallel group: D (may run alongside T07)
Covers: AT5 (deck built once both are ready), AT31 (concurrent builds → one deck), AT32 (build repaired on a later call)

## Goal
This task adds three things:
- a server-only data layer for `picks`, the active catalogue and the deck write;
- a dependency-injected, unit-tested `ensureDeck` flow that builds the deck exactly once, and only when both people's picks are ready;
- a `server-only` wrapper `ensureSessionDeck(sessionId)` that never throws.

## Context to read first
- `CLAUDE.md`
- `.claude/features/preferences/spec.md`: R11, R14, R25 (claim before call), *Notes for planning* "Cost guard under concurrency"
- `src/lib/db/client.ts`, `src/lib/db/sessions.ts` (`getParticipantsAndCaller`, row mapping style), `src/lib/db/swipes.ts` (upsert `ignoreDuplicates`, `.is(…, null)`)
- `src/lib/database.types.ts` (the `picks` table from T03)
- `src/lib/core/select-deck.ts` (T06), `src/lib/core/log-event.ts` (T04)

## Design (copied from plan.md)
`src/lib/db/catalogue.ts` (`server-only`):
```ts
export type CatalogueActivity = { id: string; slug: string; title: string; category: string; blurb: string; position: number; active: boolean };
export async function listActiveCatalogue(): Promise<CatalogueActivity[]>; // select those columns, .eq("active", true).order("position")
```
`src/lib/db/picks.ts` (`server-only`). All functions throw on a DB error, like the existing db modules.
```ts
/** Ids (of the given participants) that have a picks row. Ids only: never categories or matches. */
export async function getSubmittedParticipantIds(participantIds: string[]): Promise<Set<string>>;   // select("participant_id").in(...); [] → empty Set without a query
/** First submission wins: insert … on conflict do nothing. matched_ids = null while the text step runs (pending), [] when there is no text. */
export async function claimPicks(participantId: string, categories: string[], pending: boolean): Promise<"claimed" | "exists">;
  // .upsert({ participant_id, categories, matched_ids: pending ? null : [] }, { onConflict: "participant_id", ignoreDuplicates: true }).select("participant_id") → rows.length === 1 ? "claimed" : "exists"
export async function fillMatchedIds(participantId: string, matchedIds: string[]): Promise<void>;  // update matched_ids .eq(participant_id).is("matched_ids", null)
/** Per-person picks. Only ensureDeck may call this; its output must never reach a component. */
export async function getPicksForBuild(participantIds: string[]): Promise<StoredPick[]>; // maps created_at → Date
export async function resolveStalePick(participantId: string): Promise<void>;              // update matched_ids = [] .is("matched_ids", null)
export async function getSessionDeck(sessionId: string): Promise<string[] | null>;
export async function setDeckIfUnset(sessionId: string, deck: string[]): Promise<"set" | "already_set">; // update({deck}).eq(id).is("deck", null).select("id") → 1 row = "set"
```
`src/lib/flows/ensure-deck.ts`: **no** `server-only`, no db imports; deps are injected.
```ts
export const PICK_STALE_MS = 30_000;
export type StoredPick = { participantId: string; categories: string[]; matchedIds: string[] | null; createdAt: Date };
export type EnsureDeckDeps = {
  getDeck(sessionId: string): Promise<string[] | null>;
  getPicks(participantIds: string[]): Promise<StoredPick[]>;
  resolveStalePick(participantId: string): Promise<void>;
  listActiveCatalogue(): Promise<DeckCandidate[]>;
  setDeckIfUnset(sessionId: string, deck: string[]): Promise<"set" | "already_set">;
  log(event: LogEvent): void;
};
export type EnsureDeckInput = { sessionId: string; creatorId: string; guestId: string | null; now: Date };
export type EnsureDeckResult = "built" | "already_built" | "not_ready" | "no_activities";
export async function ensureDeck(deps: EnsureDeckDeps, input: EnsureDeckInput): Promise<EnsureDeckResult>;
```
1. `guestId === null` → `not_ready` (no dependency called).
2. `getDeck(sessionId)` non-null → `already_built`.
3. `getPicks([creatorId, guestId])`; if either participant's pick is missing → `not_ready`.
4. For each pick with `matchedIds === null`:
   - if `now.getTime() - createdAt.getTime() >= PICK_STALE_MS`, `await resolveStalePick(id)`, `log("deck_stale_pick_resolved")` and use `[]`;
   - else → `not_ready`. The deck is never built from a pick whose text step may still be running.
5. `catalogue = await listActiveCatalogue()`; if it's empty, `log("deck_no_active")` → `no_activities` (nothing written).
6. `deck = selectDeck(catalogue, { categories: c.categories, matchedIds: c.matchedIds ?? [] }, { …guest }, sessionId)`.
7. `setDeckIfUnset(sessionId, deck)`: `"set"` → `built`; `"already_set"` → `already_built`.

Errors thrown by deps propagate (the wrapper handles them).

`src/lib/ensure-session-deck.ts` (`server-only`):
```ts
export async function ensureSessionDeck(sessionId: string): Promise<void>;
```
- Load participants with `getParticipantsAndCaller(sessionId, null)` (`src/lib/db/sessions.ts`); creator = role `creator`, guest = role `guest` or null.
- Call `ensureDeck` with the real db functions, `log: logEvent` and `now: new Date()`.
- Wrap everything in try/catch: on any error, `logEvent("deck_build_failed")` and return. **Never** log the error object. Never throws.

## Files
- Create: `src/lib/db/catalogue.ts`, `src/lib/db/picks.ts`, `src/lib/flows/ensure-deck.ts`, `src/lib/flows/ensure-deck.test.ts`, `src/lib/ensure-session-deck.ts`

## Steps
1. Write `ensure-deck.test.ts` (below) and watch it fail.
2. Implement `ensure-deck.ts`, then the db modules, then the wrapper.
3. `npx vitest run src/lib/flows/ensure-deck.test.ts`, `npm test`, `npm run check`.

## Tests
`src/lib/flows/ensure-deck.test.ts`. Build a **fake store** in the test:
- `deck: string[] | null`, `picks: Map<string, StoredPick>`, `writes: number`;
- `setDeckIfUnset` writes only while `deck === null` (and increments `writes` only then);
- every method `await Promise.resolve()` first, to interleave concurrent calls;
- `log` pushes into an array.

The catalogue is `CATALOGUE` from `@/lib/core/catalogue.fixture`. `NOW = new Date("2026-11-12T12:00:00Z")`.
- "not ready without a guest" → `not_ready`; `getPicks` not called.
- "not ready until both have submitted" (only the creator's pick) → `not_ready`; deck still null.
- "AT5: builds once both are ready":
  - both picks with `matchedIds: []` → `built`;
  - `deck` has 5 ids, all in the catalogue;
  - equals `selectDeck(CATALOGUE, …, sessionId)`.
- "already built → already_built, no write" (deck preset) → `writes === 0`.
- "AT31: two concurrent calls write exactly one deck": `Promise.all([ensureDeck(d, in), ensureDeck(d, in)])` → the results as a multiset are `{built, already_built}`; `writes === 1`.
- "AT31b: concurrent calls agree on the deck": run once with a fresh store, then compare against the store after the concurrent run → identical deck (the seed is the session id).
- "AT32: repairs after an earlier failed build": a store whose first `setDeckIfUnset` call throws. The first `ensureDeck` rejects; the second resolves `built`, with the deck set.
- "pending pick younger than 30 s → not_ready, untouched": the guest has `matchedIds: null, createdAt: NOW - 29_999 ms` → `not_ready`; `resolveStalePick` not called; deck null.
- "stale pending pick (≥ 30 s) is resolved as no matches, then the deck builds": the guest is pending at `NOW - 30_000` → `built`; `resolveStalePick` called once with the guest id; the log contains `deck_stale_pick_resolved`.
- "matched ids count as interests": creator `{ categories: [food-drink, culture, chill], matchedIds: [id-bowling, id-karaoke] }`, guest `{active, entertainment, outdoors}` → the deck contains both ids.
- "no active activities → no_activities, nothing written, logs deck_no_active".
- "never logs anything but fixed events": every logged value is one of the `LogEvent` strings used above.

The db functions are thin. Their SQL semantics are proven by T03's pgTAP: on-conflict-do-nothing inserts nothing, `where deck is null` sets once, `where matched_ids is null` fills once. They are exercised end-to-end by the manual checks in T12 and T13. `StoredPick` is imported by `db/picks.ts` from `@/lib/flows/ensure-deck` (type-only import).

## Done when
- [ ] `npx vitest run src/lib/flows/ensure-deck.test.ts` passes
- [ ] `npm test` and `npm run check` pass
- [ ] One commit on the feature branch: `T08: Picks data layer and ensureDeck flow`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Calling `ensureSessionDeck` from anywhere (T10, T12).
- `resolveView`, `session-view.ts` (T09/T12), `createSession` (T13).

## Notes / blocked reason
