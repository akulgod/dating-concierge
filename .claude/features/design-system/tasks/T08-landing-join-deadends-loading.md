# T08: Landing, join, dead ends and Loading fallback

Feature: design-system
Status: done
Model: sonnet
Depends on: T02
Parallel group: C (alongside T04, T05, T06, T07)
Covers: AT8 states 1, 2, 10, 11; R6 (button roles), R11 (`display` only on the landing hero), R14 (start error)

## Goal
These screens use `ScreenHeader` and token styles:
- the landing page, with "Can't decide what to do?" in `display`, the only `display` text in the app;
- the join screen;
- the not-found, expired and full screens;
- `StartButton`, with its error in `danger` and its secondary variant as `SecondaryButton`;
- the `/s/[code]` `Loading…` fallback.

Copy and behaviour are unchanged.

## Context to read first
- `CLAUDE.md` (*Next 16 gotchas*: Suspense fallback, the view streams in after the first HTML)
- `.claude/features/design-system/spec.md`: D9, D10, D13, D14, R6, R11, R14
- `.claude/features/design-system/plan.md`: *UI: component ports* (the rules for every task, and the T08 section), *Layout*
- `.claude/features/design-system/reference/components/ScreenHeader.md`, `Button.md` (reference only)
- `src/app/page.tsx`, `src/app/start-button.tsx`, `src/app/s/[code]/views/join.tsx`, `dead-end.tsx`, `src/app/s/[code]/page.tsx`, `ui.tsx` (T02)

## Design (copied from plan.md)
- **`src/app/page.tsx`:** keep `<main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">` and `<div className="flex w-full max-w-sm flex-col items-center gap-6">`. Inside the div:
  ```
  <ScreenHeader size="hero" emoji="🎲" title="Can't decide what to do?" subtitle="Swipe it out." />
  <StartButton />
  ```
  Import `ScreenHeader` from `./s/[code]/views/ui`. There's no wordmark and no new content (D9, D10).
- **`src/app/start-button.tsx`:** the logic is unchanged.
  - The import becomes `PrimaryButton, SecondaryButton` (no longer `secondaryButton`).
  - The secondary branch becomes `<SecondaryButton type="submit" disabled={pending}>{pending ? "Starting…" : label}</SecondaryButton>`.
  - The error becomes `<p role="alert" className="text-body-sm text-danger">{state.error}</p>`.
  - The form wrapper is unchanged.
- **`src/app/s/[code]/views/join.tsx`:**
  ```
  <ScreenHeader emoji="🎲" title="Someone wants to decide what to do with you."
    subtitle={<>Pick what you&apos;re into, swipe a few ideas; you&apos;ll only see what you <em>both</em> like.</>} />
  <form action={joinSession.bind(null, code)} className="w-full">
    <PrimaryButton type="submit">Join</PrimaryButton>
  </form>
  ```
  The form is unchanged; import `ScreenHeader` instead of `Emoji`.
- **`src/app/s/[code]/views/dead-end.tsx`:** `DeadEnd` renders `<ScreenHeader emoji={emoji} title={title} subtitle={children} />` followed by the existing comment and `<PrimaryLink href="/">Start a new one</PrimaryLink>`. The three exported views and their strings are unchanged.
- **`src/app/s/[code]/page.tsx`:** change only the fallback, to `<Suspense fallback={<p className="text-body text-ink-muted">Loading…</p>}>`. The comments, wrappers, `SessionScreen` and the switch are unchanged.

The rendered text is byte-identical to `main`. `&apos;` in JSX text stays as is; in a JS string it becomes a straight `'`.

## Files
- Modify: `src/app/page.tsx`, `src/app/start-button.tsx`, `src/app/s/[code]/views/join.tsx`, `src/app/s/[code]/views/dead-end.tsx`, `src/app/s/[code]/page.tsx`

## Steps
1. Implement as designed.
2. Run check, test and build, then the grep checks.
3. Run the manual checks.

## Tests
No automated test: markup only, with no DOM tooling. T09's scan covers the token rules.

Grep checks:
- `grep -nE '(foreground|red-|secondaryButton|Emoji|text-3xl|font-semibold)' src/app/page.tsx src/app/start-button.tsx 'src/app/s/[code]/views/join.tsx' 'src/app/s/[code]/views/dead-end.tsx' 'src/app/s/[code]/page.tsx'` prints nothing.
- `grep -rn 'size="hero"' src/app` prints exactly one line, in `src/app/page.tsx` (R11).
- `git diff main -- ':(literal)src/app/s/[code]/page.tsx'` changes exactly one line, the `fallback`.
- **Copy is byte-identical (R15).** Each of these prints `1`, which catches `...` typed for `…` (U+2026) and `’` typed for `'`:
  - `grep -cF "Can't decide what to do?" src/app/page.tsx`
  - `grep -cF '"Swipe it out."' src/app/page.tsx`
  - `grep -cF 'Someone wants to decide what to do with you.' 'src/app/s/[code]/views/join.tsx'`
  - `grep -cF 'Pick what you&apos;re into, swipe a few ideas; you&apos;ll only see what you <em>both</em> like.' 'src/app/s/[code]/views/join.tsx'`
  - `grep -cF "We couldn't find that link." 'src/app/s/[code]/views/dead-end.tsx'`, after keeping the existing `title="…"` attribute strings exactly as on `main`. The three titles and their `children` text in `dead-end.tsx` must be unchanged, so `git diff main -- ':(literal)src/app/s/[code]/views/dead-end.tsx'` shows no changed line inside `NotFoundView`, `ExpiredView` or `FullView`.
  - `grep -cF 'Loading…' 'src/app/s/[code]/page.tsx'`
  - `grep -cF '"Starting…"' src/app/start-button.tsx` prints `2`: one in the primary branch and one in the secondary.
- `grep -n '’' src/app/page.tsx src/app/start-button.tsx 'src/app/s/[code]/views/join.tsx' 'src/app/s/[code]/views/dead-end.tsx' 'src/app/s/[code]/page.tsx'` prints nothing.

**Manual checks** (list them in the PR; light and dark, 375 × 667 and 1280 × 800):
1. **AT8 state 1, landing:**
   - 🎲, then "Can't decide what to do?" at 44px extra-bold (`display`), then "Swipe it out." in 17px `ink-muted`, then the gradient "Start". The page background is `surface`.
   - Stop local Supabase (`npx supabase stop`) and tap Start: "Something went wrong. Try again?" shows in `danger` below the button. Restart Supabase.
2. **AT8 state 2, join:** open a fresh session link in a second browser. 🎲, the heading at `title` size, the subtitle in `ink-muted` with *both* in italics, and a gradient "Join".
3. **AT8 state 10:**
   - **Not found:** visit `/s/doesnotexist123`. 🔍 "We couldn't find that link." with its subtitle and a gradient "Start a new one".
   - **Expired:** in psql, run `update sessions set created_at = now() - interval '8 days', expires_at = now() - interval '1 minute' where code = '<code>';`, then reload. You get ⌛ and its copy.
   - **Full:** open a session that already has two people in a third browser. You get 👯 and its copy.
4. **AT8 state 11, Loading:** throttle DevTools to "Slow 3G" and load a session link. "Loading…" shows in 17px `ink-muted`, centred in the column, on a `surface` background (dark in dark mode).
5. **R6:** on each of these screens at most one gradient button shows.

## Done when
- [ ] `npm test`, `npm run check` and `npm run build` pass
- [ ] All grep checks above pass
- [ ] One commit on the feature branch: `T08: Landing, join, dead ends and Loading fallback`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `src/app/actions.ts`, `createSession`, `joinSession`, `loadSessionView` and `metadata`.
- Any wordmark, logo, favicon or new landing content (D9, D10).
- `results.tsx` (T05) even though it renders `StartButton`.

## Notes / blocked reason
Implemented as designed; no deviations. check, test (233) and build pass; grep checks pass. Manual checks (AT8 states 1, 2, 10, 11) left for the PR.
