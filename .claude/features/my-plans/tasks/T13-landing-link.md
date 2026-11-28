# T13: My Plans link on the landing page

Feature: my-plans
Status: done
Model: sonnet
Depends on: T03, T09
Covers: AT4, AT35 (landing link not prefetched)

## Goal
The landing page shows one static "My Plans" link below Start, the same for everyone, never prefetched, hidden with the setup; the page stays a static server page that reads no cookie.

## Context to read first
- `CLAUDE.md` (bottom nav: landing is static, `LandingShell`; design tokens; "The landing page resets to setup-closed")
- `src/app/page.tsx`, `src/app/setup/setup-flow.tsx` (`SetupLauncher`), `src/app/shell/bottom-nav.tsx` (link style, `prefetch={false}`, `min-h-12`)
- `src/app/shell/landing-shell.test.ts`, `src/app/accounts-separation.test.ts` ("the landing page is static…"), `src/app/setup/setup-copy.test.ts`
- `src/lib/core/my-plans.ts` (`PLANS_PATH`)

## Design (copied from plan.md)
- `src/app/shell/my-plans-link.tsx` (server component, no `"use client"`, no handlers, no hooks): `export function MyPlansLink()` → `<Link href={PLANS_PATH} prefetch={false} className="inline-flex min-h-12 items-center justify-center px-4 text-body text-ink underline underline-offset-4">My Plans</Link>`. Tokens only; no `outline-none` or focus classes.
- `SetupLauncher` gains `after?: ReactNode`, rendered right after the Start/Swipe-again button when the setup is closed (not rendered while `SetupFlow` shows). Existing callers pass nothing and render exactly as before.
- `src/app/page.tsx`: `<SetupLauncher label="Start" variant="primary" after={<MyPlansLink />}>` and the import `import { MyPlansLink } from "./shell/my-plans-link";`. The page still contains no `href=`, `<Link`, `next/link`, `Account`, `cookies(`, `headers(` or `"use client"`.

## Files
- Create: `src/app/shell/my-plans-link.tsx`
- Modify: `src/app/setup/setup-flow.tsx`, `src/app/page.tsx`, `src/app/shell/landing-shell.test.ts`, `src/app/accounts-separation.test.ts`

## Steps
1. Update the tests; see them fail.
2. Implement; `npx vitest run src/app/shell src/app/setup src/app/accounts-separation.test.ts src/app/design-system-scan.test.ts`; `npm run check`; `npm run build` (`/` must stay a static route in the build output).
3. Run M5 locally if you can.

## Tests
`src/app/shell/landing-shell.test.ts`:
- "the My Plans link sits below Start": `page.tsx` contains `<SetupLauncher label="Start" variant="primary" after={<MyPlansLink />}>`; `setup-flow.tsx` renders `{after}` after the button inside the closed branch (regex: the button's closing tag precedes `{after}` before `</>`).
- "the link is plain, static and never prefetched": `my-plans-link.tsx` contains `href={PLANS_PATH}`, `prefetch={false}`, `>My Plans<`, `min-h-12`; contains none of `"use client"`, `cookies(`, `headers(`, `@/lib/auth`, `onClick`, `use[A-Z]` hooks.
- Keep "no separate Account link" and "the landing stays a static server page" passing unchanged.

`src/app/accounts-separation.test.ts` ("the landing page is static and reaches the account only through the nav" → rename "…through the nav and the My Plans link"): additionally `page.tsx` contains `<MyPlansLink />`, and `src/app/shell/my-plans-link.tsx` contains `prefetch={false}` and imports `PLANS_PATH` from `@/lib/core/my-plans`. The existing negative checks stay.

Manual (for the PR): M5: `curl -s http://localhost:3000/ -o a.html`; sign in on a browser and copy its `acct*` cookies into `curl -s -H "Cookie: …" http://localhost:3000/ -o b.html`; `diff a.html b.html` is empty. Tapping "My Plans" opens `/account/plans`; hovering it makes no network request.

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` and `npm run build` pass, with `/` still static
- [ ] One commit on the feature branch: `T13: My Plans link on the landing page`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- A Plans hub screen (spec Later). Any nav change.

## Notes / blocked reason
Build: / stays static. M5 (curl diff with cookies, hover prefetch) not run: manual for the PR.
