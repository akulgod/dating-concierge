# T09: Friends tab in the bottom nav

Feature: group-profiles
Status: done
Model: sonnet
Depends on: T01, T07
Covers: AT1 (Friends current), AT2, AT3

## Goal
The bottom nav has four tabs: Plans, Friends, Interests, Account (the My interests and My account tab labels are "Interests" and "Account", spec U9/U10; the screen titles stay). Follow the refreshed snapshot's spacing: side gutter `space-2` (8px), no gap between tabs, four columns. Friends opens `/account/profiles`, is marked current there, and uses the snapshot's people icon. `/account/profiles` renders inside `AppShell`.

## Context to read first
- `CLAUDE.md` ("The bottom nav is per page"; a new tab needs its `NAV_ITEMS` entry and the proxy-matcher entry (done in T05); tokens only; shadows; focus)
- `.claude/features/design-system/reference/components/BottomNav.md` and the `BottomNav` parts of `bundle.css` / `bundle.js` / `index.d.ts`, **as refreshed in T01** (the source of truth for the people icon and any layout change). Read T01's Notes for a label rename or layout change.
- `src/lib/core/nav.ts` + `nav.test.ts`; `src/app/shell/bottom-nav.tsx`, `app-nav.tsx`, `shell-scan.test.ts`, `shell-pages.test.ts`
- `src/app/account/profiles/page.tsx` (T07)

## Design (copied from plan.md)
- `src/lib/core/nav.ts`:
  - `NavIcon` = `"plans" | "people" | "interests" | "account"`;
  - `NAV_ITEMS` = `[{ href: "/", label: "Plans", icon: "plans" }, { href: "/account/profiles", label: "Friends", icon: "people" }, { href: "/account/interests", label: "Interests", icon: "interests" }, { href: "/account", label: "Account", icon: "account" }]`.
  - If the T01 snapshot renames a label (plan question 1), use its label and update the tests to match.
- `src/app/shell/bottom-nav.tsx`:
  - add the `people` branch to `NavIcon`, porting the snapshot's SVG elements and attributes exactly (outline when `filled` is false; filled shapes via `fill={fill}` and, if the snapshot cuts details out, `className={pip}`);
  - `grid-cols-3` → `grid-cols-4`;
  - apply any other layout change the snapshot's BottomNav makes (gutter, gap), using only tokens and Tailwind spacing. Don't invent changes.
- `src/app/account/profiles/page.tsx`: import `{ AppShell } from "@/app/shell/app-nav"` and wrap the `<main>` in `<AppShell current="/account/profiles">…</AppShell>`, outside `<Suspense>`.

## Files
- Modify: `src/lib/core/nav.ts`, `src/lib/core/nav.test.ts`, `src/app/shell/bottom-nav.tsx`, `src/app/shell/shell-scan.test.ts`, `src/app/shell/shell-pages.test.ts`, `src/app/account/profiles/page.tsx`

## Steps
1. If T01 isn't `done`, set `Status: blocked` ("waiting on T01, the owner's snapshot") and stop. Never draw the icon yourself.
2. Update the tests; see them fail.
3. Implement; `npx vitest run src/lib/core/nav.test.ts src/app/shell src/app/accounts-separation.test.ts src/app/design-system-scan.test.ts`; `npm run check`; `npm run build`.

## Tests
`src/lib/core/nav.test.ts`:
- "items, labels and order": the four items above, in that order.
- "hrefs agree with the account constants": `NAV_ITEMS[1].href === PROFILES_PATH` (from `./account`), `NAV_ITEMS[2].href === INTERESTS_PATH`, `NAV_ITEMS[3].href === ACCOUNT_PATH`.
- "AT1 marks Friends on /account/profiles": `[false, true, false, false]`.
- Plans on `/` → `[true, false, false, false]`; My interests → `[false, false, true, false]`; My account → `[false, false, false, true]`.
- "no tab is current off the four screens": add `"/account/profiles/"`, `"/account/profiles?x=1"` and `"/account/plans"` to the list, each giving four `false`s.
- The existing "exact hrefs" and "doesn't mutate" cases still pass.

`src/app/shell/shell-scan.test.ts`:
- "icons follow the snapshot": also expect the snapshot's people-icon path `d` strings (copy them verbatim from the refreshed `bundle.js`) in `bottom-nav.tsx`.
- New "four equal tabs": `bottom-nav.tsx` contains `grid-cols-4` and no `grid-cols-3`.
- "no className prop and no own copy": also `'"Friends"'` isn't in `bottom-nav.tsx`.
- Every other case passes unchanged (session screens and setup never render the nav).

`src/app/shell/shell-pages.test.ts`:
- Add `{ file: "src/app/account/profiles/page.tsx", current: "/account/profiles", loader: "loadProfilesView" }` to `PAGES`.
- New "Friends & groups renders the shell around everything": exactly one `<AppShell current="/account/profiles">`, plus `</AppShell>`, the `@/app/shell/app-nav` import and `MAIN`.
- "the nav is outside Suspense", "one nav per screen" and "pages stay request-time" cover it through `PAGES`.

Manual (for the PR):
- M1/M2: the four tabs on `/`, `/account`, `/account/interests`, `/account/plans` and `/account/profiles`, with the right one filled and `aria-current="page"`. Hovering Friends makes no request (not prefetched). `/s/<code>` has no nav.
- M3: at 320 px wide (DevTools, iPhone SE), all four labels are on one line, untruncated, and each tab measures ≥ 48 × 48 (inspect). At 200% text zoom the labels wrap at spaces and nothing is clipped. If any label still doesn't fit on one line at 320 px, record it in Notes and in the PR for the user's decision.
- Light and dark: the people icon is outline when not current and filled when current, in `ink` / `ink-muted`.

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` and `npm run build` pass
- [ ] One commit on `feat/group-profiles`: `T09: Friends tab in the bottom nav`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Hiding the nav during Plan for friends (T19). Docs (T10).

## Notes / blocked reason
- Icon key is `friends` (the snapshot's name), not `people`; `NavIcon` = `"plans" | "friends" | "interests" | "account"`. SVG elements ported verbatim from `bundle.js`.
- Layout per snapshot: side gutter `px-2`, `grid-cols-4`, no gap.
- Out-of-list file: `src/app/accounts-separation.test.ts` asserted the "My account" label; now "Account".
- 320px check (Chromium, `/`): every tab 76 x 54, every label 18px tall (one line).
