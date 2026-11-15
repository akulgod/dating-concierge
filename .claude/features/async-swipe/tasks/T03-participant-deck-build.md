# T03: Per-participant deck build and picks wiring

Feature: async-swipe
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01, T02
Covers: AT2 (submit part), AT18 (flow part), AT21 (flow part), AT22 (flow part), AT23, AT36 (picks data never read back)

## Goal
Submitting picks builds the submitter's own deck into `picks.deck` at once, set once, from their picks alone (R3, R4). A new pure flow `buildParticipantDeck`, three db functions and a `server-only` wrapper `ensureParticipantDeck` exist, and `submitPicks` uses them.

## Context to read first
- `CLAUDE.md` (flows are DI and free of `server-only`; `logEvent` only; never log text)
- `.claude/features/async-swipe/spec.md` (R3, R4, AT21–AT23)
- `src/lib/flows/ensure-deck.ts` + `ensure-deck.test.ts` (the shared-deck flow you are copying the shape and test fakes from; leave both files in place — T08 deletes them)
- `src/lib/ensure-session-deck.ts` (wrapper pattern; leave in place — the old loader still calls it until T07)
- `src/lib/db/picks.ts` (existing query style)
- `src/lib/flows/submit-picks.ts` + `submit-picks.test.ts`
- `src/app/s/[code]/actions.ts` (`picksDeps`)
- `src/lib/core/select-deck.ts` (T02's `selectDeck(catalogue, interest, seed)`)

## Design (copied from plan.md)
**`src/lib/flows/build-participant-deck.ts`** (new):
```ts
export const PICK_STALE_MS = 30_000;
export type ParticipantPick = { categories: string[]; matchedIds: string[] | null; createdAt: Date; deck: string[] | null };
export type BuildDeckDeps = {
  getPick(participantId: string): Promise<ParticipantPick | null>;
  resolveStalePick(participantId: string): Promise<void>;
  listActiveCatalogue(): Promise<DeckCandidate[]>;
  setDeckIfUnset(participantId: string, deck: string[]): Promise<"set" | "already_set">;
  log(event: LogEvent): void;
};
export type BuildDeckResult = "built" | "already_built" | "not_ready" | "no_activities";
export async function buildParticipantDeck(deps: BuildDeckDeps, input: { participantId: string; now: Date }): Promise<BuildDeckResult>;
```
Steps: `getPick(participantId)`; null → `not_ready`; `pick.deck !== null` → `already_built`; `matchedIds === null` and `now - createdAt < PICK_STALE_MS` → `not_ready`; `>= PICK_STALE_MS` → `resolveStalePick(participantId)`, `log("deck_stale_pick_resolved")`, use `[]`; catalogue empty → `log("deck_no_active")`, `no_activities`; `deck = selectDeck(catalogue, { categories: pick.categories, matchedIds }, participantId)`; `setDeckIfUnset(participantId, deck)` → `"set"` ⇒ `built`, else `already_built`. Never reads another participant. No `server-only`, no db imports.

**`src/lib/db/picks.ts`** (add; keep the existing functions — T08 removes the unused ones):
- `getPickDecks(participantIds: string[]): Promise<Map<string, string[] | null>>` — `select participant_id, deck` only (never categories or matched ids); `[]` input → empty map. Doc comment: "Present key = submitted picks; value = their deck or null while not built."
- `getPickForBuild(participantId: string): Promise<ParticipantPick | null>` — `select categories, matched_ids, created_at, deck` for one participant (`maybeSingle`). Doc comment: "Only buildParticipantDeck may call this; its output must never reach a component."
- `setParticipantDeckIfUnset(participantId: string, deck: string[]): Promise<"set" | "already_set">` — `update picks set deck where participant_id = $1 and deck is null`, `.select("participant_id")`; one row ⇒ `set`.
- (existing `resolveStalePick` is reused unchanged.)

**`src/lib/ensure-participant-deck.ts`** (new, `import "server-only"`):
```ts
/** Builds this participant's deck if their picks are ready. Never throws; a failed build is repaired by a later load. */
export async function ensureParticipantDeck(participantId: string): Promise<void>
```
Wires `buildParticipantDeck` with `{ getPick: getPickForBuild, resolveStalePick, listActiveCatalogue, setDeckIfUnset: setParticipantDeckIfUnset, log: logEvent }` and `now: new Date()`; `catch { logEvent("deck_build_failed"); }`.

**`handlePicksSubmission`** (`src/lib/flows/submit-picks.ts`): `SubmitPicksDeps.ensureDeck(participantId: string): Promise<void>`; the final call becomes `await deps.ensureDeck(participantId)`. Nothing else changes (validation, claim, one LLM call, logging).

**`src/app/s/[code]/actions.ts`**: `picksDeps.ensureDeck = ensureParticipantDeck`; drop the `ensureSessionDeck` import from this file.

Interim note (plan P8): until T07 the page still uses the old loader, so the app on this branch is not functionally coherent for new sessions. Don't manual-test the flow; tests and check stay green.

## Files
- Create: `src/lib/flows/build-participant-deck.ts`, `src/lib/flows/build-participant-deck.test.ts`
- Create: `src/lib/ensure-participant-deck.ts`
- Modify: `src/lib/db/picks.ts`
- Modify: `src/lib/flows/submit-picks.ts`, `src/lib/flows/submit-picks.test.ts`
- Modify: `src/app/s/[code]/actions.ts` (two lines)

## Steps
1. Write `build-participant-deck.test.ts` (below), copying the in-memory store pattern from `ensure-deck.test.ts` but keyed by participant id; see it fail.
2. Implement the flow; green.
3. Update `submit-picks.test.ts` assertions (below) → fail → change the flow → green.
4. Add the db functions and the wrapper; wire `actions.ts`.

## Tests
File `src/lib/flows/build-participant-deck.test.ts` (catalogue = `CATALOGUE` from `src/lib/core/catalogue.fixture.ts`; `NOW = 2026-11-15T12:00:00Z`; store: `Map<participantId, ParticipantPick>`, `setDeckIfUnset` writes only when `deck === null`, counts `writes`, all deps `await Promise.resolve()` first so concurrency interleaves):
- **"no picks → not_ready, nothing written"**.
- **"AT2: builds from the participant's own picks"**: pick `["food-drink","culture","chill"]`, matched `[]` → `built`; stored deck length 5 and equals `selectDeck(CATALOGUE, { categories, matchedIds: [] }, "p1")`.
- **"already built → already_built, no write"**.
- **"AT23: five concurrent builds write exactly one deck"**: `Promise.all` of 5 calls for `p1` → exactly one `built`, `writes === 1`, all stored decks equal the solo result.
- **"AT18: the other participant's picks never matter"**: store also holds `p2`'s picks; for 10 different `p2` pick values (and absent), `p1`'s built deck is identical; `getPick` is only ever called with `"p1"`.
- **"seed is the participant id"**: two participants with identical picks → decks equal `selectDeck(…, "p1")` and `selectDeck(…, "p2")` respectively.
- **"AT22: pending pick younger than 30 s → not_ready, untouched"**: `matchedIds: null`, `createdAt = NOW - 29_999` → `not_ready`, `resolveStalePick` not called, deck null.
- **"stale pending pick (>= 30 s) → resolved as no matches, then built"**: `createdAt = NOW - 30_000` → `resolveStalePick("p1")` called once, logs `["deck_stale_pick_resolved"]`, `built`.
- **"AT21: repairs after a failed build"**: `setDeckIfUnset` throws on the first call → the first `buildParticipantDeck` rejects; a second call → `built`, deck stored.
- **"matched ids are included"**: matched `["id-bowling","id-karaoke"]` → both in the deck.
- **"no active activities → no_activities, logs deck_no_active, nothing written"**.
- **"never logs anything but fixed events"**: console spies (copy from `ensure-deck.test.ts`) record nothing; `log` only receives `LogEvent` values.

File `src/lib/flows/submit-picks.test.ts` (update existing, don't weaken):
- **"happy path with text"**: `f.calls.ensureDeck` now equals `[["p1"]]` (participant id, not `"s1"`).
- **New "ensureDeck gets the participant id, not the session id"**: both with and without text → `ensureDeck` called once with `"p1"`.
- Existing AT47 (5 concurrent → 1 LLM call; both participants → 2) stay as they are (AT23's LLM half).

## Done when
- [ ] `npx vitest run src/lib/flows/build-participant-deck.test.ts src/lib/flows/submit-picks.test.ts` passes
- [ ] `npm run check` and `npm test` pass
- [ ] One commit on the feature branch: `T03: per-participant deck build and picks wiring`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The loader's repair (T07) and anything in `src/lib/session-view.ts`.
- Deleting `ensure-session-deck.ts`, `flows/ensure-deck.ts`, `selectSharedDeck` or old db functions (T08).
- New log events.

## Notes / blocked reason
