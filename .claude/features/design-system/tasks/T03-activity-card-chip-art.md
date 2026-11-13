# T03: ActivityCard, Chip and category art

Feature: design-system
Status: done
Model: sonnet
Depends on: T01
Parallel group: B (alongside T02)
Covers: AT8 (card, partial), AT11 (card art and stamps readable, completed in T04); R7 neutral fallback

## Goal
`activity-card.tsx` holds the ported `ActivityCard` and `Chip` and one `categoryArt(category)` helper. The helper returns the token-based category gradient, or the neutral fallback for an unknown category. `results.tsx` keeps working unchanged until T05 switches it to the helper.

## Context to read first
- `CLAUDE.md`
- `.claude/features/design-system/plan.md`: *UI: component ports* (the rules for every task, and `views/activity-card.tsx`), decision P2
- `.claude/features/design-system/reference/components/ActivityCard.md`, `Chip.md`, and `bundle.css` (`.sio-art*`, `.sio-card*`, `.sio-chip`) as reference only
- `src/app/s/[code]/views/activity-card.tsx` (current); `results.tsx`, which imports `GRADIENTS`; `swipe-deck.tsx`, which renders `ActivityCard`
- `src/app/globals.css` (T01's `--color-cat-*` tokens)

## Design (copied from plan.md)
`src/app/s/[code]/views/activity-card.tsx`:
- **`ART` (module-private `Record<string, string>`).** Write each value as a full literal (Tailwind scans source text):
  - `"food-drink": "from-cat-food-from to-cat-food-to"`
  - `entertainment: "from-cat-entertainment-from to-cat-entertainment-to"`
  - `active: "from-cat-active-from to-cat-active-to"`
  - `outdoors: "from-cat-outdoors-from to-cat-outdoors-to"`
  - `culture: "from-cat-culture-from to-cat-culture-to"`
  - `chill: "from-cat-chill-from to-cat-chill-to"`
- **`const ART_FALLBACK = "from-surface-sunken to-line-strong";`** This is the reference's neutral art for an unknown category.
- **`export function categoryArt(category: string): string`** returns `` `bg-linear-135 ${ART[category] ?? ART_FALLBACK}` ``.
- **`export const GRADIENTS = ART;`** A temporary alias, so `results.tsx` (which still uses `bg-gradient-to-br ${GRADIENTS[…] ?? …}`) keeps building and shows the new token colours. T05 stops using it; T09 deletes it. Add a one-line comment saying so.
- **`LABELS`:** unchanged.
- **`export function Chip({ category }: { category: string })`:** `<span className="w-fit rounded-pill bg-surface-sunken px-3 py-1 text-caption text-ink">{LABELS[category] ?? category}</span>`. It's never tappable.
- **`ActivityCard({ activity }: { activity: DeckActivity })`** keeps its signature:
  - outer `<div className="flex h-full w-full flex-col overflow-hidden rounded-card bg-surface-raised text-left text-ink shadow-(--shadow-card) ring-1 ring-line">`;
  - art `<div className={`flex min-h-30 flex-1 items-center justify-center ${categoryArt(activity.category)}`}>` with `<span aria-hidden className="text-8xl leading-none">{activity.emoji}</span>`;
  - body `<div className="flex flex-col gap-2 p-5">`, containing `<h2 className="text-card-title">{activity.title}</h2>`, `<Chip category={activity.category} />` and `<p className="text-body text-ink-muted">{activity.blurb}</p>`.
- The labels and the art map stay in this file under `src/app/`. **Don't** add them to `src/lib/core/categories.ts`: AT6 forbids changes under `src/lib/`.

## Files
- Modify: `src/app/s/[code]/views/activity-card.tsx`

## Steps
1. Implement as designed.
2. Run `npm run check` and `npm run build`, then the checks below.
3. Run the manual checks.

## Tests
No automated test: this is markup only, with no DOM tooling in the repo. T09's scan covers its classes.

Checks with `npm run build`:
- `grep -ho -- '--tw-shadow:var(--shadow-card)' $(find .next/static -name '*.css') | head -1` prints the match.
- `grep -o 'from-cat-chill-from' $(find .next/static -name '*.css') | head -1` prints the match. That proves Tailwind generated the art classes.
- `grep -nE '(pink|orange|violet|fuchsia|lime|emerald|sky|teal|indigo|amber|rose|zinc|foreground)' 'src/app/s/[code]/views/activity-card.tsx'` prints nothing.

**Manual checks** (list them in the PR; open any session's swipe view):
1. **AT8:** in light and dark, the card is `surface-raised` with a 1px `line` ring and a soft shadow, and its corners are 24px.
   - The title is 26px bold `ink`. The chip is a `surface-sunken` pill with 13px `ink` text. The blurb is 17px `ink-muted`.
2. **R7 fallback (review, not UI):** the database's check constraint allows only the six slugs, so an unknown category can't be produced through the app. Verify by reading the code instead: `categoryArt` returns `bg-linear-135 from-surface-sunken to-line-strong` for any key not in `ART`. Optionally, locally and without committing, change one `ART` key, reload, and confirm that card shows the neutral gradient.
3. **AT11 (art):** the six category gradients render. Full check with stamps in T04.

## Done when
- [ ] `npm test`, `npm run check` and `rm -rf .next && npm run build` pass (a stale `.next/` from `main` contains Geist)
- [ ] All three checks above pass
- [ ] `results.tsx` is unmodified and still builds
- [ ] One commit on the feature branch: `T03: ActivityCard, Chip and category art`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `results.tsx` (T05) and `swipe-deck.tsx` (T04).
- Deleting `GRADIENTS` (T09).
- Any change under `src/lib/`.

## Notes / blocked reason

No deviations. Only activity-card.tsx changed. Manual UI checks (AT8, R7 by code reading, AT11 art) left for the PR.
