# T03: Nav on the account page and My interests

Feature: bottom-nav
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02
Covers: AT2, AT3, AT4 (account side), AT5, AT14 (account pages, manual)

## Goal
`/account` and `/account/interests` show the bottom nav in every state, with the right current tab, by wrapping each page's unchanged `<main>` in `AppShell`, outside `<Suspense>`.

## Context to read first
- `CLAUDE.md`: *Next 16 gotchas* (`cacheComponents`: `/account` is a static shell with request-time work inside `<Suspense>`; the proxy matches exactly `/account` and `/account/interests`)
- `src/app/shell/app-nav.tsx` (`AppShell`, T02) and `src/lib/core/nav.ts` (`NavHref`, T01)
- `src/app/account/page.tsx`, `src/app/account/interests/page.tsx`
- `src/app/account/account-copy.test.ts` and `src/app/account/interests/interests-copy.test.ts` (they read these page files; keep their assertions true)

## Design (copied from plan.md)
- `src/app/account/page.tsx`: `import { AppShell } from "@/app/shell/app-nav";` and wrap the existing `<main …>…</main>` in `<AppShell current="/account">…</AppShell>`. The `<main>` classes, `<Suspense>`, fallback, `AccountScreen` and `metadata` don't change.
- `src/app/account/interests/page.tsx`: the same, with `<AppShell current="/account/interests">`.
- The nav sits outside `<Suspense>`, so it's in the static shell and shows in the Loading… fallback and every view: signed out, signed in, couldn't check, unavailable and deleted (`/account`), and unavailable, couldn't check, load failed, signed out and signed in (`/account/interests`).
- No view file under `src/app/account/views/` or `src/app/account/interests/` (other than `page.tsx`) renders the nav. The "Back to start" and "Back to your account" links stay.
- The proxy matcher stays exactly `["/account", "/account/interests"]`.

## Files
- Modify: `src/app/account/page.tsx`, `src/app/account/interests/page.tsx`
- Create: `src/app/shell/shell-pages.test.ts`

## Steps
1. Write `src/app/shell/shell-pages.test.ts` (below) and watch it fail.
2. Wrap both pages as designed.
3. Run the tests, `npm run check` and `npm run build` (both routes keep their route symbols).
4. Run manual checks M2 and M4 from `plan.md` locally if you can (`npm run dev`). Otherwise list them as manual in the PR.

## Tests
File `src/app/shell/shell-pages.test.ts`:
- **"account page renders the shell around everything"** (AT2): `src/app/account/page.tsx` contains `<AppShell current="/account">` exactly once, plus `</AppShell>` and `from "@/app/shell/app-nav"`. It still contains `<main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">`.
- **"interests page renders the shell around everything"** (AT3): `src/app/account/interests/page.tsx` contains `<AppShell current="/account/interests">` exactly once, plus `</AppShell>` and the same `<main className=…>` string.
- **"the nav is outside Suspense, so every view gets it"** (AT5): in each of the two pages, `indexOf("<AppShell") < indexOf("<main") < indexOf("<Suspense") < indexOf("</Suspense>") < indexOf("</main>") < indexOf("</AppShell>")`.
- **"one nav per screen"**: no `.tsx` file under `src/app/account/` other than the two `page.tsx` files contains `AppShell`, `AppNav` or `BottomNav`.
- **"pages stay request-time and uncached"**: neither page contains `use cache`. Both still contain `loadAccountView` or `loadInterestsView` respectively (unchanged loaders).
- Existing tests that must pass unchanged: `src/app/account/account-copy.test.ts`, `src/app/account/interests/interests-copy.test.ts`, and `src/app/accounts-separation.test.ts` "A2: one proxy, only for the account page and My interests" (AT11).

Manual (for the PR): M2, M3 steps 1 and 3, M4 and M8 step 1 (account screens) from `plan.md`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/app/shell src/app/account src/app/accounts-separation.test.ts` passes
- [ ] `npm test` and `npm run build` pass
- [ ] One commit on the feature branch: `T03: Nav on the account page and My interests`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Removing the "Back to …" links (spec A3, a later clean-up).
- Any change to the account views, loaders, proxy or `next.config.ts`.
- The landing page (T04). Don't touch `src/app/page.tsx`, `setup-flow.tsx` or `accounts-separation.test.ts`, which T04 may be editing in parallel.

## Notes / blocked reason
