# T04: Nav on the landing page, hidden while setup is open; drop the Account link

Feature: bottom-nav
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02
Covers: AT1, AT4 (Plans side), AT7, AT8 and AT9 (landing part), AT12, AT13, AT14 (landing, manual)

## Goal
`/` shows the nav with "Plans" current, hides it from "Start" until the page is left or reloaded, resets to "setup closed" whenever Next hides the page, and no longer has its separate "Account" link. The page stays a static server page.

## Context to read first
- `CLAUDE.md`: *Next 16 gotchas* ("Navigated-away pages stay in the DOM" (`<Activity>`), "A module that sets an on* prop must be use client", "Setup answers never go in a URL", the landing page staying static)
- `src/app/page.tsx`, `src/app/setup/setup-flow.tsx` (`SetupLauncher`)
- `src/app/account/interests/interests-form.tsx` lines 20–25: the existing hide-reset pattern to copy (`useLayoutEffect(() => () => setGeneration((g) => g + 1), [])` and re-key)
- `node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md`
- `src/app/shell/app-nav.tsx` (`AppNav`) and `src/app/shell/column.ts` (`SHELL_COLUMN`), both from T02
- `src/app/accounts-separation.test.ts` (the `S` list and the "AT1/A1" test you amend)
- `src/app/create-copy.test.ts` ("landing opens the setup", which must keep passing unchanged)

## Design (copied from plan.md)

### `src/app/shell/landing-shell.tsx` (`"use client"`)
```ts
export function useSetupOpened(): () => void           // context value, or a module-level no-op without a provider
export function LandingShell({ nav, children }: { nav: ReactNode; children: ReactNode })
```
- A file-local `const SetupOpenedContext = createContext<(() => void) | null>(null);` and `const noop = () => {};`. `useSetupOpened` returns `useContext(SetupOpenedContext) ?? noop`.
- `LandingShell` holds `const [generation, setGeneration] = useState(0)` and `useLayoutEffect(() => () => setGeneration((g) => g + 1), [])`, and renders `<Shell key={generation} nav={nav}>{children}</Shell>`. When Next hides the page, the cleanup re-keys it, so the next showing starts with the setup closed and the nav visible. Comment it in plain words, as in `interests-form.tsx`.
- `Shell` (file-local) holds `const [setupOpen, setSetupOpen] = useState(false)` and `const opened = useCallback(() => setSetupOpen(true), [])`, and renders `<SetupOpenedContext value={opened}><div className={SHELL_COLUMN}>{children}{setupOpen ? null : nav}</div></SetupOpenedContext>`.
- No router, fetch, storage, title, logging or URL access, and the word "account" doesn't appear anywhere in the file (it joins the separation test's session-code list).

### `src/app/setup/setup-flow.tsx` (`SetupLauncher` only)
Add `import { useSetupOpened } from "../shell/landing-shell";`, `const opened = useSetupOpened();` in `SetupLauncher`, and change the button's handler to `onClick={() => { setOpen(true); opened(); }}`. Nothing else in the file changes. Results and dead ends render `SetupLauncher` without a provider, so `opened` is the no-op and their behaviour is identical.

### `src/app/page.tsx`
```tsx
import { AppNav } from "./shell/app-nav";
import { LandingShell } from "./shell/landing-shell";
…
<LandingShell nav={<AppNav current="/" />}>
  <main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
    <div className="flex w-full max-w-sm flex-col items-center gap-6">
      <SetupLauncher label="Start" variant="primary">
        <ScreenHeader size="hero" emoji="🎲" title="Can't decide what to do?" subtitle="Swipe it out." />
      </SetupLauncher>
    </div>
  </main>
</LandingShell>
```
Remove the `Account` `<Link>` and the `next/link` import (D7, R10). The page stays a server component: no `"use client"`, cookies or auth.

### `src/app/accounts-separation.test.ts`: deliberate amendments
- Add `"src/app/shell/landing-shell.tsx"` and `"src/app/shell/column.ts"` to the explicit file list in `S`. They're landing-side modules, and must stay free of sign-in and interests.
- Replace the test `"AT1/A1: the landing page is static and links to the account"` with `"the landing page is static and reaches the account only through the nav"`. The removed "Account" link is replaced by the My account tab, so the static-landing check moves to the nav. The new test asserts:
  - `src/app/page.tsx` contains `<AppNav current="/" />`;
  - it doesn't contain `href="/account"`, `>Account<`, `next/link` or `Account`;
  - `hits([page], ["next/headers", "cookies(", "@/lib/auth", '"use client"'])` equals `[]` (unchanged);
  - `NAV_ITEMS` (imported from `@/lib/core/nav`) contains an item with `href: "/account"` and `label: "My account"`;
  - `src/app/shell/bottom-nav.tsx` contains `prefetch={false}`.
- Comments state rules in plain words, with no spec, plan or task IDs in new text. Existing test names keep their current labels; only the replaced test gets the new name.

## Files
- Create: `src/app/shell/landing-shell.tsx`, `src/app/shell/landing-shell.test.ts`
- Modify: `src/app/setup/setup-flow.tsx`, `src/app/page.tsx`, `src/app/accounts-separation.test.ts`

## Steps
1. Write `src/app/shell/landing-shell.test.ts` and amend `accounts-separation.test.ts` (below). Watch them fail.
2. Create `landing-shell.tsx`, edit `SetupLauncher`, then rewrite `page.tsx` as designed.
3. Run `npm run check`, `npm test` and `npm run build`. The route table must list `/` with the same symbol as before (static). If it changes, stop and report it as blocked.
4. Run manual checks M1 and M5 steps 1–2 from `plan.md` locally if you can. Otherwise list them as manual in the PR.

## Tests
File `src/app/shell/landing-shell.test.ts`:
- **"landing renders the nav and keeps the hero"** (AT1): `src/app/page.tsx` contains `<LandingShell nav={<AppNav current="/" />}>`, `</LandingShell>`, `<SetupLauncher label="Start" variant="primary">`, `emoji="🎲"`, `title="Can't decide what to do?"`, `subtitle="Swipe it out."` and the unchanged `<main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">`. Also assert `indexOf("<LandingShell") < indexOf("<main")` and `indexOf("</main>") < indexOf("</LandingShell>")`.
- **"no separate Account link"** (AT13): `page.tsx` contains none of `Account`, `href=`, `<Link` or `next/link`.
- **"the landing stays a static server page"** (AT8): `page.tsx` doesn't match `/^\s*["']use client["']/` and contains none of `next/headers`, `cookies(`, `headers(` or `@/lib/auth`.
- **"Start hides the nav"** (AT12): `landing-shell.tsx` contains `{setupOpen ? null : nav}`, `useState(false)` and `setSetupOpen(true)`. `setup-flow.tsx` contains `const opened = useSetupOpened();` and matches `/onClick=\{\(\) => \{\s*setOpen\(true\);\s*opened\(\);\s*\}\}/`.
- **"the landing resets when hidden"** (AT12, R4): `landing-shell.tsx` contains `useLayoutEffect(() => () => setGeneration((g) => g + 1), [])` and `<Shell key={generation}`.
- **"SetupLauncher is a no-op without the landing shell"** (AT7): `landing-shell.tsx` contains `createContext<(() => void) | null>(null)` and `?? noop`. `src/app/s/[code]/views/results.tsx` and `src/app/s/[code]/views/dead-end.tsx` contain no `LandingShell` and no `landing-shell`.
- **"the landing shell reads nothing and sends nothing"** (AT9): `landing-shell.tsx` starts with `"use client"` and contains none of `@/lib/auth`, `@supabase`, `@/lib/db`, `next/headers`, `cookies(`, `fetch(`, `"use server"`, `localStorage`, `sessionStorage`, `document.`, `history.`, `location.`, `logEvent`, `console.`, `@vercel/analytics`, `track(`, `useRouter`, `usePathname`, `useSearchParams` or `router.`. Case-insensitively, it doesn't contain `account`.
- **"the shell column is shared"**: `landing-shell.tsx` contains `className={SHELL_COLUMN}` and `from "./column"`.
- Amended `src/app/accounts-separation.test.ts` as specified above (AT8, AT9, AT13). All its other tests must pass unchanged, including the interests scan with the new files in `S`.
- `src/app/create-copy.test.ts`, `src/app/setup/setup-copy.test.ts`, `src/app/client-handlers.test.ts` (`landing-shell.tsx` sets no `on*`, and `setup-flow.tsx` is already `"use client"`) and `src/app/accounts-privacy.test.ts` ("no browser module touches Supabase") must pass unchanged.

Manual (for the PR): M1, M3 step 2, M5 and M8 step 1 (landing) from `plan.md`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/app/shell src/app/accounts-separation.test.ts src/app/create-copy.test.ts src/app/setup src/app/client-handlers.test.ts src/app/accounts-privacy.test.ts` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes and `/` keeps its static route symbol
- [ ] One commit on the feature branch: `T04: Nav on the landing page, hidden while setup is open; drop the Account link`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Account pages (T03). Don't touch `src/app/account/**` or `src/app/shell/shell-pages.test.ts`.
- Any change to `SetupFlow`, the setup steps or `CreateForm`.
- `bfcacheId` or any router use. If the user picks the other option for plan Question 1, this task is re-planned.
- CLAUDE.md (T05).

## Notes / blocked reason
Done as designed. `/` stays static (○), same as before. Manual checks M1, M3 step 2, M5 and M8 step 1 not run (no browser here); list them as manual in the PR. `setup-flow.tsx` gained one import line besides the handler change.
