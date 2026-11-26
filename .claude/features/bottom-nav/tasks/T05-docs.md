# T05: Docs: CLAUDE.md and the accounts spec amendment

Feature: bottom-nav
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T03, T04
Covers: none directly (records the design, the D7 amendment and the manual checks)

## Goal
CLAUDE.md describes the app shell so future sessions put new shell screens and components in the right place. The accounts spec records that bottom-nav D7 amends its R1, A1 and AT1.

## Context to read first
- `CLAUDE.md` (whole file)
- `.claude/features/bottom-nav/plan.md` (*Design summary*, *Deliberate test amendments*, *Decisions & risks*, *Manual checks*)
- `.claude/features/accounts/spec.md` (R1, AT1, A1, *History*)
- The code from T01 to T04 under `src/app/shell/` and `src/lib/core/nav.ts`

## Design (copied from plan.md)
- The nav lives in `src/app/shell/` (`bottom-nav.tsx` `BottomNav`, `app-nav.tsx` `AppNav` and `AppShell`, `landing-shell.tsx` `LandingShell` and `useSetupOpened`, `column.ts` `SHELL_COLUMN`), with the items and current-tab rule in `src/lib/core/nav.ts` (`NAV_ITEMS`, `markCurrent`, `NavHref`). It's not under `src/app/s/[code]/views/`, because session code never mentions accounts.
- Pages that show it: `/` (in `LandingShell`, nav hidden from "Start" and reset when Next hides the page), `/account` and `/account/interests` (in `AppShell`, outside `<Suspense>`). Never under `/s`, enforced by `src/app/shell/shell-scan.test.ts`.
- Root viewport `viewportFit: "cover"`: `env(safe-area-inset-*)` is non-zero app-wide, so anything pinned to an edge must pad with `env()`.
- Tabs are `next/link` with `prefetch={false}`. The nav is a server component and reads nothing.
- D7: the landing "Account" link is gone; the "My account" tab replaces it.

## Files
- Modify: `CLAUDE.md`, `.claude/features/accounts/spec.md`

## Steps
1. CLAUDE.md, *Current status*: add a paragraph in the style of the others: "Bottom nav (Plans, My interests and My account tabs on `/`, `/account` and `/account/interests`; never on session screens or during setup; replaces the landing "Account" link) is built on this branch; its spec and plan are in `.claude/features/bottom-nav/`. Deploy: merge."
2. CLAUDE.md, *Stack & architecture*: under `src/lib/core/`, add `nav.ts` (`NAV_ITEMS`, `markCurrent`). Under the accounts bullets, change any wording that says the landing page has an "Account" link (search `grep -n "Account" CLAUDE.md`) to the My account tab.
3. CLAUDE.md, *Design system → Components*: add a bullet saying the app shell is in `src/app/shell/`, not `views/`, because session code never mentions accounts. List `bottom-nav.tsx` (`BottomNav`: the app's only drawn icons, inline SVG; no `className`), `app-nav.tsx` (`AppNav`, `AppShell`), `landing-shell.tsx` and `column.ts`.
4. CLAUDE.md, *Next 16 gotchas*: add one bullet: "**The bottom nav is per page.** A screen that shows it wraps its `<main>` in `AppShell` (or `LandingShell` on `/`), outside `<Suspense>`, with a literal `current`. Never render it under `/s` or in the root layout (`shell-scan.test.ts`). A new tab needs its `NAV_ITEMS` entry, and an account screen still needs its own proxy-matcher entry by name. `viewportFit: "cover"` is set app-wide, so anything pinned to a screen edge pads with `env(safe-area-inset-*)`. The landing page resets to setup-closed whenever Next hides it."
5. `.claude/features/accounts/spec.md`: append to *History*: "2026-11-26 amended by bottom-nav D7: the landing page's "Account" link (R1, A1, AT1) is replaced by the bottom nav's "My account" tab; the static-landing check in `accounts-separation.test.ts` now checks the landing page renders the nav and has no separate link." Don't change `Status:` or any requirement text.
6. Run `npm run check` and `npm test` (no code changed, but the Stop hook runs lint).

## Tests
- No new tests. `npm test` must stay green.
- Manual: none. The PR lists M1 to M9 from `plan.md` as manual checks; flag M7 step 4 (production analytics) as after merge and M8 as needing a notched iPhone or the iOS Simulator.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `grep -n "src/app/shell" CLAUDE.md` shows the new component and gotcha lines
- [ ] One commit on the feature branch: `T05: Docs: CLAUDE.md and the accounts spec amendment`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Changing the bottom-nav spec or plan status (the main session does that).
- Any code change.

## Notes / blocked reason
Docs only. CLAUDE.md had no landing "Account" link wording to change, so step 2 only added the nav.ts entry.
