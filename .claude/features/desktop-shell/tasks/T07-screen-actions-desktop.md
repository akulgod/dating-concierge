# T07: ScreenActions follow the content on desktop

Feature: desktop-shell
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01
Covers: AT12 (column part), AT13

## Goal
At ≥ 1024px a screen's trailing buttons sit 32px under its last content instead of at the bottom of the window; below 1024px nothing changes.

## Context to read first
- `CLAUDE.md` (Layout: `SCREEN_MAIN`, `SCREEN_BODY`, `ScreenActions`)
- `src/app/s/[code]/views/ui.tsx` (`ScreenActions`)
- `src/app/screen-column.ts`
- `src/app/s/[code]/views/ui-tide.test.ts` (test "ScreenActions is the bottom group")
- `.claude/features/design-system/reference/components/Button.md` (*Desktop*), `brand-book.md` (*Desktop*: "Actions follow the content")

## Design (copied from plan.md)
- `ScreenActions` class becomes exactly `"mt-auto flex w-full flex-col gap-3 pt-2 desktop:mt-0"`.
- Update its comment to: the group of a screen's buttons; on phones `mt-auto` pushes it to the bottom of the full-height column (thumb-first); on desktop it follows the content; either way `pt-2` plus the column's 24px gap puts 32px above it.
- Stacked, full column width (400px max via the column), same order. `SCREEN_MAIN` is already a centred 400px column with content from the top; no change there.

## Files
- Modify: `src/app/s/[code]/views/ui.tsx`
- Modify: `src/app/s/[code]/views/ui-tide.test.ts`

## Steps
1. Update the test; see it fail.
2. Change the class and comment.
3. `npm run check`, `npm test`, `npm run build`.
4. Manual checks.

## Tests
`src/app/s/[code]/views/ui-tide.test.ts`
- Rename "ScreenActions is the bottom group" to "ScreenActions sits at the bottom on phones and under the content on desktop"; expect `src` to contain `"mt-auto flex w-full flex-col gap-3 pt-2 desktop:mt-0"`; keep the no-`className` signature check; assert `ScreenActions`' class has no other `desktop:` class and no `sm:`/`md:`/`lg:`.
- `src/app/shell/shell-pages.test.ts` "the Tide column" still passes unchanged (proves the column didn't change).

Manual (list in the PR):
1. (AT12) Join screen at 1440 × 900: a 400px column centred horizontally, content from the top, the join button 32px under the content (not at the window's bottom).
2. (AT13) Who setup step (on `/`, Start → through to Who) and the share screen at 1440 × 1000: their buttons sit 32px under the last content, full column width, centred; at 375px they stay at the bottom as on `main`.
3. Spot-check three more `ScreenActions` screens at 1440px (My account signed out, My interests, the friend link page): buttons follow the content; at 375px and 1023px they match `main`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/app/s/[code]/views/ui-tide.test.ts src/app/shell/shell-pages.test.ts` passes
- [ ] `npm test` and `npm run build` pass
- [ ] Manual checks done or listed in the PR as not run
- [ ] One commit on the feature branch: `T07: ScreenActions follow the content on desktop`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any other screen layout change; wide layouts (later specs); `SCREEN_MAIN`/`SCREEN_BODY`.

## Notes / blocked reason
