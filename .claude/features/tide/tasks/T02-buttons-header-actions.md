# T02: Buttons, ScreenHeader and ScreenActions

Feature: tide
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01
Parallel group: B (with T05, T06; separate worktrees only)
Covers: R21, R25, R26 (without the mark), R23 (the `ScreenActions` building block), AT26 (no underline in Button styles), AT13 and AT19 (manual, listed in the PR)

## Goal
`ui.tsx` follows Tide's `Button.md` and `ScreenHeader.md`:
- the primary button is solid cobalt;
- secondary has a 1.5px `line-strong` ring, and danger a 2px `danger` ring;
- every button is a 58px pill with the spring press;
- the header has a 48px emoji lead and the fluid hero type.

A new `ScreenActions` component exists for thumb-first bottom groups. No caller uses it yet; T03 and the screen tasks do.

## Context to read first
- `CLAUDE.md`: *Design system* (components take no `className`; tokens only; global focus ring; no `outline-none`).
- `.claude/features/tide/spec.md`: R11, R21, R25, R26.
- `reference/components/Button.md`, `reference/components/ScreenHeader.md`, and the `/* Button */` and `/* ScreenHeader … */` sections of `reference/components/bundle.css` (reference only).
- `src/app/s/[code]/views/ui.tsx`.
- `src/app/account/account-copy.test.ts`, test "DangerButton follows the snapshot". It must stay green unchanged: `const dangerButton =` must remain a plain `"…"` string literal containing `border-danger`, `text-danger` and `border-2`.

## Design (copied from plan.md)
Each style is a plain string literal, not a template.
- `primaryButton = "flex min-h-(--size-button) w-full items-center justify-center rounded-pill bg-brand px-6 py-3 text-center text-button text-on-brand shadow-(--shadow-button) transition-transform duration-(--dur-press) ease-spring active:scale-96 disabled:scale-100 disabled:opacity-60 motion-reduce:scale-100"`
- `secondaryButton = "flex min-h-(--size-button) w-full items-center justify-center rounded-pill border-[1.5px] border-line-strong bg-transparent px-6 py-3 text-center text-button text-ink transition-transform duration-(--dur-press) ease-spring active:scale-96 disabled:scale-100 disabled:opacity-60 motion-reduce:scale-100"`
- `dangerButton = "flex min-h-(--size-button) w-full items-center justify-center rounded-pill border-2 border-danger bg-transparent px-6 py-3 text-center text-button text-danger transition-transform duration-(--dur-press) ease-spring active:scale-96 disabled:scale-100 disabled:opacity-60 motion-reduce:scale-100"`
- `PrimaryButton`, `PrimaryLink`, `SecondaryButton` and `DangerButton` keep their signatures, defaults (`type="button"` on secondary and danger) and doc comments.
- **New:** `export function ScreenActions({ children }: { children: ReactNode })` returns `<div className="mt-auto flex w-full flex-col gap-3 pt-2">{children}</div>`. Add a one-line comment saying it's the bottom group of a screen's buttons: `mt-auto` pushes it down in a full-height column, and `pt-2` plus the column's 24px gap puts 32px above it.
- **`ScreenHeader`** (no `mark` yet; T07 adds it):
  - Container: `` className={`flex flex-col items-center ${size === "hero" ? "gap-4" : "gap-3"} text-center text-ink`} ``
  - Emoji lead: `<div aria-hidden className="text-5xl leading-none">{emoji}</div>` (48px; was `text-7xl`).
  - Heading: `className={size === "hero" ? "type-hero" : "text-title"}`. Balance comes from the global `h1, h2` rule (T01).
  - Subtitle: unchanged (`text-body text-ink-muted`).
  - Props unchanged: `title`, `emoji?`, `subtitle?`, `size?`, `level?`, and no `className`.

## Files
- Modify: `src/app/s/[code]/views/ui.tsx`
- Create: `src/app/s/[code]/views/ui-tide.test.ts`

## Steps
1. Write `ui-tide.test.ts` (below) and watch it fail.
2. Change `ui.tsx` as designed.
3. Run `npm run check`, `npm test` and `npm run build`.
4. In the built CSS (`.next/static/css/*.css`), confirm that:
   - `.min-h-\(--size-button\)` compiles to `min-height: var(--size-button)`;
   - `.active\:scale-96:active` comes **before** `.disabled\:scale-100:disabled`;
   - both come before the `@media (prefers-reduced-motion: reduce)` rule for `motion-reduce:scale-100`;
   - `.type-hero` now exists.

   Record what you saw in the notes. If the order is different, use `disabled:active:scale-100` and `motion-reduce:active:scale-100` instead, and say so in the notes.

## Tests
`src/app/s/[code]/views/ui-tide.test.ts` (source test, `readFileSync` of `./ui.tsx`):
- **"R25: primary is solid cobalt with the button shadow"**: the `primaryButton` literal (match `/const primaryButton =\s*"([^"]*)"/`):
  - contains `bg-brand`, `text-on-brand`, `shadow-(--shadow-button)`, `min-h-(--size-button)`, `rounded-pill`, `w-full` and `text-button`;
  - contains none of `bg-linear`, `from-`, `to-brand-end` or `brand-end`.
- **"R25: secondary and danger rings"**:
  - secondary contains `border-[1.5px]`, `border-line-strong`, `bg-transparent` and `text-ink`;
  - danger contains `border-2`, `border-danger` and `text-danger`, and no `bg-danger`;
  - neither contains `shadow-`.
- **"R25/R21: every variant presses on the spring and dims when pending"**: each of the three literals contains `duration-(--dur-press)`, `ease-spring`, `active:scale-96`, `disabled:scale-100`, `disabled:opacity-60` and `motion-reduce:scale-100`, and none matches `/duration-\d/`.
- **"AT26: Buttons are never underlined"**: none of the three literals contains `underline`.
- **"R23: ScreenActions is the bottom group"**:
  - the file contains `export function ScreenActions({ children }: { children: ReactNode })` and `"mt-auto flex w-full flex-col gap-3 pt-2"`;
  - the `ScreenActions` signature has no `className`.
- **"R26: header lead and type"**: the file contains `text-5xl leading-none`, `"type-hero"`, `"text-title"` and `text-body text-ink-muted`, and doesn't contain `text-7xl`. The `ScreenHeader` props slice (from `export function ScreenHeader` to `}) {`) has no `className`.

Manual (in the PR, under M1 and M7): buttons are 58px tall, primary is solid cobalt, secondary is outlined, danger is a red outline, the press bounces, and there's no press with reduced motion.

## Done when
- [x] `npm run check` passes
- [x] `npm test` passes (including the unchanged `account-copy.test.ts`)
- [x] `npm run build` passes; CSS order checked and noted
- [x] One commit: `T02: Buttons, ScreenHeader and ScreenActions`
- [x] `Status:` set to `done`

## Out of scope
- Using `ScreenActions` anywhere (T03, T07, T09–T12).
- The Tide mark and `mark` prop (T07).
- `MyPlansLink` and other text links: they stay underlined links, unchanged.

## Notes / blocked reason

Built CSS check: `.min-h-\(--size-button\)` compiles to `min-height:var(--size-button)`; `.active\:scale-96:active` (offset 39271) comes before `.disabled\:scale-100:disabled` (39389), both before `motion-reduce:scale-100` (41316, in the reduced-motion media rule); `.type-hero` exists. The designed order held, so no `disabled:active:` variants were needed. No deviations; no files outside the list.
