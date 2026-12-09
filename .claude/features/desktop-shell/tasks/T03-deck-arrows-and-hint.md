# T03: Deck arrow keys and desktop hint

Feature: desktop-shell
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01, T02
Covers: AT12 (keyboard part), AT16, AT17, AT18, AT19, AT20, AT21 (hint part)

## Goal
The swipe deck's arrow keys follow `swipeForKey` (no modifiers, no auto-repeat, not while typing), and a desktop-only, screen-reader-hidden line "← Pass · Like →" sits under Pass and Like.

## Context to read first
- `CLAUDE.md` (Design system: tokens only, roles; "Guard rapid client input with refs"; the live-match gotcha)
- `src/lib/core/deck-keys.ts` (from T02)
- `src/app/s/[code]/views/swipe-deck.tsx` (keydown effect at lines ~222–229; Pass/Like row at ~339–342)
- `src/app/s/[code]/views/swipe-deck-constants.test.ts`, `swipe-privacy.test.ts` (existing guards that must still pass)
- `.claude/features/design-system/reference/components/SwipeScreen.md` (*Desktop*, *Keyboard hint*)

## Design (copied from plan.md)
- Import `swipeForKey` from `@/lib/core/deck-keys`. The keydown listener becomes:
  `const action = swipeForKey(e, e.target instanceof HTMLElement ? e.target : null); if (action) commit(action === "like");`
  It must never call `preventDefault` (Alt+Left must still go Back). `commit` keeps its `popupOpen()` and `busy` guards unchanged.
- Hint, placed directly after the `<div className="flex items-center gap-10">` row of the two `ActionButton`s and before `{saveFailed && …}`:
  `<p aria-hidden="true" className="hidden text-caption text-ink-muted desktop:block">← Pass · Like →</p>`
  Characters: U+2190 `←`, U+00B7 `·`, U+2192 `→`, typed literally in the JSX text. The deck's `gap-5` gives the 20px gap; `hidden` means no box and no gap below 1024px. Not in the "All done!" branch. Shown in rounds 1 and 2 (both render `SwipeDeck`).
- Never `like`, `pass` or `brand` colours on the hint; no animation; not focusable.

## Files
- Modify: `src/app/s/[code]/views/swipe-deck.tsx`
- Create: `src/app/s/[code]/views/swipe-deck-keys.test.ts`

## Steps
1. Write the source-scan tests below; see them fail.
2. Change the keydown effect and add the hint.
3. `npm run check`, `npm test`, `npm run build`, then confirm the built CSS has the desktop rule: `grep -o "width>=1024px" .next/static/chunks/*.css | head -1` prints a match (Turbopack writes CSS to `.next/static/chunks/`).
4. Do the manual checks with `npm run dev` (manual testing without the UI: see CLAUDE.md's psql recipe, or create a session through the UI).

## Tests
`src/app/s/[code]/views/swipe-deck-keys.test.ts` (read `swipe-deck.tsx` as text):
- "arrow keys go through the shared rule": source contains `import { swipeForKey } from "@/lib/core/deck-keys";` (or an import list including `swipeForKey` from that path) and `swipeForKey(e, e.target instanceof HTMLElement ? e.target : null)`; does not contain `"ArrowRight"` or `"ArrowLeft"`.
- "the deck never cancels a key's browser action": source does not contain `preventDefault`.
- "the keyboard hint": source contains exactly once `<p aria-hidden="true" className="hidden text-caption text-ink-muted desktop:block">` and exactly once `← Pass · Like →`; the hint's index is greater than the index of `kind="like"` and less than the index of `{saveFailed &&`.
- "the hint is text, not a control": the hint's `<p` line has no `tabIndex`, `onClick`, `href`, `role=`; the line has no `text-like`, `text-pass`, `brand`, `animate-`.
- Existing `swipe-deck-constants.test.ts` and `swipe-privacy.test.ts` still pass unchanged (`popupOpen()` count ≥ 2, ref guards, `likeRef` focus).

Manual (list in the PR):
1. (AT12) At 1440 × 900, swipe screen: the column is 400px and centred, deck ≤ 500px or 60vh with Pass/Like below; a mouse drag past 100px, a click on Pass and ArrowRight each record one swipe.
2. (AT16) Any width: Alt+ArrowLeft, Ctrl+ArrowRight, Meta+ArrowLeft, Shift+ArrowRight each leave the card in place (no swipe; the counter doesn't move); Alt+ArrowLeft (Windows/Linux) or Cmd+ArrowLeft / Cmd+[ (macOS) still navigates the browser back.
3. (AT17) 5 cards left: hold ArrowLeft 2 s → exactly one pass (counter moves by 1); release and press again → a second pass.
4. (AT18) A pair where the other person has already liked card 2: hold ArrowRight on card 2 → one like, "It's a match!" shows, and card 3 is not swiped.
5. (AT20) Round 1 and round 2 at 1440px: "← Pass · Like →" shows centred 20px under Pass and Like in caption `ink-muted`; at 1023px and 375px it isn't visible and the screen matches `main`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/app/s/[code]/views/` passes
- [ ] `npm test` and `npm run build` pass; built CSS contains `width>=1024px`
- [ ] Manual checks 1–5 done or listed in the PR as not run
- [ ] One commit on the feature branch: `T03: Deck arrow keys and desktop hint`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Pass/Like `aria-keyshortcuts` and the held-Enter guard (T04). The pop-up (T04).
- Any change to deck motion, thresholds or the save queue.

## Notes / blocked reason
Built CSS emits the breakpoint as `@media (min-width:1024px)` (`desktop\:block` is present), not the `width>=1024px` form the Done-when grep expects; the rule is there.
Manual checks 1-5 not run (no browser in this session).
