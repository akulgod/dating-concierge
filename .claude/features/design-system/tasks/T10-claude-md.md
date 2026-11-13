# T10: CLAUDE.md: design-system rules (R17)

Feature: design-system
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T09
Parallel group: E
Covers: AT18

## Goal
CLAUDE.md tells every future session about the design system:
- where the snapshot lives, and that the committed snapshot wins;
- that styling uses tokens only, and how that's enforced;
- the font;
- that the theme follows the system setting with no toggle;
- where the ported components live.

## Context to read first
- `CLAUDE.md` (all of it: keep its tone and density; short bullets)
- `.claude/features/design-system/spec.md`: R1, A1, R2, R5, R17, AT18
- `.claude/features/design-system/plan.md`: *Design summary*, *Tokens*, *UI: component ports*, decisions P1–P5
- The final `src/app/globals.css`, `src/app/layout.tsx` and `src/app/s/[code]/views/ui.tsx` (to describe what is really there)

## Design (copied from plan.md)
**1. Under `## Current status`**, add one bullet after the preferences line: `The design-system restyle ("Swipe it out": tokens, dark theme, Bricolage Grotesque) is built on this branch; its spec and plan are in `.claude/features/design-system/`.`

**2. Add a new section `## Design system ("Swipe it out")`** directly after `## Stack & architecture`, with these bullets. Reword them only to fit CLAUDE.md's style; keep every fact.
- **Source of truth:** the snapshot in `.claude/features/design-system/reference/` (`brand-book.md`, `tokens.json`, `components/*.md`).
  - If it disagrees with the live claude.ai artifact, the committed snapshot wins for builds (spec A1).
  - Design changes arrive as a refreshed snapshot, committed in the PR that uses it.
  - `components/bundle.css` / `bundle.js` are a reference implementation: port them, never import or load them, because they pull Google Fonts and React from third parties.
- **Tokens only:** every colour and shadow comes from a token in `src/app/globals.css`. Light values are in `@theme static`, and dark values in `@media (prefers-color-scheme: dark) { :root { … } }`.
  - Use `bg-surface` / `-raised` / `-sunken`, `text-ink`, `text-ink-muted`, `text-danger`, `from-brand to-brand-end`, `rounded-card`, `text-title` and the like.
  - Never use Tailwind palette colours, `white`/`black` (except `on-brand`), hex/rgb/oklch literals in components, opacity-faded text (`text-ink/70`) or `dark:` variants.
  - Tailwind's default colour, radius and shadow scales are reset, so such classes produce no CSS.
  - `src/app/design-tokens.test.ts` checks parity with `tokens.json`, and `src/app/design-system-scan.test.ts` scans `src/app/`.
  - To change a token, refresh the snapshot first, then `globals.css`.
- **Shadows** sit outside `@theme`, because Tailwind bakes `@theme` shadows into the utility, which breaks dark mode. Use `shadow-(--shadow-card)` and `shadow-(--shadow-button)`.
- **Font:** Bricolage Grotesque via `next/font/google` in `src/app/layout.tsx`, with the `opsz` axis. It's self-hosted at build time, so the browser never requests it from Google. Geist was removed. Never add a font `<link>` or `@import`.
- **Theme:** follows the system `prefers-color-scheme`, with no toggle. `html` sets `color-scheme: light dark` and the `surface` background, so the first paint and overscroll match.
- **Focus:** one global `:focus-visible` rule draws the 3px `focus` ring with a 2px offset. Don't add per-component focus classes or `outline-none`.
- **Components** (ported from the snapshot; no `className` prop; the caller owns every string):
  - `views/ui.tsx`: `PrimaryButton`, `PrimaryLink`, `SecondaryButton`, `ScreenHeader`;
  - `views/activity-card.tsx`: `ActivityCard`, `Chip`, `categoryArt`;
  - `views/action-button.tsx`, `views/pick-tile.tsx`, `views/text-field.tsx`;
  - `views/share-controls.tsx` (the LinkBox);
  - the result rows in `views/results.tsx`.

  `picks-copy.test.ts` reads `picks-form.tsx`, so picks strings stay in that file.

**3. Under `## Workflow (every change)`, step 7 *Learn*:** no change needed.

## Files
- Modify: `CLAUDE.md`

## Steps
1. Edit `CLAUDE.md` as designed. Touch only the two places above.
2. Run the greps under *Done when*.

## Tests
No code. AT18 is checked by grep and by review in the PR.

## Done when
- [ ] Each of these prints at least one line:
  - `grep -F '.claude/features/design-system/reference/' CLAUDE.md`
  - `grep -Fi 'snapshot wins' CLAUDE.md`
  - `grep -F 'Tokens only' CLAUDE.md`
  - `grep -F 'Bricolage Grotesque' CLAUDE.md`
  - `grep -F 'next/font/google' CLAUDE.md`
  - `grep -F 'Geist was removed' CLAUDE.md`
  - `grep -F 'prefers-color-scheme' CLAUDE.md`
  - `grep -F 'no toggle' CLAUDE.md`
  - `grep -F 'shadow-(--shadow-card)' CLAUDE.md`
- [ ] `git diff --stat` shows only `CLAUDE.md` and this task file
- [ ] `npm run check` passes
- [ ] One commit on the feature branch: `T10: CLAUDE.md: design-system rules (R17)`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Editing `reference/README.md`, even though it says "ask the user which wins" (D8: the build doesn't edit `reference/`; spec A1 decides).
- Any change outside CLAUDE.md. That includes `AGENTS.md`, which holds only the Next.js agent-rules block that `next dev` writes, not a copy of CLAUDE.md.

## Notes / blocked reason
