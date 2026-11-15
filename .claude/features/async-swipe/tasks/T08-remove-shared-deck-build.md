# T08: Remove the shared-deck build code

Feature: async-swipe
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T07
Covers: none new (cleanup; keeps AT21–AT23 on the new code only)

## Goal
The two-person deck builder and its plumbing, dead since T07, are gone. Legacy sessions still work because they never build anything: their deck is `sessions.deck`.

## Context to read first
- `CLAUDE.md`
- `.claude/features/async-swipe/plan.md` (Design summary; P1 legacy rule; P8 expand/contract)

## Design (copied from plan.md)
Delete (after confirming with `grep` that nothing outside these files imports them):
- `src/lib/ensure-session-deck.ts`
- `src/lib/flows/ensure-deck.ts` and `src/lib/flows/ensure-deck.test.ts`
- `selectSharedDeck` in `src/lib/core/select-deck.ts` and the `"selectSharedDeck (legacy, removed in T08)"` describe block in `select-deck.test.ts` (keep `shuffle` if `selectDeck` uses it)
- In `src/lib/db/picks.ts`: `getSubmittedParticipantIds`, `getPicksForBuild`, `getSessionDeck`, `setDeckIfUnset` (and the `StoredPick` import). Keep `claimPicks`, `fillMatchedIds`, `resolveStalePick`, `getPickDecks`, `getPickForBuild`, `setParticipantDeckIfUnset`.
- Update the top comment of `select-deck.ts` to "Builds one participant's deck from their own picks (async-swipe R5, R6)."
- Update the top comment of `src/lib/core/view.ts` if it still mentions "both have submitted picks".

## Files
- Delete: `src/lib/ensure-session-deck.ts`, `src/lib/flows/ensure-deck.ts`, `src/lib/flows/ensure-deck.test.ts`
- Modify: `src/lib/core/select-deck.ts`, `src/lib/core/select-deck.test.ts`, `src/lib/db/picks.ts` (and the comment in `src/lib/core/view.ts` if needed)

## Steps
1. `grep -rn "ensureSessionDeck\|selectSharedDeck\|getSubmittedParticipantIds\|getPicksForBuild\|getSessionDeck\|setDeckIfUnset\|flows/ensure-deck" src scripts` → only the files listed above.
2. Delete and edit.
3. Re-run the grep: no hits (except `setDeckIfUnset` as the dep name inside `flows/build-participant-deck.ts` and its wrapper, which stays).

## Tests
- No new tests. Every remaining test must still pass: `select-deck.test.ts` "selectDeck (per person)", `build-participant-deck.test.ts`, `submit-picks.test.ts`, `record-swipe.test.ts`, `session-state.test.ts`, `view.test.ts`.

## Done when
- [ ] The grep in step 3 shows only the allowed hits
- [ ] `npm run check`, `npm test` and `npm run build` pass
- [ ] One commit on the feature branch: `T08: remove the shared-deck build code`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Removing `sessions.deck` or any schema (it is the legacy marker).
- Any behaviour change.

## Notes / blocked reason
