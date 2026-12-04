# T05: The deck: cards, art, stamps, action buttons and motion

Feature: tide
Status: todo <!-- todo → in-progress → done | blocked -->
Model: opus
Depends on: T01
Parallel group: B (with T02, T06; separate worktrees only)
Covers: R7 (deck size), R14, R19 (deck), R24, R27, R28, R29, R30, R32, R33 (pull moved, no visible change), D2, AT6, AT15, AT16, AT17, AT22 and AT23 (manual)

**Why opus:** this is the one task where a wrong guess breaks the product's core gesture without any test noticing. The design below is fully decided. What still needs judgment:
- the motion can only be checked in a browser;
- three of the class forms depend on Tailwind 4.3.3 compiling arbitrary values and ordering variants as expected, which must be confirmed in built CSS, with a fallback if not;
- the ref guards, save queue and pop-up wiring must come through untouched.

## Goal
The deck follows Tide's `SwipeDeck.md`:
- the card lifts to 102% while dragged;
- the next card grows from 95% and 80% with the drag;
- a short drag springs back over `dur-settle` on the spring;
- a commit flies 600px over `dur-fly` (260ms) on `ease-out`;
- pill stamps sit on `surface-raised` with a 3px ring;
- the Pass and Like buttons are 68px glass.

Under reduced motion there's no lift, growth or fly-away, and a short drag eases back over 200ms. Cards use the two-light art, `p-6` bodies and no `line` ring. The place card's logo pull moves into the Google attribution file.

## Context to read first
- `CLAUDE.md`:
  - *Next 16 gotchas*: **guard rapid input with refs, not state** (`indexRef`, `busy`); `"use client"` for `on*` handlers; no `node:crypto` in client modules; live match reads; place details through the GET route;
  - *Design system*: Google attribution rules.
- `.claude/features/tide/spec.md`: R14, R19, R24, R27–R30, R32, R33, D2, AT6, AT15–AT17, AT22, AT23.
- `reference/components/SwipeDeck.md`, `ActionButton.md`, `ActivityCard.md`, `Chip.md`, `PlaceCard.md` and `PlacePhoto.md`; `reference/brand-book.md` *Motion and gestures*. The `SwipeDeck` function in `reference/components/bundle.js` (search `function SwipeDeck`; see `strength`, `progress`, `lift`, `topTransition`, `nextStyle`) and the deck, stamp, card and art sections of `bundle.css` are reference only. **Don't port** the reference's next-card `translateY` or the `td-next-in` fade; R28 asks for scale and opacity only.
- `src/app/s/[code]/views/swipe-deck.tsx`, `action-button.tsx`, `activity-card.tsx`, `place-card.tsx`, `google-maps-attribution.tsx`, `place-photo.tsx` (unchanged; it uses `categoryArt`) and `swipe-deck-constants.test.ts`.
- Must stay green unchanged:
  - `place-card-privacy.test.ts`: exactly one `<GoogleMapsLogo />` in `place-card.tsx`, in `PlaceCardOk`, after `<PhotoCredit`; no `variant` or `Outline`;
  - `google-maps-attribution.test.ts`: logo markup `px-2.5`, `pt-2.5`, `pb-1.25`; no `variant` or `Outline` anywhere in the file; every `<a>` with no referrer; every `<img>` `draggable={false}`;
  - `place-photo.test.ts`, `swipe-privacy.test.ts`, `places-copy.test.ts`, `async-swipe-copy.test.ts`, `match-popup-copy.test.ts`.

## Design (copied from plan.md)
### Art and cards
- `activity-card.tsx`:
  - `ART` maps `"food-drink"` → `"art-food-drink"`, `entertainment` → `"art-entertainment"`, `active` → `"art-active"`, `outdoors` → `"art-outdoors"`, `culture` → `"art-culture"` and `chill` → `"art-chill"`;
  - `categoryArt(category)` returns `ART[category] ?? "art-neutral"`;
  - remove `ART_FALLBACK` and `bg-linear-135`. The `art-*` utilities exist in `globals.css` (T01).
- `ActivityCard` frame: `flex h-full w-full flex-col overflow-hidden rounded-card bg-surface-raised text-left text-ink shadow-(--shadow-card)`, with no `ring-1 ring-line`. The art area is unchanged (`min-h-30 flex-1`, emoji `text-8xl leading-none`). The body becomes `flex flex-col gap-2 p-6`. `Chip` is unchanged.
- `place-card.tsx`:
  - `FRAME` becomes the same frame string with no ring;
  - each of the three bodies goes from `p-5` to `p-6`;
  - in `PlaceCardOk`, replace `<div className="-ms-2.5">` + `<GoogleMapsLogo />` + `</div>` with `<CardLogoPull>` + `<GoogleMapsLogo />` + `</CardLogoPull>`, keeping `<GoogleMapsLogo />` on its own line;
  - the Try again wrapper keeps `onPointerDown={(e) => e.stopPropagation()}`.
- `google-maps-attribution.tsx`: add the export below and change nothing else in the file. Don't use the words "variant" or "Outline".
  ```ts
  // Google's clear space sits inside the card padding: pull the logo 10px left so it lines up with the text.
  export function CardLogoPull({ children }: { children: ReactNode }) { return <div className="-ms-2.5">{children}</div>; }
  ```
### Action buttons
`action-button.tsx`:
- class: `` `inline-flex size-(--size-action) items-center justify-center rounded-pill bg-glass text-3xl leading-none shadow-(--shadow-float) backdrop-blur-glass backdrop-saturate-160 transition-transform duration-(--dur-press) ease-spring active:scale-90 disabled:scale-100 disabled:opacity-60 motion-reduce:scale-100 reduce-transparency:bg-surface-raised reduce-transparency:backdrop-filter-none ${kind === "like" ? "text-like" : "text-pass"}` ``;
- no `border-*`, no `shadow-(--shadow-button)`;
- signature, `aria-label`, glyphs and `type="button"` are unchanged.
### SwipeDeck (`swipe-deck.tsx`)
Unchanged: every ref, the queue, `drain`, `commit` (including the `window.matchMedia("(prefers-reduced-motion: reduce)").matches` check), keys, pointer handlers, thresholds, the pop-up wiring, `CardFace`, counter, "Saving…", "All done! 🎉", the save-failed block, and the action row `flex items-center gap-10`.

Changes:
- `const FLY_MS = 260;`, with a comment that it matches the `dur-fly` token and the timeout needs a number.
- Import `type CSSProperties` from `react`.
- Stack: `className="relative h-[min(var(--size-deck),60vh)] w-full"` (was `h-[min(58vh,480px)]`).
- After `overlay`, add `const grow = flying ? 1 : overlay;`.
- **Next card wrapper:**
  ```tsx
  <div
    key={next.id}
    aria-hidden
    style={{ "--grow": grow } as CSSProperties}
    className={`pointer-events-none absolute inset-0 motion-safe:scale-[calc(0.95+0.05*var(--grow))] motion-safe:opacity-[calc(0.8+0.2*var(--grow))] ${
      dragging ? "" : "motion-safe:transition-[scale,opacity] motion-safe:duration-(--dur-settle) motion-safe:ease-spring"
    }`}
  >
  ```
  Under reduced motion none of these classes apply, so it's at full size and full opacity.
- **Top card:**
  - `style={{ touchAction: "none", transform: `translateX(${offset}px) rotate(${offset / 20}deg)` }}`, with the inline `transition` removed;
  - ``className={`absolute inset-0 cursor-grab select-none ${dragging ? "transition-none motion-safe:scale-102" : flying ? "transition-[transform,scale] duration-(--dur-fly) ease-out" : "transition-[transform,scale] duration-(--dur-settle) ease-spring motion-reduce:duration-[200ms] motion-reduce:ease-out"}`}``;
  - Tailwind's `scale-*` sets the CSS `scale` property, which composes with the inline `transform`. `ease-out` and `ease-spring` are Tide's curves (T01). The `200ms` is the brand book's reduced-motion spring-back, the app's only arbitrary duration.
- **Stamps:** opacity styles and text unchanged.
  - YES: `className="pointer-events-none absolute left-4 top-4 -rotate-12 rounded-pill border-3 border-like bg-surface-raised px-4 py-1 text-stamp text-like"`
  - NOPE: `className="pointer-events-none absolute right-4 top-4 rotate-12 rounded-pill border-3 border-pass bg-surface-raised px-4 py-1 text-stamp text-pass"`
- **Fit (R24):** at 320 × 568 with no insets, the column has 472px. Counter 18 + gap 20 + deck 340.8 (60vh) + gap 20 + buttons 68 = 466.8px. Add no wrapper, margin or padding around the deck, counter or buttons.

## Files
- Modify: `src/app/s/[code]/views/swipe-deck.tsx`, `action-button.tsx`, `activity-card.tsx`, `place-card.tsx`, `google-maps-attribution.tsx`, `swipe-deck-constants.test.ts`
- Create: `src/app/s/[code]/views/cards-tide.test.ts`

## Steps
1. Rewrite `swipe-deck-constants.test.ts` and write `cards-tide.test.ts` (below). Watch them fail.
2. Change the cards, art, attribution file and action button, then the deck. In `swipe-deck.tsx`, touch only the lines listed above. Diff the file afterwards and check that no ref, guard, queue or handler line changed.
3. Run `npm run check`, `npm test` and `npm run build`.
4. In `.next/static/css/*.css`, confirm the rules exist:
   - `--grow` inside a `scale:` declaration (the compiled `scale-[calc(…)]`, with spaces around `+` and `*`);
   - `opacity: calc(`;
   - `.motion-safe\:scale-102`;
   - `.art-food-drink` and `.art-neutral`;
   - `backdrop-filter: blur(var(--blur-glass))` (or the `--tw-backdrop-blur` form), and `saturate(160%)`;
   - a `@media (prefers-reduced-transparency: reduce)` rule setting `background-color: var(--color-surface-raised)` and `backdrop-filter: none`;
   - `transition-duration: 200ms` inside a reduced-motion media rule.

   If the calc classes don't compile, use `scale-[calc(0.95_+_0.05_*_var(--grow))]` and `opacity-[calc(0.8_+_0.2_*_var(--grow))]`, and update the test strings. Record what you used.
5. `npm run dev`, run a session locally (see CLAUDE.md for the psql shortcut) and do the M3 and M4 checks yourself in Chromium:
   - drag and spring back, the lift, the next card's growth, fly-away, flick, arrow keys, double-tap Like;
   - with reduced motion: instant advance, 200ms ease-back, no growth;
   - with reduced transparency: solid action buttons.

   Write what you saw in the notes. Anything that looks wrong goes in the notes, and set the task to `blocked` if it can't be fixed within this design.

## Tests
`src/app/s/[code]/views/swipe-deck-constants.test.ts` (rewrite; every existing assertion is kept unless replaced here). Read `tokens.json` with `new URL("../../../../../.claude/features/design-system/reference/tokens.json", import.meta.url)`.
- **"AT6: commit threshold is 100px"**: unchanged.
- **"AT6: flick is faster than 0.5px/ms and more than 30px"**: unchanged.
- **"AT6: fly-away is 600px over dur-fly on ease-out"**:
  - `dur-fly` from `tokens.json` (`duration.tokens`) parses to 260;
  - src contains `const FLY_MS = 260;` (built from the token value), `flying === "right" ? 600 : flying === "left" ? -600 : dx` and `"transition-[transform,scale] duration-(--dur-fly) ease-out"`;
  - src doesn't contain `ms ease-out` or `${FLY_MS}ms`.
- **"AT6: rotation is offset ÷ 20"**: unchanged (`rotate(${offset / 20}deg)`).
- **"AT6: save backoff is 500, 1000, 2000 ms"**: unchanged.
- **"AT6: the card lifts only while dragged and only with motion"**: src contains `"transition-none motion-safe:scale-102"`, and `scale-102` occurs exactly once.
- **"AT6: short drags spring back; 200ms ease-out under reduced motion"**: src contains `"transition-[transform,scale] duration-(--dur-settle) ease-spring motion-reduce:duration-[200ms] motion-reduce:ease-out"`.
- **"AT6: the next card grows with the drag, only with motion"**:
  - src contains `const overlay = Math.min(Math.abs(dx) / THRESHOLD_PX, 1);`, `const grow = flying ? 1 : overlay;`, `"--grow": grow`, `motion-safe:scale-[calc(0.95+0.05*var(--grow))]` and `motion-safe:opacity-[calc(0.8+0.2*var(--grow))]` (or the underscore form if step 4 needed it);
  - src doesn't contain `scale-95 opacity-80`;
  - src doesn't match `/(?<!motion-safe:)(?:scale|opacity)-\[calc/`.
- **"R8: reduced motion advances instantly, ref guards stay"**: unchanged (`matchMedia` string, `if (!card || busy.current) return;`, `indexRef.current += 1;`).
- **"D12: stamps follow the drag only; the top card can't take focus"**: unchanged, plus both stamp classes contain `rounded-pill`, `border-3` and `bg-surface-raised`, and the file has no `rounded-sm`.
- **"R7/R24: deck height"**: src contains `h-[min(var(--size-deck),60vh)]`.

`src/app/s/[code]/views/cards-tide.test.ts` (source):
- **"R27: two-light art, neutral fallback"**:
  - `activity-card.tsx` contains each of `"art-food-drink"`, `"art-entertainment"`, `"art-active"`, `"art-outdoors"`, `"art-culture"`, `"art-chill"` and `"art-neutral"`;
  - it doesn't contain `bg-linear` and doesn't match `/(?<![\w-])(?:from|via|to)-/`;
  - `globals.css` defines `@utility art-` exactly 7 times.
- **"R27/R32: card frames are raised, rounded and shadowed, with no line ring"**:
  - `activity-card.tsx` and `place-card.tsx` each contain `rounded-card bg-surface-raised` and `shadow-(--shadow-card)`, and neither matches `/ring-/`;
  - `place-card.tsx` contains `p-6` exactly 3 times and no `p-5`; `activity-card.tsx` contains `p-6`.
- **"R33: the logo pull lives in the Google file"**:
  - `place-card.tsx` contains `<CardLogoPull>` and doesn't contain `-ms-`;
  - `google-maps-attribution.tsx` contains `export function CardLogoPull` and `-ms-2.5`.
- **"R30: glass action buttons"**:
  - `action-button.tsx` contains `size-(--size-action)`, `bg-glass`, `backdrop-blur-glass`, `shadow-(--shadow-float)`, `reduce-transparency:bg-surface-raised`, `reduce-transparency:backdrop-filter-none`, `active:scale-90`, `motion-reduce:scale-100`, `disabled:opacity-60`, `text-3xl`, `"text-like"` and `"text-pass"`;
  - it contains no `border-` and no `shadow-(--shadow-button)`;
  - `aria-label={kind === "like" ? "Like" : "Pass"}` is unchanged.

Manual (PR): M3 (AT15), M4 deck part (AT16), M5 action buttons (AT17), M10 cards (AT22), M11 deck fit (AT23).

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes, including every unchanged test listed above
- [ ] `npm run build` passes; the CSS checks in step 4 are recorded in the notes
- [ ] Browser checks in step 5 are recorded in the notes
- [ ] One commit: `T05: The deck: cards, art, stamps, action buttons and motion`
- [ ] `Status:` set to `done`

## Out of scope
- The live-match pop-up (T08). It's rendered by the deck, but its file is untouched here.
- Results rows (T07). `PlacePhoto` needs no change.
- Any change to thresholds, keys, queue, backoff, the pop-up queue or copy (D2).

## Notes / blocked reason
