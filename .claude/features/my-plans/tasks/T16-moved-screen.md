# T16: Moved screen and own-seat notice

Feature: my-plans
Status: done
Model: sonnet
Depends on: T03, T05, T14, T15
Covers: AT8, AT20 (notice), AT32 (moved only for that browser), AT38, AT41, AT42, AT43, AT44

## Goal
The session link shows the moved screen to a browser whose cookie matches only a replaced secret (checked only when no current seat matched), and shows "This browser already has its own place in this plan." to a participant arriving with `?seat=own`.

## Context to read first
- `CLAUDE.md` (`loadSessionView` is the shared gate; `/s/[code]/page.tsx` only switches on the view; views live in their own files; "The view streams in after the first HTML")
- `src/lib/session-view.ts`, `src/lib/db/sessions.ts`, `src/app/s/[code]/page.tsx`, `src/app/s/[code]/views/join.tsx` (occasion markup to copy), `views/ui.tsx`
- `src/lib/core/view.ts` (T15 `callerMoved`, `moved`), `src/lib/core/plan-handoff.ts` (`OWN_SEAT_PARAM`, `OWN_SEAT_VALUE`)
- `src/app/accounts-separation.test.ts` (no "account" under `src/app/s`)

## Design (copied from plan.md)
- `src/lib/db/sessions.ts`: `isMovedToken(sessionId: string, tokenHash: string): Promise<boolean>`: `moved_tokens` `select("session_id").eq("session_id", sessionId).eq("token_hash", tokenHash).maybeSingle()`; error → throw. The hash never leaves this module except as this boolean.
- `src/lib/session-view.ts`: compute `now` before the marker check, then
  `const callerMoved = caller === null && tokenHash !== null && now < session.expiresAt ? await isMovedToken(session.id, tokenHash) : false;`
  and pass `callerMoved` in the `SessionStateInput` (`base`). No marker query for a current participant, for a browser without a cookie, or for an expired session. The returned `SessionView` for `moved` has `caller: null` and the usual fields (`cards: []`, `progress: null`, `results: null`).
- `src/app/s/[code]/views/moved.tsx`:
  ```tsx
  export function MovedView({ occasion }: { occasion: { emoji: string; label: string } | null }) // the occasion <p> exactly as JoinView renders it, then
  // <ScreenHeader title="This plan is now open on another phone or browser." />
  // <PrimaryLink href="/" prefetch={false}>Start a plan</PrimaryLink>
  export function OwnSeatNotice() // <p role="status" className="text-body text-ink-muted">This browser already has its own place in this plan.</p>
  ```
  Nothing else: no join form, share controls, Save button, summary line, area, day, time, status, counts, poller, results or place cards. It never says "account", "sign in" or "My Plans".
- `src/app/s/[code]/page.tsx`:
  - Read `const { swipe, seat } = await searchParams;`.
  - Add `case "moved": return <MovedView occasion={state.session.setup ? occasionInfo(state.session.setup.occasion) : null} />;` — the same props whatever the group size or how many joined, so full and open sessions render identically.
  - Own-seat notice: move the existing `switch` into an inner `async function renderView(): Promise<ReactNode>` inside `SessionScreen` (or an equivalent helper; behaviour of every case unchanged), then `return <>{ownSeat && <OwnSeatNotice />}{await renderView()}</>` where `ownSeat = seat === OWN_SEAT_VALUE && state.view !== "not_found" && state.caller !== null`. The notice never shows to visitors, moved browsers or dead ends.

## Files
- Create: `src/app/s/[code]/views/moved.tsx`, `src/app/s/[code]/views/moved-copy.test.ts`
- Modify: `src/lib/db/sessions.ts`, `src/lib/session-view.ts`, `src/app/s/[code]/page.tsx`

## Steps
1. Write `moved-copy.test.ts`; see it fail.
2. Implement; `npx vitest run src/app/s src/lib src/app/accounts-separation.test.ts`; `npm run check`; `npm run build`.
3. Manual checks M14–M17 and M19 need T17 and T18; list them in the PR. A quick local check now: with psql, insert a `moved_tokens` row for a session and set that hash's raw token as `p_<sessionId>` in a browser (CLAUDE.md "Manual testing without the UI") → the link shows the moved screen.

## Tests
`src/app/s/[code]/views/moved-copy.test.ts` (source reads; plain names):
- "the moved screen says only the line and Start a plan": `moved.tsx` contains `This plan is now open on another phone or browser.`, `Start a plan`, `href="/"`, `prefetch={false}`, the occasion markup `{occasion.emoji} {occasion.label}`, and `This browser already has its own place in this plan.`.
- "it shows nothing else": `moved.tsx` contains none of `joinSession`, `<form`, `ShareControls`, `SaveButton`, `SummaryLine`, `GroupProgress`, `RefreshPoller`, `NudgeButton`, `PlaceCard`, `Ideas around`; lower-cased none of `account`, `sign in`, `my plans`, `join`.
- "the page renders it with the occasion only": `page.tsx` contains `case "moved":` and `<MovedView occasion={` and passes no other prop to `MovedView`; it contains `OWN_SEAT_VALUE` and `state.caller !== null` in the notice condition.
- "the marker is read only for a browser with no current seat": `session-view.ts` contains `caller === null && tokenHash !== null` before `isMovedToken(`, and `isMovedToken(` appears once.
- "the marker lives in session code": `moved_tokens` appears in `src/lib/db/sessions.ts` and in no file under `src/app/account`, `src/lib/auth`, `src/lib/flows/my-plans*`, `src/lib/db/my-plans.ts`.
- Existing: `accounts-separation.test.ts`, `setup-summary.test.ts`, `group-copy.test.ts`, `places-copy.test.ts` pass.

Unit coverage of the rule is in T15; the existing `record-swipe.test.ts` case "a refused swipe" (view not `swipe` → `not_allowed`, nothing inserted, no match read) covers the swipe refusal, and `SwipeDeck` already refreshes on `not_allowed`.

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` and `npm run build` pass
- [ ] One commit on the feature branch: `T16: Moved screen and own-seat notice`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Creating markers (T17 via `redeem_seat_move`). Any change to join, picks, swipe, card or photo code (they already refuse a non-participant).

## Notes / blocked reason

Implemented as designed. `page.tsx` switch moved into an inner `renderView()` (indentation of the moved block left unchanged to keep the diff small). Manual M14-M17, M19 and the local psql check still need T17/T18 and a browser; list in the PR.
