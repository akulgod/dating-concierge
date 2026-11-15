# T07: loadSessionView, page and actions on the new state

Feature: async-swipe
Status: done
Model: sonnet
Depends on: T06
Covers: AT21 (repair), AT37 (catalogue order), AT40 (repair); makes M1–M11 possible

## Goal
`loadSessionView` fetches rows, repairs the caller's missing deck, reads both people's likes only once both finished round 1, and returns `deriveSessionState`'s verdict. The page and Server Actions use `round`, `cards` and `remaining`; results are computed over the union of both decks in catalogue order. After this task the async flow works end to end.

## Context to read first
- `CLAUDE.md` (Next 16 gotchas: `loadSessionView` may write; page and actions share one gate; cookies)
- `.claude/features/async-swipe/spec.md` (R4, R8, R11, R14, R22, A1)
- `src/lib/session-view.ts` (current loader, with T04's interim mapping)
- `src/lib/core/session-state.ts` (T05), `src/lib/core/rounds.ts` (T04)
- `src/lib/ensure-participant-deck.ts`, `src/lib/db/picks.ts` `getPickDecks` (T03)
- `src/lib/db/results.ts` (`getLikedIds`), `src/lib/db/swipes.ts` (`getDeckActivities`, `markFinished` from T06)
- `src/app/s/[code]/page.tsx`, `src/app/s/[code]/actions.ts` (T06's interim mapping)
- `src/app/s/[code]/views/swipe-privacy.test.ts` (pins the `SwipeView` line in the page)

## Design (copied from plan.md)
**`loadSessionView(code, { skipShare })`**:
1. Invalid code / unknown session → `not_found` (unchanged).
2. `tokenHash`, `{ participants, caller }` (unchanged query; rows include `round2FinishedAt`).
3. `pickDecks = session.deck === null ? await getPickDecks(participants.map((p) => p.id)) : new Map()`.
4. Repair (R4, R22): if `session.deck === null && caller && new Date() < session.expiresAt && pickDecks.has(caller.id) && pickDecks.get(caller.id) === null` → `await ensureParticipantDeck(caller.id)`, then re-read `pickDecks`. Only the caller's deck; never for visitors; never for shared-deck sessions.
5. `swipedIds = caller ? await getSwipedActivityIds(caller.id) : []`.
6. Build `base: Omit<SessionStateInput, "likes">` (`session: { expiresAt, sharedDeck: session.deck }`, `callerId: caller?.id ?? null`, `now: new Date()`); `likes = needsLikes(base) ? await getLikedIds([creatorId, guestId]) : null`.
7. `state = deriveSessionState({ ...base, likes })`; `state.view === "not_found"` → `not_found`.
```ts
export type SessionView =
  | { view: "not_found"; session: null; caller: null }
  | {
      view: Exclude<View, "not_found">;
      session: SessionRow;
      caller: ParticipantRow | null;
      /** 1 while the caller hasn't finished round 1, else 2. */
      round: 1 | 2;
      /** The caller's whole current-round card list; [] unless view is swipe. */
      cards: string[];
      /** cards the caller hasn't swiped, in order. */
      remaining: string[];
      /** The caller's swiped ids. Server-side only. */
      swipedIds: string[];
      /** Both participants. Server-side only: never pass to a client component. */
      participants: ParticipantRow[];
      /** Both decks. Server-side only: never pass to a client component. */
      decks: { creator: string[] | null; guest: string[] | null };
      /** Results only: the caller finished last (R17). */
      finishedLast: boolean;
    };
```
`deck` and `callerSwipeCount` are removed; remove T04's interim mapping and the `ensureSessionDeck` / `getSubmittedParticipantIds` imports. Update the doc comment: likes are read only when both have finished round 1.

**`src/lib/db/swipes.ts`**: add
```ts
/** Activities for these ids in catalogue order (A1). Retired activities are included. */
export async function getActivitiesInCatalogueOrder(ids: string[]): Promise<DeckActivity[]>
```
(`select id, title, category, emoji, blurb`, `.in("id", ids).order("position")`; `[]` → `[]`).

**`src/app/s/[code]/actions.ts`**:
- `swipeDeps.loadView`: `round: s.round`, `cards: s.cards`, `roundFinishedAt: caller ? (s.round === 1 ? caller.finishedAt : caller.round2FinishedAt) : null`; `not_found` → `{ view: "not_found", callerId: null, otherId: null, round: 1, cards: [], roundFinishedAt: null, swipedIds: [] }`. Remove the interim comment.
- `finishSwiping`: `if (!isComplete(state.cards, state.swipedIds)) return not_allowed`; `await markFinished(state.caller.id, state.round)`.

**`src/app/s/[code]/page.tsx`**:
- `swipe`: `const cards = await getDeckActivities(state.remaining); const startIndex = state.cards.length - state.remaining.length;` and exactly
  `<SwipeView code={code} cards={cards} total={state.cards.length} startIndex={startIndex} />`
- `results`: `const creator = state.participants.find((p) => p.role === "creator")!; const guest = …"guest"!`; `liked = await getLikedIds([creator.id, guest.id])`; `computeResults(unionDecks(state.decks.creator ?? [], state.decks.guest ?? []), liked.get(creator.id) ?? [], liked.get(guest.id) ?? [])`; fetch both lists with `getActivitiesInCatalogueOrder`. `ResultsView` props unchanged in this task.
- `waiting_picks`, `share`, `waiting`: unchanged in this task (T09/T10).

**`swipe-privacy.test.ts`**: the pinned string becomes `<SwipeView code={code} cards={cards} total={state.cards.length} startIndex={startIndex} />`.

## Files
- Modify: `src/lib/session-view.ts`
- Modify: `src/lib/db/swipes.ts`
- Modify: `src/app/s/[code]/actions.ts`
- Modify: `src/app/s/[code]/page.tsx`
- Modify: `src/app/s/[code]/views/swipe-privacy.test.ts` (pinned line only)

## Steps
1. Update the pinned line in `swipe-privacy.test.ts`; see it fail.
2. Rewrite the loader; update actions and page; green.
3. `npm run build` (Cache Components: the page must still read cookies only inside `<Suspense>`).
4. Smoke-test locally with two browsers (M1, M3 from plan.md) if you can run the dev server; otherwise note it in the commit body.

## Tests
- `src/app/s/[code]/views/swipe-privacy.test.ts` "AT12: the swipe screen gets only the caller's own cards" with the new pinned line (still proves `SwipeView` receives only the caller's remaining cards and counts).
- New case in the same file, **"AT14 (async-swipe): likes are loaded only behind needsLikes"**: read `src/lib/session-view.ts`; it contains `needsLikes(` and exactly one `getLikedIds(` call, and that call appears after `needsLikes(` on the same statement (`/needsLikes\([^)]*\)\s*\?\s*await getLikedIds\(/`).
- New case **"R25: the repair builds only the caller's deck"**: `session-view.ts` contains `ensureParticipantDeck(caller.id)` and no other `ensureParticipantDeck(` call.
- New case **"A1: results use catalogue order"**: `page.tsx` contains `getActivitiesInCatalogueOrder(` and `unionDecks(`, and the `results` branch no longer calls `getDeckActivities(`.
- Manual (listed in the PR; plan.md M1, M3, M5): after this task the flow is coherent; run M5 to prove the repair (AT21, AT40).

## Done when
- [ ] `npx vitest run src/app/s/[code]/views/swipe-privacy.test.ts` passes
- [ ] `npm run check`, `npm test` and `npm run build` pass
- [ ] `grep -rn "ensureSessionDeck\|getSubmittedParticipantIds" src/lib/session-view.ts src/app` returns nothing
- [ ] One commit on the feature branch: `T07: loadSessionView, page and actions on the new state`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Deleting the old shared-deck code (T08).
- New copy, the round-2 line, nudges, `ShareView`/`WaitingPicksView`/`WaitingView`/`ResultsView` props (T09, T10).

## Notes / blocked reason
Done. Interim mappings from T04/T06 removed; `finishSwiping` marks the caller's current round. Not smoke-tested with two browsers (no UI in this session); M1/M3/M5 left for manual verification.
