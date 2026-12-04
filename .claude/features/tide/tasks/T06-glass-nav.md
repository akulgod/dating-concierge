# T06: Glass bottom nav capsule

Feature: tide
Status: done
Model: sonnet
Depends on: T01
Parallel group: B (with T02, T05; separate worktrees only)
Covers: R13, R18, R20, R38, AT8 (nav part), AT17, AT18, AT19, AT22 and AT24 (manual)

## Goal
The bottom nav becomes Tide's floating glass capsule:
- glass with `blur-glass`, `saturate(1.6)` and `shadow-float`;
- solid `surface-raised` under reduced transparency;
- inset 12px from the sides and bottom (plus the safe area), at most 400px wide, 8px inner padding;
- four tabs at least 54px tall, and a spring press on the icon pill.

It stays sticky, a server component, and never prefetches.

## Context to read first
- `CLAUDE.md`: *Next 16 gotchas* (the bottom nav is per page; never under `/s`; `viewportFit: "cover"`; safe-area padding).
- `.claude/features/tide/spec.md`: R13, R20, R38, AT8, AT17.
- `reference/components/BottomNav.md` and the `/* BottomNav: a floating glass capsule */` and reduced-transparency sections of `reference/components/bundle.css` (reference only).
- `src/app/shell/bottom-nav.tsx`, `src/app/shell/shell-scan.test.ts`.

## Design (copied from plan.md)
`src/app/shell/bottom-nav.tsx` stays a server component (no `"use client"`, no hooks, no `on*`). Props, icons, `markCurrent`, `Link`, `prefetch={false}`, `aria-current` and the comment above `<nav>` are unchanged.
- `<nav aria-label={label} className="sticky bottom-0 z-10 w-full px-3 pb-[calc(--spacing(3)+env(safe-area-inset-bottom,0px))]">`
- Inside it, a new capsule `<div className="mx-auto max-w-(--size-column) rounded-pill bg-glass p-2 shadow-(--shadow-float) backdrop-blur-glass backdrop-saturate-160 reduce-transparency:bg-surface-raised reduce-transparency:backdrop-filter-none">` wraps `<ul className="grid grid-cols-4">` (was `mx-auto grid max-w-sm grid-cols-4`).
- Tab `<Link>` class: `` `group flex min-h-[54px] min-w-12 flex-col items-center justify-center gap-1 rounded-md text-center no-underline [-webkit-tap-highlight-color:transparent] ${item.current ? "text-ink" : "text-ink-muted hover:text-ink"}` ``
- Icon pill: `` `flex h-8 w-14 items-center justify-center rounded-pill transition-transform duration-(--dur-press) ease-spring group-active:scale-94 motion-reduce:group-active:scale-100 ${item.current ? "bg-surface-sunken" : ""}` ``
- Label: `<span className="text-caption wrap-break-word hyphens-auto">` (no scale or transition).
- No `border-t`, `border-line`, `brand`, `focus` colour, gradient, `fixed`, truncation or `className` prop.

## Files
- Modify: `src/app/shell/bottom-nav.tsx`, `src/app/shell/shell-scan.test.ts`

## Steps
1. Amend `shell-scan.test.ts` (below) and watch it fail.
2. Change `bottom-nav.tsx`.
3. Run `npm run check`, `npm test` and `npm run build`. Confirm in the built CSS that `.reduce-transparency\:bg-surface-raised` is inside `@media (prefers-reduced-transparency: reduce)`, and that `.backdrop-blur-glass` sets a `blur(` with `--blur-glass` (20px).
4. `npm run dev`. On `/` and `/account/plans`, scroll content under the capsule and toggle reduced transparency in Chromium's Rendering panel. Record what you see in the notes.

## Tests
`src/app/shell/shell-scan.test.ts` (amend). Keep every test not mentioned here unchanged ("reads nothing", "server component", "plain links", "session screens never render the nav", icons, four tabs, no `className` prop).
- **"landmark, list, current page and tap size"**: replace the `"min-h-12"` pin with `"min-h-[54px]"`. Keep `"min-w-12"` and every other pin.
- **"sticky, safe-area aware, full-height column"**:
  - keep `sticky`, `bottom-0`, `env(safe-area-inset-bottom` and no `fixed`;
  - add `pb-[calc(--spacing(3)+env(safe-area-inset-bottom,0px))]` and `px-3`.
- **"labels are never truncated, hyphenation has a language"**: unchanged. The file must still contain no `overflow-hidden`.
- **"never the brand, gradient or focus colours"**:
  - keep the brand, focus and gradient bans;
  - replace `expect(text).not.toContain("shadow-")` with: the only `shadow-` usage is `shadow-(--shadow-float)` (`text.match(/shadow-[^\s"`]*/g)` equals `["shadow-(--shadow-float)"]`);
  - replace the required list with `bg-glass`, `bg-surface-sunken`, `text-ink-muted` and `text-ink`, and add `expect(text).not.toContain("border-line")` and `not.toContain("border-t")`.
- **New "AT8/R13/R20: a floating glass capsule"**:
  - the file contains `rounded-pill bg-glass p-2 shadow-(--shadow-float) backdrop-blur-glass backdrop-saturate-160`, `reduce-transparency:bg-surface-raised`, `reduce-transparency:backdrop-filter-none` and `max-w-(--size-column)`;
  - it doesn't contain `max-w-sm`.
- **New "R38: the icon pill presses on the spring"**: the file contains `group-active:scale-94`, `duration-(--dur-press) ease-spring` and `motion-reduce:group-active:scale-100`, and doesn't match `/duration-\d/`.

Manual (PR):
- M5 (AT17): reduced transparency makes the capsule solid.
- M6 (AT18): nav label contrast over a photo row.
- M7 (AT19): the focus ring on a tab; tabs at least 48 wide and 54 tall.
- M10 (AT22): at rest, the capsule covers no place row.
- M12 (AT24): performance.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes; CSS checks recorded
- [ ] One commit: `T06: Glass bottom nav capsule`
- [ ] `Status:` set to `done`

## Out of scope
- `app-nav.tsx`, `column.ts`, `landing-shell.tsx`, `nav.ts` (unchanged).
- The page `<main>` column (T03).

## Notes / blocked reason
Built as designed. Built CSS checked: `.reduce-transparency\:bg-surface-raised` and `.reduce-transparency\:backdrop-filter-none` sit inside `@media (prefers-reduced-transparency:reduce)`; `.backdrop-blur-glass` sets `blur(var(--blur-glass))` (20px); `backdrop-saturate-160` is `saturate(160%)`; `motion-reduce:group-active:scale-100` is emitted under motion-reduce.
Step 4 (dev server, scrolling under the capsule, Rendering-panel toggle) was not run, since no dev server was to be started; it stays as manual checks M5 to M12 for the PR.
