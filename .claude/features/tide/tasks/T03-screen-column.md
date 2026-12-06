# T03: Screen column and thumb-first frame

Feature: tide
Status: done
Model: sonnet
Depends on: T02
Parallel group: C
Covers: R22, R23 (frame, and `SetupLauncher`'s bottom group: landing, dead ends, results button), AT8 (column part), AT23 (manual)

## Goal
Every screen uses one Tide column: a centred column at most 400px wide, with a 28px gutter and 48px top and bottom padding, each plus the safe-area inset. Content starts at the top. `SetupLauncher` puts its button (and `before`/`after`) in a bottom `ScreenActions` group, so the landing page, dead ends and results get thumb-first buttons.

This touches nine small files, each with a one-line or wrapper-only change.

## Context to read first
- `CLAUDE.md`: *Next 16 gotchas* (bottom nav is per page; `viewportFit: "cover"`; never render the nav under `/s`).
- `.claude/features/tide/spec.md`: R22, R23, AT8.
- `reference/brand-book.md` (*Spacing and layout*), and the `.td-screen-col` and `.td-screen-actions` rules in `reference/components/bundle.css` (reference only).
- `src/app/shell/column.ts`, `src/app/shell/shell-pages.test.ts`, `src/app/shell/landing-shell.test.ts`, `src/app/setup/setup-flow.tsx`, `src/app/s/[code]/views/ui.tsx` (`ScreenActions` from T02).
- The six pages: `src/app/page.tsx`, `src/app/s/[code]/page.tsx`, `src/app/account/page.tsx`, `src/app/account/interests/page.tsx`, `src/app/account/plans/page.tsx`, `src/app/account/profiles/page.tsx`.
- Tests that must stay green unchanged and constrain `results.tsx`/`setup-flow.tsx`:
  - `src/app/s/[code]/views/setup-summary.test.ts` (`<SetupLauncher[^>]*>\s*\{summaryEl\}`);
  - `src/app/setup/setup-copy.test.ts` (the launcher slice must not contain `mixIn`).

## Design (copied from plan.md)
`src/app/shell/column.ts` gains two exports (`SHELL_COLUMN` is unchanged):
- `export const SCREEN_MAIN = "mx-auto flex w-full max-w-(--size-column) flex-1 flex-col items-center pt-[calc(--spacing(12)+env(safe-area-inset-top,0px))] pr-[calc(--spacing(7)+env(safe-area-inset-right,0px))] pb-[calc(--spacing(12)+env(safe-area-inset-bottom,0px))] pl-[calc(--spacing(7)+env(safe-area-inset-left,0px))] text-center";`
- `export const SCREEN_BODY = "flex w-full flex-1 flex-col items-center gap-6";`

Add a one-line comment: the column every screen uses. It's a plain module so both server pages and client code can import the strings.

In each of the six pages, replace:
- `<main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">` with `<main className={SCREEN_MAIN}>`;
- the inner `<div className="flex w-full max-w-sm flex-col items-center gap-6">` with `<div className={SCREEN_BODY}>`.

Import both from `@/app/shell/column` (`src/app/page.tsx` may use `./shell/column`). Nothing else in the pages changes. Keep `<Suspense>`, the fallbacks and the shells exactly as they are.

`SetupLauncher` (`src/app/setup/setup-flow.tsx`):
- New optional prop `before?: ReactNode`.
- The closed render becomes:
  ```tsx
  <>
    {children}
    <ScreenActions>
      {before}
      <Button type="button" onClick={() => {
          setOpen(true);
          opened();
        }}>
        {label}
      </Button>
      {after}
    </ScreenActions>
  </>
  ```
- Import `ScreenActions` from `../s/[code]/views/ui`.
- The `onClick` body stays byte-identical (`landing-shell.test.ts` matches `onClick=\{\(\) => \{\s*setOpen\(true\);\s*opened\(\);\s*\}\}`).

## Files
- Modify: `src/app/shell/column.ts`, the six pages listed above, `src/app/setup/setup-flow.tsx`, `src/app/shell/shell-pages.test.ts`, `src/app/shell/landing-shell.test.ts`

## Steps
1. Update the two tests (below) and watch them fail.
2. Add the constants, change the six pages and `SetupLauncher`.
3. Run `npm run check`, `npm test` and `npm run build`. In the built CSS, confirm `safe-area-inset-left` and `safe-area-inset-top` appear. That proves the arbitrary `calc(--spacing(N)+env(…))` compiled. If they don't, use `calc(3rem+env(...))` and `calc(1.75rem+env(...))` and update the test strings.
4. Run `npm run dev` and look at `/` and `/s/doesnotexist` at 390 × 844. "Start" and "Start a new one" sit at the bottom of the column. Note it in the PR's manual list (M11).

## Tests
- **`src/app/shell/shell-pages.test.ts`** (amend):
  - Replace the `MAIN` constant with checks that each page contains `<main className={SCREEN_MAIN}>` and `<div className={SCREEN_BODY}>`, imported from the column module.
  - Add **"AT8: the Tide column"**, which reads `src/app/shell/column.ts` and asserts `SCREEN_MAIN`:
    - contains `max-w-(--size-column)`, `mx-auto`, `flex-1`, `flex-col`, `pt-[calc(--spacing(12)+env(safe-area-inset-top,0px))]`, `pb-[calc(--spacing(12)+env(safe-area-inset-bottom,0px))]`, `pl-[calc(--spacing(7)+env(safe-area-inset-left,0px))]` and `pr-[calc(--spacing(7)+env(safe-area-inset-right,0px))]`;
    - contains neither `justify-center` nor `max-w-sm`.

    It also asserts `SCREEN_BODY` is exactly `"flex w-full flex-1 flex-col items-center gap-6"`.
  - Add the session page to the "every page uses the column" check: `src/app/s/[code]/page.tsx` contains `<main className={SCREEN_MAIN}>`.
  - Every other test in the file stays as it is (shell order, Suspense order, one nav per screen, uncached).
- **`src/app/shell/landing-shell.test.ts`** (amend; owner decision 1, 2026-12-04):
  - In "landing renders the nav and keeps the hero", replace the pinned `<main className="…">` string with `<main className={SCREEN_MAIN}>`. Keep every other pin. `emoji="🎲"` stays until T07.
  - In "the My Plans link sits below Start", change `/<\/Button>\s*\{after\}\s*<\/>/` to `/<\/Button>\s*\{after\}\s*<\/ScreenActions>/`, and add `expect(flow).toMatch(/<ScreenActions>\s*\{before\}\s*<Button/)`.
- Unchanged and must stay green: `setup-summary.test.ts`, `setup-copy.test.ts`, `save-copy.test.ts`, `plan-copy.test.ts`, `shell-scan.test.ts`, `accounts-separation.test.ts` (`column.ts` must not contain the word "account").

Manual (PR, M11): at 320 × 568 and 390 × 844, landing, dead ends and results show content from the top and buttons at the bottom, and nothing scrolls sideways at 320px.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes; safe-area calc confirmed in CSS
- [ ] One commit: `T03: Screen column and thumb-first frame`
- [ ] `Status:` set to `done`

## Out of scope
- Wrapping any view's own buttons in `ScreenActions` (T07, T09–T12).
- Using `before` from results (T07).
- The landing mark and `tall:` spacing (T07).

## Notes / blocked reason
Built as designed. Built CSS contains the compiled `calc(calc(var(--spacing) * 12) + env(safe-area-inset-top,0px))` and left/right/bottom equivalents. The manual look at 390 x 844 and 320 x 568 (M11) was not done here.
