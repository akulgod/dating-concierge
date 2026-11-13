# T02: Shared primitives: buttons and ScreenHeader

Feature: design-system
Status: done
Model: sonnet
Depends on: T01
Parallel group: B (alongside T03)
Covers: AT8 (button look, partial), AT13 (button focus and size, partial); prerequisite for T04–T08

## Goal
`src/app/s/[code]/views/ui.tsx` holds the ported `Button` (primary gradient and secondary outline, as button or link) and `ScreenHeader`, styled only with tokens. Every current export keeps working with the same signature, so screens that haven't been ported still build.

## Context to read first
- `CLAUDE.md` (*Next 16 gotchas*: views in `views/<view>.tsx`)
- `.claude/features/design-system/plan.md`: *UI: component ports* (the rules for every task, and `views/ui.tsx`), decision P2
- `.claude/features/design-system/reference/components/Button.md`, `ScreenHeader.md`, and `bundle.css` (`.sio-btn*`, `.sio-header*`) as the visual reference only. Never import or copy it.
- `src/app/s/[code]/views/ui.tsx` (current) and its consumers: `src/app/start-button.tsx`, `share-controls.tsx`, `finish-swiping.tsx`, `join.tsx`, `dead-end.tsx`
- `src/app/globals.css` (T01's tokens)

## Design (copied from plan.md)
`src/app/s/[code]/views/ui.tsx`:
- **`primaryButton` (module-private string):** `flex w-full min-h-12 items-center justify-center rounded-pill bg-linear-to-r from-brand to-brand-end px-8 py-4 text-center text-button text-on-brand shadow-(--shadow-button) transition-transform duration-120 ease-out active:scale-95 disabled:opacity-50 disabled:active:scale-100`.
- **`export const secondaryButton` (kept exported until T09):** `flex w-full min-h-12 items-center justify-center rounded-pill border-2 border-line-strong bg-transparent px-8 py-3 text-center text-button text-ink transition-transform duration-120 ease-out active:scale-95 disabled:opacity-50 disabled:active:scale-100`.
- **`PrimaryButton(props: Omit<ComponentProps<"button">, "className">)`:** unchanged signature, using `primaryButton`.
- **`PrimaryLink(props: Omit<ComponentProps<typeof Link>, "className">)`:** unchanged signature, using `primaryButton`.
- **New: `export function SecondaryButton(props: Omit<ComponentProps<"button">, "className">)`.** It renders `<button type="button" {...props} className={secondaryButton} />`. `type` defaults to `"button"`; callers may pass `type="submit"`.
- **New: `export function ScreenHeader({ title, emoji, subtitle, size = "screen", level = 1 }: { title: ReactNode; emoji?: string; subtitle?: ReactNode; size?: "screen" | "hero"; level?: 1 | 2 })`:**
  - `<div className="flex flex-col items-center gap-3 text-center text-ink">`;
  - `{emoji && <div aria-hidden className="text-7xl leading-none">{emoji}</div>}`;
  - the heading: `level === 2 ? <h2> : <h1>`, with `className={size === "hero" ? "text-display" : "text-title"}`;
  - `{subtitle && <p className="text-body text-ink-muted">{subtitle}</p>}`.
  - It takes no `className` (the components take none, per the brand book).
- **`Emoji`:** keep the export and change its class to `text-7xl leading-none`. T09 deletes it once unused.
- Keep the top comment, and keep the existing comment on `PrimaryButton` about the fixed styling.

The focus ring comes from T01's global `:focus-visible` rule. Add no focus classes.

## Files
- Modify: `src/app/s/[code]/views/ui.tsx`

## Steps
1. Restyle and add the components as designed.
2. Run `npm run check` and `npm run build`, then the built-CSS check below.
3. Run the manual checks on `/` (the Start button is a `PrimaryButton`; the landing heading isn't ported until T08).

## Tests
No automated test: this is pure markup with no logic, and the repo has no DOM test tooling (adding any needs the user's OK). The source-scan test in T09 covers the token rules for this file.

Checks with `npm run build`:
- `grep -ho -- '--tw-shadow:var(--shadow-button)' $(find .next/static -name '*.css') | head -1` prints the match. That proves the shadow follows the dark override (P2).
- `grep -nE '(pink|orange|white|foreground)' 'src/app/s/[code]/views/ui.tsx'` prints nothing.

**Manual checks** (list them in the PR):
1. **AT8 / R6:** on `/` in light and dark:
   - "Start" is a full-width pill with the pink to tangerine gradient, white 19px bold label and soft shadow;
   - it shrinks slightly when pressed;
   - while pending it reads "Starting…" at 50% opacity.
2. **AT13:** Tab to "Start". A 3px ring in `focus` colour shows with a 2px gap, in both themes. DevTools shows the button at least 48px tall.

## Done when
- [ ] `npm test`, `npm run check` and `rm -rf .next && npm run build` pass (a stale `.next/` from `main` contains Geist)
- [ ] Both built-CSS and grep checks above pass
- [ ] Every previous export (`Emoji`, `PrimaryButton`, `PrimaryLink`, `secondaryButton`) still exists with the same signature
- [ ] One commit on the feature branch: `T02: Shared primitives: buttons and ScreenHeader`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Switching any screen to `ScreenHeader` or `SecondaryButton` (T04–T08).
- Deleting `Emoji` or un-exporting `secondaryButton` (T09).
- Any copy change, `className` prop, `dark:` variant or per-component focus class.

## Notes / blocked reason
Only `views/ui.tsx` changed. Manual checks 1 and 2 (AT8, AT13) are for the PR. `Emoji` and `secondaryButton` are kept until T09.
