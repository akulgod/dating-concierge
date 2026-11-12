# T12: Deck-less session wiring: repair, waiting-for-picks view

Feature: preferences
Status: done
Model: sonnet
Depends on: T09, T11
Parallel group: H (sequential)
Covers: AT4 (copy), AT30 (copy), AT32 (repair on load or poll), R9, R10, R14; prepares AT5

## Goal
The app handles sessions whose deck is `null` end-to-end:
- `SessionRow.deck` is nullable (T03's guard is removed);
- `loadSessionView` repairs a missing deck once both picks exist;
- `page.tsx` renders `picks` and `waiting_picks`;
- swipe and results code reads the deck from the non-null `state.deck`.

New sessions still get a deck at creation until T13, so nothing user-visible changes yet.

## Context to read first
- `CLAUDE.md` (*Next 16 gotchas*: views stream in; Activity-hidden pages and polling cleanup)
- `src/lib/db/sessions.ts` (T03's temporary guard), `src/lib/session-view.ts` (T09), `src/app/s/[code]/page.tsx`, `src/app/s/[code]/actions.ts`
- `src/app/s/[code]/views/waiting.tsx`, `refresh-poller.tsx`, `share-controls.tsx`, `picks.tsx` (T11)
- `src/lib/ensure-session-deck.ts`, `src/lib/db/picks.ts` (T08)

## Design (copied from plan.md)
`src/lib/db/sessions.ts`:
- `SessionRow = { id: string; code: string; deck: string[] | null; expiresAt: Date }`.
- Remove the T03 guard and map `deck: data.deck`.

`src/lib/session-view.ts` (`loadSessionView`):
1. Load the session, participants and caller, and `submitted = await getSubmittedParticipantIds(...)`, as T09 left it.
2. **Repair (R14):** if all of these hold:
   - `session.deck === null`;
   - `new Date() < session.expiresAt`;
   - `participants.length === 2`;
   - `submitted.size === 2`;

   then `await ensureSessionDeck(session.id)` (never throws), then re-read the session with `getSessionByCode(code)`. If the re-read returns null, return not_found.
3. `const deck = session.deck ?? []`. Compute `callerSwipeCount`, `remaining` and the `deckIds` set from `deck`, so a visitor or caller without a deck gets `remaining = []` and count 0.
4. Pass `deckBuilt: session.deck !== null` (from T09).
5. Add `deck: string[]` to the non-`not_found` `SessionView` variant. Doc: "The session's deck, or [] while it isn't built (views other than swipe, waiting and results)."

`src/app/s/[code]/page.tsx`:
- Use `state.deck` instead of `state.session.deck` (swipe: `total = state.deck.length`, `startIndex = state.deck.length - state.remaining.length`; results: `computeResults(state.deck, …)`).
- New cases:
  - `case "picks": return <PicksView code={code} />;`
  - `case "waiting_picks": return <WaitingPicksView code={code} guestJoined={state.participants.some((p) => p.role === "guest")} />;`

`src/app/s/[code]/actions.ts`: in `recordSwipe` and `finishSwiping`, replace `state.session.deck` with `state.deck`. Their existing `state.view !== "swipe"` check already rejects deck-less sessions (R10, AT28).

`src/app/s/[code]/views/waiting-picks.tsx`:
```tsx
export function WaitingPicksView({ code, guestJoined }: { code: string; guestJoined: boolean })
```
- Wrapper `<div className="flex w-full flex-col items-center gap-6" data-view="waiting_picks">`, `<Emoji>⏳</Emoji>`.
- `!guestJoined`: `h1` "Nice. Now send this to the person you're deciding with." + `<ShareControls code={code} showStart={false} />`.
- `guestJoined`: `h1` "Nice. Waiting for the other person to pick…".
- Always `<RefreshPoller />` (3 s; turns into the first card within 5 s of the deck being built, R9).
- It shows nothing about the other person's chips or text (R17, AT30).

## Files
- Create: `src/app/s/[code]/views/waiting-picks.tsx`
- Modify: `src/lib/db/sessions.ts`, `src/lib/session-view.ts`, `src/app/s/[code]/page.tsx`, `src/app/s/[code]/actions.ts`

## Steps
1. Make `SessionRow.deck` nullable and let the type errors guide the `state.deck` changes.
2. Add the repair and the `deck` field in `loadSessionView`.
3. Add the view and the page cases.
4. `npm test`, `npm run check`, `npm run build`, then the manual checks below with local Supabase.

## Tests
All existing unit tests must stay green. The rules here are covered by `view.test.ts` (T09) and `ensure-deck.test.ts` (T08). This task's checks are **manual** (list them in the PR). Set up with psql against local Supabase, using the CLAUDE.md recipe: insert a session with `deck` null, a creator with a known token, and set the cookie `p_<sessionId>` in the browser.
1. **AT4a (copy):** creator with a `picks` row, no guest. Open `/s/<code>`: ⏳, "Nice. Now send this to the person you're deciding with.", the share link and Copy link, and no "Pick what you're into" button.
2. **AT4b / AT30 (copy):** add a guest participant without picks. The creator's screen (within 3 s, without a reload) reads "Nice. Waiting for the other person to pick…" with no share link, and nothing about chips.
3. **AT32 (repair):** insert the guest's `picks` row directly with psql (`matched_ids '{}'`), leaving `sessions.deck` null to simulate a failed build. Within 3 s the creator's waiting screen turns into "1 of 5" without a reload, and `select cardinality(deck) from sessions where id = …` returns 5. Reloading again does not change the deck (`select deck` is identical before and after).
4. **Stale pending:** repeat 3, but with the guest's `matched_ids` null and `created_at = now() - interval '1 minute'`. The deck still builds; the server log shows `[preferences] deck_stale_pick_resolved`.
5. **Picks routing:** a creator without picks on a deck-less session: `/s/<code>` shows the share screen with "Pick what you're into"; tapping it shows the picks screen (T11).
6. **Legacy unchanged:** a session created by the current `createSession` (with a deck) still goes share → swipe 1 of 25 → waiting → results as before.

## Done when
- [ ] `npm test`, `npm run check` and `npm run build` pass
- [ ] `grep -n "session.deck" src/app` finds no remaining uses (all through `state.deck`)
- [ ] Manual checks 1–6 done locally (in a cloud session: listed in the PR for the user), results noted below
- [ ] One commit on the feature branch: `T12: Deck-less session wiring: repair, waiting-for-picks view`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `createSession` (T13). Changes to `resolveView` rules (T09). Any new polling mechanism.

## Notes / blocked reason
Implemented as designed. `npm run check`, `npm test`, `npm run build` pass. The `grep "session.deck" src/app` only matches the `ensureSessionDeck` import (regex dot), no real uses remain.
Manual checks 1-6 NOT run (cloud session, no UI/local Supabase): listed for the user to verify.
