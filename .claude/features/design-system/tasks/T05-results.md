# T05: Results: rows and headers

Feature: design-system
Status: done
Model: sonnet
Depends on: T02, T03
Parallel group: C (alongside T04, T06, T07, T08)
Covers: AT8 state 9; AT15; R9, R11 (results headings in `title`, D11)

## Goal
The results screen uses `ScreenHeader` and the `ResultRow` port. Matches and near-misses render through the same row function, so the rows are identical and carry no per-person mark. The copy and reading order are unchanged.

## Context to read first
- `CLAUDE.md` (privacy principle 2)
- `.claude/features/design-system/spec.md`: R9, R11, D11, D13, AT15
- `.claude/features/design-system/plan.md`: *UI: component ports* (the rules for every task, and `views/results.tsx`)
- `.claude/features/design-system/reference/components/ResultRow.md`, `ScreenHeader.md` (reference only)
- `src/app/s/[code]/views/results.tsx` (current), `ui.tsx` (T02: `ScreenHeader`), `activity-card.tsx` (T03: `categoryArt`), `src/app/start-button.tsx` (unchanged here)

## Design (copied from plan.md)
`src/app/s/[code]/views/results.tsx`:
- **Imports:** `categoryArt` from `./activity-card` (instead of `GRADIENTS`), and `ScreenHeader` from `./ui` (instead of `Emoji`).
- **`ActivityRows({ items })`** is the only row renderer, used for both lists:
  - `<ul className="flex w-full flex-col gap-3">`;
  - each `<li key={a.id} className="flex items-center gap-4 rounded-md bg-surface-sunken p-3 text-left text-ink">`;
  - art: `<span aria-hidden className={`flex size-14 shrink-0 items-center justify-center rounded-tile text-3xl leading-none ${categoryArt(a.category)}`}>{a.emoji}</span>`;
  - text: `<div className="min-w-0">` containing `<p className="text-row-title">{a.title}</p>` and `<p className="text-body-sm text-ink-muted">{a.blurb}</p>`.
  - No shadow, no border, no per-person input or mark. The signature stays `{ items: DeckActivity[] }`.
- **Matches (`matches.length > 0`):** `<ScreenHeader emoji="🎉" title="You both said yes to:" />`, `<ActivityRows items={matches} />`, `<StartButton label="Start a new one" variant="secondary" />`.
- **No match:**
  - `<ScreenHeader emoji="🤏" title="No perfect match this time." subtitle={nearMisses.length > 0 ? "You were close on these:" : "You didn't overlap on anything this time. Fresh deck?"} />`.
  - With near-misses: `<ActivityRows items={nearMisses} />` then `<p className="text-body-sm text-ink-muted">One of you liked each of these.</p>`.
  - Then `<StartButton label="Swipe again" />`.
- The rendered text and its order must be identical to `main`. A `&apos;` in JSX becomes a straight `'` in the JS string; never a curly `’`.

## Files
- Modify: `src/app/s/[code]/views/results.tsx`

## Steps
1. Implement as designed.
2. Run check, test and build.
3. Run the manual checks.

## Tests
No automated test: markup only, and rendering `ResultsView` in Vitest would import `StartButton` → `actions.ts` → `server-only`. AT15 is manual by spec.

Grep checks:
- `grep -nE '(foreground|zinc|GRADIENTS|Emoji)' 'src/app/s/[code]/views/results.tsx'` prints nothing.
- `grep -c 'ActivityRows items=' 'src/app/s/[code]/views/results.tsx'` prints `2`, so both lists use the same renderer.
- These strings each appear exactly once (`grep -c`): `You both said yes to:`, `No perfect match this time.`, `You were close on these:`, `One of you liked each of these.`, `overlap on anything this time. Fresh deck?`.

**Manual checks** (list them in the PR; two browsers, local Supabase):
1. **AT8 state 9, matches:** both people like the same card.
   - 🎉 and "You both said yes to:" show at `title` size (28px). Not `display`.
   - Each row is a `surface-sunken` well with 16px corners, a 56px art tile with 12px corners, a 17px bold title and a 14px `ink-muted` blurb.
   - "Start a new one" is the secondary outline button.
   - Check in light, dark, 375px and 1280px.
2. **AT8 state 9, zero overlap:** nobody likes anything. 🤏, "No perfect match this time.", then "You didn't overlap on anything this time. Fresh deck?" in `ink-muted`, then the gradient "Swipe again".
3. **AT15 (privacy):** person A likes cards 1 and 2, and person B likes card 3, with no matches.
   - The near-miss rows for 1, 2 and 3 look identical apart from their activity content, and are in deck order.
   - No colour, icon, order or other mark hints at who liked which.
   - The line "One of you liked each of these." shows below them.
   - Inspect the DOM: the three `li` elements have identical `class` attributes.

## Done when
- [ ] `npm test`, `npm run check` and `npm run build` pass
- [ ] All grep checks above pass
- [ ] One commit on the feature branch: `T05: Results: rows and headers`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `start-button.tsx` (T08), `activity-card.tsx` (T03/T09), `page.tsx` and `computeResults`.
- Any match-reveal animation, `display` type or gradient on the results screen (D11).

## Notes / blocked reason
Implemented as designed. Both lists use ActivityRows; near-miss subtitle moved into ScreenHeader, the `{nearMisses.length > 0 && ...}` guard replaces the old ternary (same text and order). `GRADIENTS` alias in activity-card.tsx is now unused; T09 can delete it. Manual checks (AT8 state 9, AT15) left for the PR.
