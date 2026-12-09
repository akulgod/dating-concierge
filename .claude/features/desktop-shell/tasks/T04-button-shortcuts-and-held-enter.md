# T04: Pass/Like shortcuts and held-Enter guard

Feature: desktop-shell
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02
Covers: AT21 (shortcut part), AT26

## Goal
Pass and Like expose their arrow-key shortcuts to assistive technology (`aria-keyshortcuts`) at every width with no visual change, and a held Enter on Pass, Like or the live-match pop-up's button activates once until released.

## Context to read first
- `CLAUDE.md` ("A module that sets an `on*={…}` prop must be `"use client"`"; "Client modules must never reach `node:crypto`")
- `src/lib/core/deck-keys.ts` (from T02: `PASS_KEY`, `LIKE_KEY`, `isHeldEnter`)
- `src/app/s/[code]/views/action-button.tsx`
- `src/app/s/[code]/views/match-popup.tsx`
- `src/app/s/[code]/views/cards-tide.test.ts` ("glass action buttons"), `match-popup-copy.test.ts`, `src/app/client-handlers.test.ts`, `src/app/client-bundle.test.ts`

## Design (copied from plan.md)
- `action-button.tsx` starts with `"use client";` (it now sets an `on*` prop). Imports `{ isHeldEnter, LIKE_KEY, PASS_KEY }` from `@/lib/core/deck-keys`.
- Props type: `{ kind: "pass" | "like" } & Omit<ComponentProps<"button">, "className" | "children" | "type" | "aria-label" | "aria-keyshortcuts" | "onKeyDown">`.
- On the `<button>`, after `{...props}`: `aria-keyshortcuts={kind === "like" ? LIKE_KEY : PASS_KEY}` and `onKeyDown={(e) => { if (isHeldEnter(e)) e.preventDefault(); }}`. Keep `aria-label={kind === "like" ? "Like" : "Pass"}` exactly as today (it may stay before the spread). Class string, glyphs and everything else unchanged.
- Why it works: browsers click a focused button for each Enter keydown, including auto-repeats; preventing the repeated keydown cancels its click. Space clicks on keyup, so a held Space already clicks once; it's left alone on purpose.
- `match-popup.tsx` (already `"use client"`): add `onKeyDown={(e) => { if (isHeldEnter(e)) e.preventDefault(); }}` to the `<dialog>` (the keydown bubbles from "Keep swiping"; preventing it in the bubble phase still cancels the click). Import `isHeldEnter` from `@/lib/core/deck-keys`. Nothing else changes. Reason: an Enter held from the like that made a match would otherwise dismiss "It's a match!" before it's seen. (If the owner answers plan question 2 with "No", skip this bullet and its test.)
- `ActionButton` is used only by `swipe-deck.tsx`; that file needs no change.

## Files
- Modify: `src/app/s/[code]/views/action-button.tsx`
- Modify: `src/app/s/[code]/views/match-popup.tsx`
- Create: `src/app/s/[code]/views/deck-buttons-keys.test.ts`

## Steps
1. Write the tests; see them fail.
2. Implement.
3. `npm run check`, `npm test` (including `client-handlers.test.ts` and `client-bundle.test.ts`), `npm run build`.
4. Manual checks.

## Tests
`src/app/s/[code]/views/deck-buttons-keys.test.ts` (read sources as text):
- "Pass and Like are client buttons": `action-button.tsx` starts with `"use client"`.
- "Pass and Like name their arrow keys": contains `aria-keyshortcuts={kind === "like" ? LIKE_KEY : PASS_KEY}` and an import of `LIKE_KEY` and `PASS_KEY` from `"@/lib/core/deck-keys"`; still contains `aria-label={kind === "like" ? "Like" : "Pass"}`; the Omit list contains `"aria-keyshortcuts"` and `"onKeyDown"`.
- "a held Enter clicks Pass or Like once": `action-button.tsx` matches `/onKeyDown=\{\(e\) => \{\s*if \(isHeldEnter\(e\)\) e\.preventDefault\(\);\s*\}\}/`, and `onKeyDown=` appears after `{...props}`.
- "no visual change": the `className={…}` template in `action-button.tsx` is byte-identical to `main`'s (copy today's string into the test as the expected value); the glyphs `♥` and `✕` are still there.
- "a held Enter doesn't dismiss the match pop-up": `match-popup.tsx` contains `<dialog` and the same `onKeyDown` regex, and imports `isHeldEnter` from `"@/lib/core/deck-keys"`.
- Existing `cards-tide.test.ts`, `match-popup-copy.test.ts`, `client-handlers.test.ts`, `client-bundle.test.ts` still pass.

Manual (list in the PR):
1. (AT26) Chrome, Firefox and Safari, swipe screen with 5 cards left: Tab to Pass, hold Enter 2 s → exactly one pass; release and press again → a second pass. Same for Like. Hold Space on Pass 2 s → one pass on release. A single mouse click on Pass → one pass; a tap on a phone → one swipe.
2. (live match) In a pair where the other person liked the current card, focus Like and hold Enter → one like, "It's a match!" stays open while Enter is held; releasing and pressing Enter dismisses it.
3. Screen reader quick look (full check is T08 M7): with NVDA + Chrome or VoiceOver + Safari, Pass announces "Pass, button" plus a shortcut (left arrow), Like likewise (right arrow). Record what each reader says in the PR.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/app/s/[code]/views/ src/app/client-handlers.test.ts src/app/client-bundle.test.ts` passes
- [ ] `npm test` and `npm run build` pass
- [ ] Manual checks done or listed in the PR as not run
- [ ] One commit on the feature branch: `T04: Pass/Like shortcuts and held-Enter guard`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The arrow-key handler and the hint (T03). Any visible change to Pass, Like or the pop-up.

## Notes / blocked reason
