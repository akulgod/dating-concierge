# T09: Start, getting-ready and round-2 screens

Feature: async-swipe
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T07
Covers: AT1 (copy), AT6 (round-2 line), AT35 (manual), AT36 (copy part, these files)

## Goal
The start screen says "Start" (legacy: "Start swiping") with the new sub-line, `waiting_picks` is the "Getting your cards ready…" screen, and round-2 swipes show "No match yet. Here are a few more ideas."

## Context to read first
- `CLAUDE.md` (Design system: tokens only, components have no `className`, the caller owns every string; views live in their own files)
- `.claude/features/async-swipe/spec.md` (*Proposed copy*; R1, R4, R9, R20)
- `src/app/s/[code]/views/share.tsx`, `share-controls.tsx` (the `startLabel` prop), `waiting-picks.tsx`, `swipe.tsx`, `ui.tsx` (`ScreenHeader`)
- `src/app/s/[code]/page.tsx` (after T07)
- `src/app/s/[code]/views/swipe-privacy.test.ts` (bans `participants|otherId|finishedAt|guestJoined|…` in `swipe.tsx`; pins the `SwipeView` line)
- `src/app/design-system-scan.test.ts` (runs over every file you touch)

## Design (copied from plan.md)
| Screen | File | Content |
|--------|------|---------|
| Start (`share`) | `views/share.tsx` | `ShareView({ code, sharedDeck }: { code: string; sharedDeck: boolean })`: `ScreenHeader` emoji `💌`, title "Send this to the person you're deciding with.", subtitle "Or start now. They can join whenever."; `<ShareControls code={code} startLabel={sharedDeck ? "Start swiping" : "Start"} />` (Start link stays `?swipe=1`). Keep `data-view="share"`. |
| Getting ready (`waiting_picks`) | `views/waiting-picks.tsx` | `WaitingPicksView()` with **no props**: wrapper `data-view="waiting_picks"`, `ScreenHeader` emoji `⏳` title "Getting your cards ready…", `<RefreshPoller />`. No share controls, nothing about the other person (R4). |
| Swipe | `views/swipe.tsx` | new prop `round: 1 \| 2`. When `round === 2`, render `<p className="text-body text-ink-muted">No match yet. Here are a few more ideas.</p>` above the deck (also above `FinishSwiping`). No other round text. `swipe-deck.tsx` is not touched. |

Page (`src/app/s/[code]/page.tsx`):
- `case "share": return <ShareView code={code} sharedDeck={state.session.deck !== null} />;`
- `case "waiting_picks": return <WaitingPicksView />;`
- swipe line exactly: `<SwipeView code={code} cards={cards} total={state.cards.length} startIndex={startIndex} round={state.round} />`

Brand voice: one emoji leading the heading, none in sentences or buttons.

## Files
- Modify: `src/app/s/[code]/views/share.tsx`, `waiting-picks.tsx`, `swipe.tsx`
- Modify: `src/app/s/[code]/page.tsx`
- Modify: `src/app/s/[code]/views/swipe-privacy.test.ts` (pinned line)
- Create: `src/app/s/[code]/views/async-swipe-copy.test.ts`

## Steps
1. Write `async-swipe-copy.test.ts` cases below and update the pinned line; see them fail.
2. Change the three views and the page; green.
3. `npm run build`.

## Tests
File `src/app/s/[code]/views/async-swipe-copy.test.ts` (read sources with `readFileSync(new URL("./<file>", import.meta.url), "utf8")`, as `picks-copy.test.ts` does):
- **"AT1: the start screen says Start, legacy keeps Start swiping"**: `share.tsx` contains `"Send this to the person you're deciding with."`, `"Or start now. They can join whenever."`, `"Start swiping"` and `: "Start"`; it no longer contains `"Pick what you're into"`.
- **"R4: getting ready screen"**: `waiting-picks.tsx` contains `"Getting your cards ready…"` and `<RefreshPoller`; it does not match `/ShareControls|guestJoined|other person|participants/`; its exported function takes no props (`/export function WaitingPicksView\(\)/`).
- **"AT6: round-2 line"**: `swipe.tsx` contains `"No match yet. Here are a few more ideas."` exactly once and `round === 2`.
- **"R9: no other round text"**: `swipe.tsx` doesn't match `/round 2|second round|their|swap/i` outside the import lines (strip lines starting with `import`).
- `swipe-privacy.test.ts` pinned line: `<SwipeView code={code} cards={cards} total={state.cards.length} startIndex={startIndex} round={state.round} />`.

Manual (flag for the PR):
- **AT35 / M9**: a. Both browsers pick the same chips and type the same word (so their decks overlap). Browser 1 (creator) swipes round 1, liking everything. Browser 2 (guest) swipes round 1 and likes its last card, which is in both decks. Expect "It's a match!" on that last card; tap "Keep going" → results (round 1 had a match). b. Repeat with browser 1 still mid-deck when browser 2 likes its last card (a card browser 1 already liked) → "Keep going" → the done screen. c. New session with different chips per browser: browser 1 likes every round-1 card, browser 2 passes every round-1 card → no round-1 match → both get round 2. Browser 2's round-2 cards were all liked by browser 1, so liking its last round-2 card shows the pop-up; "Keep going" → the done screen while browser 1 is still in round 2, or results once browser 1 has finished round 2. Never a stale card or an empty deck.
- **M1** (plan.md) for the start screen and Start → picks.

## Done when
- [ ] `npx vitest run src/app/s/[code]/views/` passes
- [ ] `npm run check`, `npm test` and `npm run build` pass
- [ ] One commit on the feature branch: `T09: start, getting-ready and round-2 screens`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The done screen, nudge and results nudge (T10).
- `share-controls.tsx` behaviour (unchanged), `swipe-deck.tsx` (unchanged).

## Notes / blocked reason
