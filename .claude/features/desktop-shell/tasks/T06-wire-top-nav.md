# T06: Wire TopNav into the shells and hide BottomNav on desktop

Feature: desktop-shell
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T05
Covers: AT2, AT6, AT7, AT8, AT9, AT10, AT11

## Goal
The five nav screens render both nav forms (`TopNav` first, `BottomNav` last); CSS shows `TopNav` at ≥ 1024px and `BottomNav` below; both hide while setup is open; neither appears under `/s`, `/f`, the setup or the root layout.

## Context to read first
- `CLAUDE.md` ("The bottom nav is per page"; "An account page may host the setup"; landing gotchas)
- `src/app/shell/app-nav.tsx`, `landing-shell.tsx`, `bottom-nav.tsx`, `top-nav.tsx` (T05)
- `src/app/page.tsx`, `src/app/account/profiles/page.tsx`, `src/app/account/page.tsx`, `src/app/account/interests/page.tsx`, `src/app/account/plans/page.tsx`
- Tests: `src/app/shell/shell-scan.test.ts`, `shell-pages.test.ts`, `landing-shell.test.ts`, `src/app/accounts-separation.test.ts` (around line 70: landing checks; `S` list includes `src/app/page.tsx`)

## Design (copied from plan.md)
- `app-nav.tsx`:
  - `import { NAV_HOME, NAV_ITEMS, type NavHref } from "@/lib/core/nav";` and `import { TopNav } from "./top-nav";`
  - `export function AppTopNav({ current }: { current: NavHref }) { return <TopNav label="Main" items={NAV_ITEMS} current={current} home={NAV_HOME} />; }`
  - `AppNav` unchanged.
  - `AppShell` renders, inside `<div className={SHELL_COLUMN}>`: `<AppTopNav current={current} />`, `{children}`, `<AppNav current={current} />` in that order.
- `landing-shell.tsx`: `LandingShell` and `Shell` take `{ top, nav, children }: { top: ReactNode; nav: ReactNode; children: ReactNode }`; `LandingShell` passes `top` through to `Shell`; `Shell` renders `{setupOpen ? null : top}`, `{children}`, `{setupOpen ? null : nav}` in that order. Nothing else changes (contexts, re-key on hide, `SetupShell` alias). Update the comment above `LandingShell` only if it mentions the nav.
- `src/app/page.tsx`: import `AppTopNav` alongside `AppNav` from `./shell/app-nav`; `<LandingShell top={<AppTopNav current="/" />} nav={<AppNav current="/" />}>`.
- `src/app/account/profiles/page.tsx`: import `AppTopNav`; `<SetupShell top={<AppTopNav current="/account/profiles" />} nav={<AppNav current="/account/profiles" />}>`.
- The other three account pages use `AppShell` and need no change.
- `bottom-nav.tsx`: the `<nav>` class string gains `desktop:hidden` (append it; nothing else changes).
- Exactly one visible "Main" landmark at every width: `TopNav` is `hidden desktop:block`, `BottomNav` is `desktop:hidden`; `display: none` removes the hidden one from the accessibility tree and tab order.

## Files
- Modify: `src/app/shell/app-nav.tsx`, `src/app/shell/landing-shell.tsx`, `src/app/shell/bottom-nav.tsx`
- Modify: `src/app/page.tsx`, `src/app/account/profiles/page.tsx`
- Modify (tests): `src/app/shell/shell-scan.test.ts`, `src/app/shell/shell-pages.test.ts`, `src/app/shell/landing-shell.test.ts`, and `src/app/accounts-separation.test.ts` only if an exact-string assertion breaks (keep its intent; never weaken a privacy check)

## Steps
1. Update the tests as below; see them fail.
2. Implement.
3. `npm run check`, `npm test`, `npm run build`; confirm the built CSS has the desktop rule: `grep -o "width>=1024px" .next/static/chunks/*.css | head -1`.
4. Manual checks with `npm run dev`.

## Tests
`src/app/shell/shell-scan.test.ts`
- "sticky, safe-area aware, full-height column": also assert `app-nav.tsx` contains `<AppTopNav current={current} />` and, in the `AppShell` body, the index of `<AppTopNav current={current} />` < `{children}` < `<AppNav current={current} />`.
- New "one nav form per width": `bottom-nav.tsx` contains `desktop:hidden`; `top-nav.tsx` contains both `hidden` and `desktop:block`; `app-nav.tsx` contains `label="Main"` exactly 2 times and `home={NAV_HOME}`.
- "session screens and the root layout never render the nav" (rename to "… session screens, the friend link page, the setup and the root layout never render either nav"): add `src/app/f` to the scanned directories, and add needles `TopNav`, `AppTopNav`, `shell/top-nav` to the list.

`src/app/shell/shell-pages.test.ts`
- "one nav per screen": regex becomes `/AppShell|AppNav|AppTopNav|BottomNav|TopNav/`.
- New "both nav forms on the five nav screens": `src/app/page.tsx` contains `<LandingShell top={<AppTopNav current="/" />} nav={<AppNav current="/" />}>`; `src/app/account/profiles/page.tsx` contains `<SetupShell top={<AppTopNav current="/account/profiles" />} nav={<AppNav current="/account/profiles" />}>`; the other three pages use `<AppShell current=…>` (existing tests), and `AppShell` renders both forms (asserted in shell-scan).
- Update the Friends & groups test's exact string to the new `<SetupShell top=… nav=…>` form.

`src/app/shell/landing-shell.test.ts`
- "landing renders the nav and keeps the hero": expected string becomes `<LandingShell top={<AppTopNav current="/" />} nav={<AppNav current="/" />}>`.
- "Start hides the nav": also contains `{setupOpen ? null : top}`; and in `Shell`'s body the index of `{setupOpen ? null : top}` < `{children}` < `{setupOpen ? null : nav}`.
- "no separate Account link" and "the landing stays a static server page" still pass unchanged.

`src/app/accounts-separation.test.ts`
- `expect(page.text).toContain('<AppNav current="/" />')` still holds (the substring is still present). No other change expected.

Manual (list in the PR):
1. (AT2) `/account/plans`, resize the window 1023 → 1024px: the top bar appears and the bottom capsule disappears; back to 1023px: today's layout returns, no reload.
2. (AT6) On `/` (setup closed), `/account`, `/account/interests`, `/account/plans`, `/account/profiles` at 375px and 1440px: the accessibility tree (devtools Accessibility pane or a screen reader's landmarks list) has exactly one navigation landmark "Main"; Tab reaches only that nav's links (at 1440px the top bar's links come first).
3. (AT8) At 1440px, on `/` press "Start", and on Friends & groups press "Plan for friends": the top bar disappears; closing the setup brings it back.
4. (AT9) `/account/plans` at 1440px: capsule centred, ≤ 864px wide, 12px below the top; content scrolls under it and it stays at the top; "Swipe it out" then Plans, Friends, Interests, Account; Plans has `aria-current="page"` and the filled icon on a sunken pill; "Swipe it out" has no mark and never `aria-current`. Hovering a non-current tab darkens its label; nothing else changes on hover.
5. (AT10) `/` at 2560px: capsule ≤ 864px and centred; the strip beside it is plain page background (no band); content beside the capsule under the strip is clickable after scrolling.
6. (AT11) Compare `/account/plans` HTML signed in and signed out (devtools → copy the top `<nav>` outerHTML): identical; no name, avatar, badge or count.
7. At 375px and 1023px, each of the five screens matches `main` (nav at the bottom, nothing at the top).

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/app/shell src/app/accounts-separation.test.ts src/app/design-system-scan.test.ts` passes
- [ ] `npm test` and `npm run build` pass; built CSS contains `width>=1024px`
- [ ] Manual checks done or listed in the PR as not run
- [ ] One commit on the feature branch: `T06: Wire TopNav into the shells and hide BottomNav on desktop`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `ScreenActions` placement (T07). Wide landing, results or My Plans (later specs). The proxy matcher (unchanged: no new route).

## Notes / blocked reason
- Also touched `src/app/account/profiles/profiles-plan.test.ts` (exact-string assertion of the SetupShell form).
- Built CSS has `@media (min-width:1024px)` (minified form), not the literal `width>=1024px`.
