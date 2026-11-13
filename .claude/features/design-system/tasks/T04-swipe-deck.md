# T04: Swipe deck: stamps, action buttons, status and repair states

Feature: design-system
Status: done
Model: sonnet
Depends on: T02, T03
Parallel group: C (alongside T05, T06, T07, T08)
Covers: AT4 (automated); AT8 states 6, 7, 12; AT11, AT12, AT13 (action buttons, Retry), AT17 (375 × 667); R7, R8, R14 (swipe errors)

## Goal
The swipe screen follows `SwipeDeck` and `ActionButton`:
- YES and NOPE are stickers on `surface-raised` in `like` and `pass`;
- Pass is neutral grey and Like is green, with nothing red or rose;
- the counter, "Saving…", "All done! 🎉", the save-failure Retry and the finish-swiping repair use tokens.

Every swipe behaviour is byte-identical to `main` (D5, D12), and a new test pins the constants.

## Context to read first
- `CLAUDE.md` (*Next 16 gotchas*: guard rapid input with refs)
- `.claude/features/design-system/spec.md`: D5, D12, D14, R7, R8, R13, R14, AT4, AT11, AT12, AT17
- `.claude/features/design-system/plan.md`: *UI: component ports* (the rules for every task, and the T04 section)
- `.claude/features/design-system/reference/components/SwipeDeck.md`, `ActionButton.md`, and `bundle.css` (`.sio-deck*`, `.sio-stamp*`, `.sio-action*`) as reference only. The reference deck's logic is **not** copied.
- `src/app/s/[code]/views/swipe-deck.tsx`, `finish-swiping.tsx`, `swipe.tsx`, `ui.tsx` (T02's `SecondaryButton`), `activity-card.tsx` (T03)

## Design (copied from plan.md)
**New `src/app/s/[code]/views/action-button.tsx`** (no `"use client"`: it has no hooks, and it is imported from a client component):
- `export function ActionButton({ kind, ...props }: { kind: "pass" | "like" } & Omit<ComponentProps<"button">, "className" | "children" | "type" | "aria-label">)`
- It renders `<button type="button" aria-label={kind === "like" ? "Like" : "Pass"} {...props} className={…}>{kind === "like" ? "♥" : "✕"}</button>`, with the glyph as a direct child, as on `main`.
- Classes: `inline-flex size-16 items-center justify-center rounded-pill border-2 border-current bg-surface-raised text-3xl leading-none shadow-(--shadow-button) transition-transform duration-120 ease-out active:scale-90 disabled:opacity-40 disabled:active:scale-100`, plus `text-like` for like and `text-pass` for pass.

**`src/app/s/[code]/views/swipe-deck.tsx`: JSX and imports only.** Every line from `"use client"` down to the line before `if (done) {` stays byte-identical, apart from added import lines for `ActionButton` (`./action-button`) and `SecondaryButton` (`./ui`).

That covers the constants, state, refs, `drain`, `retry`, `commit`, the key handler and the pointer handlers. Changes inside the returned JSX:
- **"All done! 🎉" `<p role="status">`:** `className="text-title text-ink"`.
- **Counter `<p>`:** `className="text-caption text-ink-muted"`. The text expression is unchanged.
- **Stack `div`, next-card wrapper and top-card wrapper:** classes, `style`, `key`, `data-testid="swipe-card"` and handlers are unchanged. No `tabIndex`: the top card can't take focus (D12).
- **YES `<span aria-hidden style={…unchanged…}>`:** `className="absolute left-4 top-4 -rotate-12 rounded-sm border-4 border-like bg-surface-raised px-2 py-0.5 text-stamp text-like"`. The text stays `YES`.
- **NOPE:** `className="absolute right-4 top-4 rotate-12 rounded-sm border-4 border-pass bg-surface-raised px-2 py-0.5 text-stamp text-pass"`. The text stays `NOPE`.
- **"Saving…" `<p>`:** `className="flex h-full items-center justify-center text-body text-ink-muted"`.
- **Actions `div className="flex items-center gap-10"`** (unchanged) contains `<ActionButton kind="pass" onClick={() => commit(false)} disabled={!card} />` then `<ActionButton kind="like" onClick={() => commit(true)} disabled={!card} />`.
- **Save failure:**
  ```
  <div role="alert" className="flex w-full flex-col items-center gap-3">
    <p className="text-body-sm text-danger">Couldn&apos;t save your last swipe</p>
    <SecondaryButton onClick={retry}>Retry</SecondaryButton>
  </div>
  ```

**`src/app/s/[code]/views/finish-swiping.tsx`:** logic unchanged.
- The import of `secondaryButton` becomes `SecondaryButton`.
- "Wrapping up…": `<p className="text-body text-ink-muted">`.
- The failure block keeps `<div role="alert" className="flex w-full flex-col items-center gap-3">`, with `<p className="text-body-sm text-danger">Couldn&apos;t finish up.</p>` and `<SecondaryButton onClick={() => setAttempt((n) => n + 1)}>Try again</SecondaryButton>`.

## Files
- Create: `src/app/s/[code]/views/action-button.tsx`, `src/app/s/[code]/views/swipe-deck-constants.test.ts`
- Modify: `src/app/s/[code]/views/swipe-deck.tsx`, `src/app/s/[code]/views/finish-swiping.tsx`

## Steps
1. Write `swipe-deck-constants.test.ts` (below). It passes against `main` too, since it is a regression guard. To prove it isn't vacuous, temporarily change `THRESHOLD_PX = 100` to `101` and watch case 1 fail, then revert.
2. Make the markup changes.
3. Run the tests, check and build, then the diff check under *Done when*.
4. Run the manual checks.

## Tests
**`src/app/s/[code]/views/swipe-deck-constants.test.ts`.** Read the source with `readFileSync(new URL("./swipe-deck.tsx", import.meta.url), "utf8")`, like `picks-copy.test.ts` does. Each case asserts `toContain` on the exact substring:
1. `"AT4: commit threshold is 100px"`: `const THRESHOLD_PX = 100;`
2. `"AT4: flick is faster than 0.5px/ms and more than 30px"`: `const FLICK_PX_PER_MS = 0.5;` and `Math.abs(velocity) > FLICK_PX_PER_MS && Math.abs(delta) > 30`
3. `"AT4: fly-away is 600px in 220ms ease-out"`: `const FLY_MS = 220;`, `flying === "right" ? 600 : flying === "left" ? -600 : dx` and ``transform ${FLY_MS}ms ease-out``
4. `"AT4: rotation is dx/20"`: ``rotate(${offset / 20}deg)``
5. `"AT4: save backoff is 500, 1000, 2000 ms"`: `const BACKOFF_MS = [500, 1000, 2000];`
6. `"AT4: next card waits at 95% scale and 80% opacity"`: `scale-95 opacity-80`
7. `"R8: reduced motion advances instantly, ref guards stay"`: `window.matchMedia("(prefers-reduced-motion: reduce)").matches`, `if (!card || busy.current) return;` and `indexRef.current += 1;`
8. `"D12: stamps follow the drag only; the top card can't take focus"`:
   - contains `style={{ opacity: dx > 0 ? overlay : 0 }}` and `style={{ opacity: dx < 0 ? overlay : 0 }}`;
   - does **not** match `/tabIndex/`;
   - keeps the literal stamp texts: `toMatch(/>\s*YES\s*</)` and `toMatch(/>\s*NOPE\s*</)`.

**Manual checks** (list them in the PR; local Supabase plus `npm run dev`, two browsers or a normal and a private window. Create a session, join, both submit picks):
1. **AT11, drag:** drag a card 90px right and release. It springs back. Drag 110px right: the YES sticker is fully opaque, green on a white (light) or `#211b18` (dark) sticker, and the card flies off. Repeat leftwards: NOPE is grey.
   - Check readability on all six category arts (use the legacy session from check 7), in both themes.
2. **AT11, flick:** a fast flick of about 40px commits.
3. **AT11, buttons and keys:**
   - Pass ✕ is a neutral grey ring and glyph, and Like ♥ is green; both on `surface-raised` and 64px round. Both commit.
   - The left and right arrow keys commit.
   - The next card shows at 95% scale and 80% opacity.
   - Nothing on the screen is red or rose.
4. **AT11, rapid input:** double-tap Like quickly. The counter advances by exactly one. Reload: the expected next card shows.
5. **AT12:** with OS reduced motion on, a committed card (drag, button or key) is replaced instantly. A short drag still eases back. No stamp shows during a button or arrow-key swipe.
6. **AT17:** at 375 × 667 in the device emulator, the counter, the whole top card and both action buttons are visible without scrolling.
7. **AT8 state 12 (legacy deck):** in psql, on a freshly created session before picks, run `update sessions set deck = (select array_agg(id order by position) from activities where active) where code = '<code>';`, then join with a second browser. Swiping shows all six category arts, and every card reads correctly in both themes.
8. **AT8 state 6:** "1 of N" is a 13px semibold `ink-muted` counter.
   - "Saving…" is `ink-muted`.
   - "All done! 🎉" is `title` size.
   - **Save failure:** swipe one card, set DevTools to Offline and swipe another. After about 3.5 s, "Couldn't save your last swipe" shows in `danger` above a full-width secondary "Retry" at least 48px tall. Go back online and tap Retry: it recovers.
9. **AT8 state 7:** to force the repair, in psql set `finished_at = null` on a participant who has swiped every card, then reload. "Wrapping up…" shows in `ink-muted`.
   - Repeat with DevTools Offline before the reload completes: "Couldn't finish up." shows in `danger` with a full-width secondary "Try again".
10. **AT13:** Tab to Pass, Like, Retry and Try again. Each shows the 3px focus ring. Pass and Like measure 64 × 64 in DevTools.

## Done when
- [ ] `npx vitest run "src/app/s/[code]/views/swipe-deck-constants.test.ts"` passes (8 tests)
- [ ] `npm test`, `npm run check` and `npm run build` pass
- [ ] **AT4 diff check:** in `git diff main -- ':(literal)src/app/s/[code]/views/swipe-deck.tsx'`, every `-`/`+` line is either an import line or comes after `if (done) {`. Paste the hunk headers (`@@ … @@`) into *Notes*.
- [ ] **Copy is byte-identical (R15).** Each of these prints at least `1`:
  - `grep -cF '"Like" : "Pass"' 'src/app/s/[code]/views/action-button.tsx'`
  - `grep -cF '"♥" : "✕"' 'src/app/s/[code]/views/action-button.tsx'`
  - `grep -cF 'All done! 🎉' 'src/app/s/[code]/views/swipe-deck.tsx'`
  - `grep -cF 'Saving…' 'src/app/s/[code]/views/swipe-deck.tsx'`
  - `grep -cF 'Couldn&apos;t save your last swipe' 'src/app/s/[code]/views/swipe-deck.tsx'`
  - `grep -cF '>Retry<' 'src/app/s/[code]/views/swipe-deck.tsx'`
  - `grep -cF 'Wrapping up…' 'src/app/s/[code]/views/finish-swiping.tsx'`
  - `grep -cF 'Couldn&apos;t finish up.' 'src/app/s/[code]/views/finish-swiping.tsx'`
  - `grep -cF '>Try again<' 'src/app/s/[code]/views/finish-swiping.tsx'`

  If the implementation puts the ternary operands in the other order, check the glyph and label strings individually instead.
- [ ] `grep -nE '(emerald|rose|red-|text-white|foreground)' 'src/app/s/[code]/views/swipe-deck.tsx' 'src/app/s/[code]/views/finish-swiping.tsx' 'src/app/s/[code]/views/action-button.tsx'` prints nothing
- [ ] One commit on the feature branch: `T04: Swipe deck: stamps, action buttons, status and repair states`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any change to swipe logic, thresholds, timings, refs, the save queue, `swipe.tsx` or `actions.ts`.
- Showing stamps during button or arrow swipes, or skipping the spring-back under reduced motion (spec *Later*).
- `activity-card.tsx` (T03) and `ui.tsx` (T02, T09).

## Notes / blocked reason
- AT4 diff check done against `HEAD` (local `main` has only the initial commit and lacks these files, so `git diff main` shows the whole file as added). Hunk headers of the diff against HEAD:
  - `@@ -5,7 +5,9 @@` (imports only)
  - `@@ -162,7 +164,7 @@` (after `if (done) {`)
  - `@@ -175,7 +177,7 @@`
  - `@@ -205,51 +207,33 @@`
  Every changed line is an import or after `if (done) {`.
- The non-vacuity check was run: `THRESHOLD_PX = 101` made case 1 fail; reverted.
- Manual checks (visual, drag, offline, a11y) were not run in this cloud session; list them in the PR.
