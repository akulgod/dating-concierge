# T16: Places chips, area lines and waiting-for-picks screen (UI)

Feature: real-places
Status: done
Model: sonnet
Depends on: T13 (submit works for places), T12 (`state.chipSet`, `state.area`), T16b; **precondition:** the refreshed design snapshot is committed (R41b) and T16b is done (token parity test green). If not, set `Status: blocked` ("waiting for design snapshot") and stop.
Parallel group: H (with T15 if it hasn't run; disjoint files)
Covers: AT3 (area line), AT8 (no area on dead ends, share/nudge), AT9 (chips UI), AT17, AT18 (UI), AT43; R6, R8, R13, R37

## Goal
The picks screen shows the places chip set (or the old set for pre-deploy sessions) and the "Ideas around …" sub-line. The start screen shows the area line. The new `waiting_pool` screen replaces the interim one, with share controls before the guest joins and the status line plus **Nudge them** after. The area reaches only these screens (and results in T18).

## Context to read first
- `CLAUDE.md` (Design system; views own their copy; `picks-copy.test.ts` reads `picks-form.tsx`)
- `.claude/features/real-places/spec.md`: R6, R8, R13, R37, *Proposed copy* (chips, area line, waiting), AT9, AT17, AT43
- `.claude/features/real-places/plan.md` → *UI* (Start, Picks, Waiting for picks rows)
- `src/app/s/[code]/page.tsx`, `views/picks.tsx`, `views/picks-form.tsx`, `views/share.tsx`, `views/waiting.tsx` (pattern to copy), `views/waiting-picks.tsx`, `views/nudge-button.tsx`, `views/share-controls.tsx`, `views/refresh-poller.tsx`
- `views/picks-copy.test.ts`, `views/async-swipe-copy.test.ts` (pinned lines: keep passing), `src/lib/core/nudge.ts`, `src/lib/core/places.ts` (T03 ids)

## Design (copied from plan.md)
- **`src/lib/core/nudge.ts`**: add `export const NUDGE_PICKED_MESSAGE = "I've picked, your turn:";`.
- **`views/picks-form.tsx`**:
  - `PicksForm({ code, chipSet }: { code: string; chipSet: ChipSet })`;
  - keep the existing `CHIPS` list (classic, unchanged strings and order) and add `PLACES_CHIPS_UI: readonly { id: PlacesChipId; emoji: string; label: string }[]` = 🍜 `eat` "Eat", 🍸 `drinks` "Drinks", ☕ `coffee` "Coffee", 🎳 `games` "Games", 🌳 `parks` "Parks", 🖼️ `museums` "Museums" (in that order);
  - the form renders `chipSet === "places" ? PLACES_CHIPS_UI : CHIPS`;
  - `selected` becomes `Set<string>`; everything else is unchanged (text box, helper, `maxLength={MAX_TEXT_LENGTH}`, "Pick N more", Continue).
- **`views/picks.tsx`**: `PicksView({ code, chipSet, area }: { code: string; chipSet: ChipSet; area: string | null })`; under the header, when `area` is set: `<p className="text-body text-ink-muted">Ideas around {area}</p>`; passes `chipSet` to `PicksForm`.
- **`views/share.tsx`**: `ShareView({ code, sharedDeck, area }: { …; area: string | null })` with the same area line under the header. Keep the existing strings exactly (`"Start swiping"`, `: "Start"`).
- **`views/waiting-pool.tsx`** (new): `WaitingPoolView({ code, guestJoined, area }: { code: string; guestJoined: boolean; area: string | null })`, wrapped in `<div className="flex w-full flex-col items-center gap-6" data-view="waiting_pool">`:
  - not joined:
    - `<ScreenHeader emoji="✅" title="Nice, you've picked. Now send this to the person you're deciding with." subtitle="Your cards appear once they've picked too. Come back to this link on this browser." />`;
    - the area line;
    - `<ShareControls code={code} showStart={false} />`;
    - `<RefreshPoller />`.
  - joined:
    - `<ScreenHeader emoji="✅" title="Nice, you've picked." subtitle="They haven't finished yet." />`;
    - `<p className="text-body text-ink-muted">Your cards appear once they've picked too. Come back to this link on this browser.</p>`;
    - the area line;
    - `<NudgeButton code={code} label="Nudge them" message={NUDGE_PICKED_MESSAGE} variant="primary" />`;
    - `<RefreshPoller />`.
  - No card, nothing about the other person's picks, progress or text.
- **`src/app/s/[code]/page.tsx`**:
  - `share` → `<ShareView code={code} sharedDeck={state.session.deck !== null} area={state.area} />`;
  - `picks` → `<PicksView code={code} chipSet={state.chipSet} area={state.area} />`;
  - `waiting_pool` → `<WaitingPoolView code={code} guestJoined={state.participants.some((p) => p.role === "guest")} area={state.area} />` (replacing the interim `WaitingPicksView` case);
  - every other case is unchanged: **no area** to join, full, expired, not_found, waiting_picks, swipe or waiting.

## Files
- Create: `src/app/s/[code]/views/waiting-pool.tsx`, `src/app/s/[code]/views/places-copy.test.ts`
- Modify: `src/app/s/[code]/views/picks-form.tsx`, `views/picks.tsx`, `views/share.tsx`, `src/app/s/[code]/page.tsx`, `src/lib/core/nudge.ts`, `views/picks-copy.test.ts`

## Steps
1. Confirm the snapshot precondition. Write the tests; see them fail.
2. Implement.
3. **Manual** (M4; `npm run dev`, local Supabase, two browsers; without a Google key, use psql to give a session an area and `pool_status 'pending'` as in T12 step 3a):
   1. The creator (no guest) on the start screen sees "Ideas around <area>".
   2. Start → picks shows Eat, Drinks, Coffee, Games, Parks, Museums with emojis, and "Ideas around <area>"; submit 3 → "Nice, you've picked. Now send this…", link, Copy link, no card.
   3. Browser 2 joins → within ~3 s browser 1 shows "Nice, you've picked.", "They haven't finished yet." and **Nudge them**. Tap it on desktop → the clipboard holds "I've picked, your turn: <link>".
   4. Browser 2's join screen (before joining) has no area text. View source to confirm.
   5. A classic session (psql, `chip_set` default) shows the old six chips.
4. `npm test`, `npm run check`, `npm run build`.

## Tests
`src/app/s/[code]/views/places-copy.test.ts` (source tests, read files like `async-swipe-copy.test.ts`):
- "AT17: waiting before the guest joins": `waiting-pool.tsx` contains the not-joined title and subtitle and `<ShareControls code={code} showStart={false} />`.
- "AT17: waiting after the guest joins": it contains `"Nice, you've picked."`, exactly one `They haven't finished yet.`, `label="Nudge them"`, `NUDGE_PICKED_MESSAGE` and `<RefreshPoller`.
- "AT17: depends only on code, guestJoined, area": the export signature is exactly `export function WaitingPoolView({ code, guestJoined, area }: { code: string; guestJoined: boolean; area: string | null })`, and the non-import lines don't match `/round|finishedAt|participants|swipe|count|deck|picks\b/i`.
- "AT8/R6: area only on four screens": in `page.tsx`, `area={state.area}` appears exactly 3 times (share, picks, waiting_pool; results adds a 4th in T18). Join, full, expired and not_found lines don't contain `area`. `dead-end.tsx` and `join.tsx` don't contain `area`.
- "AT8: no area in share or nudge text": `share-controls.tsx`, `nudge-button.tsx` and `src/lib/core/nudge.ts` don't contain `area`.
- "AT43: no attribution wording": across `src/app/s/[code]/` non-test files, no match for `/their picks|picked for you|because you|their deck|they chose/i`.
- "nudge message": `NUDGE_PICKED_MESSAGE === "I've picked, your turn:"`.

`views/picks-copy.test.ts` (keep all existing tests; add):
- "AT9: places chips in spec order": the labels `Eat, Drinks, Coffee, Games, Parks, Museums` appear as `label: "<l>"` in `picks-form.tsx` in that order, each with its emoji (`emoji: "🍜"` … `"🖼️"`) and id (`id: "eat"` …).
- "AT9: the chip set comes from the session": `picks-form.tsx` contains `chipSet === "places"`.
- "places labels match core": the six labels equal `PLACES_CHIP_IDS.map(chipLabel)` from `src/lib/core/places.ts`.

**Manual:** steps 3.1–3.5 above (PR, M4).

## Done when
- [x] The design-snapshot commit precedes this task's commit
- [x] `npm run check` passes
- [x] `npm test` passes (including `design-system-scan.test.ts` and the unchanged `async-swipe-copy.test.ts`)
- [x] `npm run build` passes
- [x] One commit on the feature branch: `T16: places chips, area lines and waiting-for-picks screen (UI)`
- [x] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Place cards (T17), result rows and the results area line (T18).
- Any change to the server's chip validation (T03, T13).

## Notes / blocked reason
- Deviations: (1) `src/lib/core/nudge.test.ts` pinned the exported keys, so `NUDGE_PICKED_MESSAGE` was added to its list. (2) The "depends only on code, guestJoined, area" test strips the literal `Ideas around` before applying the banned-word regex, because "around" contains "round". (3) The joined-state paragraph in `waiting-pool.tsx` is a JS string literal to satisfy `react/no-unescaped-entities`.
- `WaitingPicksView` stays for `waiting_picks`. Check/test/build green.
- Manual M4 checks (3.1-3.5) NOT run: no Docker or local Supabase here. Boxes left for the PR.

- Browser check by the orchestrating session, 2026-11-21 (Playwright, `npm run dev`, local Supabase, no Google key, 390×844; fixtures deleted afterwards). Landing: area field with help text; empty submit shows "Add a city or neighbourhood."; a typed area creates a session (curated, since there's no key). Places share/picks: "Ideas around Koregaon Park", the six places chips, "Pick 3 more". Swipe on a built pool: "1 of 8", couldn't-load cards with Try again on the top card only, Like through all 8, 7 card-route fetches for 8 cards (first two server-rendered), match pop-up. Results: 8 couldn't-load rows with Open in Google Maps. No page errors, and no browser request to any Google host. Found and fixed a results-screen crash (`GoogleLink`'s onPointerDown rendered from a Server Component); regression test `src/app/client-handlers.test.ts`. Not checked here: real Google content (photos, attribution, ratings), dark mode, and screen-reader output; those stay in the PR's manual list.
