# T15: Curated deck takes the mix-ins

Feature: group-profiles
Status: todo
Model: sonnet
Depends on: T11, T12
Covers: AT27, AT28 (curated erase through the new write), AT35 (decks without sets unchanged)

## Goal
The creator's curated deck draws from the union of their own chips and every mix-in set's chips (mapped to catalogue categories as today). The deck is written by `set_participant_deck`, which erases the sets in the same transaction unless a place pool is pending.

## Context to read first
- `CLAUDE.md` ("`loadSessionView` may write: it builds the caller's missing deck idempotently"; flows free of db imports)
- `src/lib/flows/build-participant-deck.ts` + `build-participant-deck.test.ts`, `src/lib/ensure-participant-deck.ts`
- `src/lib/db/picks.ts` (`getPickForBuild`, `setParticipantDeckIfUnset`), `src/lib/core/places.ts` (`toCatalogueCategories`), `src/lib/core/mix-in.ts` (`storedMixIns`, `mixInChips`; T12)
- `supabase/migrations/20261128110000_session_mix_in.sql` (`set_participant_deck`; T11)

## Design (copied from plan.md)
- `ParticipantPick` gains `mixIns: string[][]`.
- `buildParticipantDeck`: `selectDeck(catalogue, { categories: toCatalogueCategories(mixInChips(pick.categories, pick.mixIns)), matchedIds }, participantId)`. `matchedIds` stays the creator's own (free text isn't widened). Nothing else changes.
- `getPickForBuild(participantId)`: after reading the pick, if it exists, read the participant's session's `mix_in` with
  ```ts
  db().from("participants").select("session_id").eq("id", participantId).maybeSingle()
  ```
  then `db().from("sessions").select("mix_in").eq("id", sessionId).maybeSingle()`, and return `mixIns: storedMixIns(row?.mix_in ?? null)`. An error throws a fixed `new Error("getPickForBuild failed")` (no PostgrestError).
- `setParticipantDeckIfUnset(participantId, deck)`: `const { data, error } = await db().rpc("set_participant_deck", { p_participant_id: participantId, p_deck: deck }); if (error) throw new Error("setParticipantDeckIfUnset failed"); return data === true ? "set" : "already_set";`
- The header comment of `build-participant-deck.ts` becomes: "Builds one participant's deck from their own picks, plus any unnamed interest sets a solo session carries, exactly once."

## Files
- Modify: `src/lib/flows/build-participant-deck.ts`, `src/lib/flows/build-participant-deck.test.ts`, `src/lib/db/picks.ts`

## Steps
1. Update the test fakes so every `ParticipantPick` has `mixIns: []` (this doesn't weaken anything), then add the new cases; see them fail.
2. Implement; `npx vitest run src/lib/flows/build-participant-deck.test.ts src/lib/core/select-deck.test.ts`; `npm run check`.
3. With the local DB: `npm run db:test` (T11's tests cover the function). Optionally run M13 for a curated session.

## Tests
`src/lib/flows/build-participant-deck.test.ts` (uses `catalogue.fixture.ts` as the existing cases do):
- "AT27 mix-ins widen the curated categories": a pick with `categories: ["eat"]`, `matchedIds: []`, `mixIns: [["museums"]]` builds a deck equal to `selectDeck(catalogue, { categories: ["food-drink","culture"], matchedIds: [] }, participantId)`. Every deck card's category is `food-drink` or `culture` when the fixture has ≥ 5 such cards (assert that precondition in the test).
- "realistic picks plus a set": `categories: ["eat","drinks","coffee"]`, `mixIns: [["parks"],["games"]]` → the categories passed equal `toCatalogueCategories(["eat","drinks","coffee","parks","games"])`.
- "free text stays the creator's own": with `matchedIds: [id1]` and a set, the deck equals `selectDeck` with the same `matchedIds: [id1]` and the union categories (the sets add no matched ids).
- "AT35 no mix-ins: same deck as before": `mixIns: []` gives exactly `selectDeck(catalogue, { categories: toCatalogueCategories(pick.categories), matchedIds }, participantId)`, the pre-change result.
- Every existing case passes with `mixIns: []` added to its fakes.

Manual (for the PR): M13 (curated). Create a Plan for friends session with no Google key and submit picks. `select mix_in from sessions where code = '<code>'` is null, and `picks.deck` is set.

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` and `npm run db:test` pass
- [ ] One commit on `feat/group-profiles-plan`: `T15: Curated deck takes the mix-ins`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The pool build (T16). Any change to `loadSessionView`'s repair path (it calls the same flow).

## Notes / blocked reason
