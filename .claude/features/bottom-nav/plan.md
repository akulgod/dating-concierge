# Bottom navigation: implementation plan

Spec: ./spec.md (must be `Status: approved`)
Status: building <!-- draft → approved (user only) → building → done -->

## Design summary
The nav is a per-page server component, not a route group layout. A new folder `src/app/shell/` holds a faithful port of the snapshot's `BottomNav`, with `label`, `items` and `current` props and inline SVG icons, rendered as `next/link` links with `prefetch={false}`. Next to it is `AppNav`, the app's one instance: label "Main" and the three fixed items from `src/lib/core/nav.ts`. Each page passes its own `current` href as a literal, so the nav needs no `usePathname`, no client JS, no cookie and no request. `/account` and `/account/interests` wrap their unchanged `<main>` in `AppShell`, a server component that renders a `min-h-dvh` flex column with the nav as its last child (sticky bottom, outside `<Suspense>`), so every view state gets it. The landing page wraps its `<main>` in `LandingShell` instead. This small client component renders the same column, provides a context that `SetupLauncher` calls when "Start" opens the setup, and hides the nav from then on (D2). When the landing page is hidden by Next's `<Activity>`, it resets itself to "setup closed", the same pattern as `InterestsForm`. That keeps "Plans" from ever reopening a half-finished setup (R4). The landing page stays a static, cookie-free server page. `SetupLauncher` without a provider (results, dead ends) does nothing new. `viewportFit: "cover"` is added to the root viewport so `env(safe-area-inset-bottom)` takes effect. Nothing goes under `src/app/s`, so session screens are untouched and still never say "account".

## Data model
None. No migration, no `db:types` change.

## Access control
No data, no endpoints. The nav reads nothing:

| Resource | anonymous | signed in | enforced by |
|----------|-----------|-----------|-------------|
| Nav markup | same static markup | same static markup | `current` is a literal passed by each page; no cookie, header, auth or DB import (source scans) |
| `/account`, `/account/interests` | unchanged | unchanged | existing proxy (matcher exactly `["/account", "/account/interests"]`, unchanged) and page loaders |

Account cookies have `path=/account`, so the browser never sends them to `/`, which is a second reason the landing page can't vary by sign-in.

## Server logic
None. No new routes, actions, handlers or jobs. The proxy matcher is unchanged (AT11 is guarded by the existing test).

## Integrations
None.

## Where the nav lives, and why not a route group
- **Rejected: a route group `(shell)/layout.tsx`** around `page.tsx` and `account/`. It would move `src/app/page.tsx` and the whole `src/app/account/` tree, breaking every path-based test (`accounts-separation`, `account-copy`, `interests-copy`, `create-copy` and others). A layout also can't know the current tab without `usePathname` (client JS reading the URL), and it can't hide the nav while the landing page's setup is open without the same context described below.
- **Chosen: per-page.** Each of the three pages renders the nav itself with a literal `current`. That gives one nav per screen, server-rendered, and a visible `current` in each page's source for scans. Session pages never import it, which the scans enforce.
- **Not under `src/app/s/[code]/views/`**, where the other components live: the separation test forbids the word "account" anywhere under `src/app/s`, and the nav must contain `/account` and the icon key `account`. So `src/app/shell/` is new, and CLAUDE.md is updated to say so.

## Files and decided signatures

### `src/lib/core/nav.ts` (pure, client-safe, no imports)
```ts
export type NavIcon = "plans" | "interests" | "account";
export type NavItem = { readonly href: string; readonly label: string; readonly icon: NavIcon };
export const NAV_ITEMS = [
  { href: "/", label: "Plans", icon: "plans" },
  { href: "/account/interests", label: "My interests", icon: "interests" },
  { href: "/account", label: "My account", icon: "account" },
] as const satisfies readonly NavItem[];
export type NavHref = (typeof NAV_ITEMS)[number]["href"];
// Exact string match; no item matches → none current. Returns new objects in the same order.
export function markCurrent<T extends NavItem>(items: readonly T[], current: string): (T & { current: boolean })[];
```

### `src/app/shell/column.ts` (no directive)
`export const SHELL_COLUMN = "flex min-h-dvh flex-1 flex-col";`: the full-height page column whose last child is the nav. It's a plain module because a string exported from a `"use client"` file becomes a client reference in a server importer.

### `src/app/shell/bottom-nav.tsx` (server component, no `"use client"`, no `on*` props, no hooks)
Port of the snapshot `BottomNav` (`components/BottomNav.md`, the `BottomNav` parts of `bundle.css`, `bundle.js` and `index.d.ts`). Don't import those files and don't use any `sio-` class (the design-system scan fails on both).
```ts
export function BottomNav({ label, items, current }: { label: string; items: readonly NavItem[]; current: string }): JSX.Element
```
Markup, exactly:
- `<nav aria-label={label} className="sticky bottom-0 z-10 w-full border-t border-line bg-surface-raised px-6 pt-2 pb-[calc(--spacing(2)+env(safe-area-inset-bottom,0px))]">`
- `<ul className="mx-auto grid max-w-sm grid-cols-3 gap-1">`, then for each `markCurrent(items, current)` item a `<li key={item.href}>` holding:
- `<Link href={item.href} prefetch={false} aria-current={item.current ? "page" : undefined} className={…}>`, where the class is the base `group flex min-h-12 min-w-12 flex-col items-center justify-center gap-1 rounded-md text-center no-underline [-webkit-tap-highlight-color:transparent]` plus `text-ink` when current, or `text-ink-muted hover:text-ink` otherwise. (Tailwind 4's `hover:` already applies only on hover-capable pointers.)
  - The icon pill: `<span className="flex h-8 w-14 items-center justify-center rounded-pill transition-transform duration-120 ease-out group-active:scale-95 motion-reduce:transition-none motion-reduce:group-active:scale-100">`, plus `bg-surface-sunken` when current. Inside it, `<NavIcon name={item.icon} filled={item.current} />`.
  - The label: `<span className="text-caption wrap-break-word hyphens-auto transition-transform duration-120 ease-out group-active:scale-95 motion-reduce:transition-none motion-reduce:group-active:scale-100">{item.label}</span>`
- `NavIcon` (file-local): `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className="block size-6">`, with these shapes. `F` means `fill={filled ? "currentColor" : "none"}`.
  - `plans`: `<rect x="4" y="4" width="16" height="16" rx="4" F/>`, plus three pips `<circle r="1.5" stroke="none" className={filled ? "fill-surface-sunken" : "fill-current"}/>` at (9,9), (12,12) and (15,15).
  - `interests`: `<path d="M12 3c.6 4.9 4.1 8.4 9 9-4.9.6-8.4 4.1-9 9-.6-4.9-4.1-8.4-9-9 4.9-.6 8.4-4.1 9-9z" F/>`
  - `account`: `<circle cx="12" cy="8" r="4" F/>` and `<path d="M4.5 20.5c.6-3.9 3.6-6.5 7.5-6.5s6.9 2.6 7.5 6.5z" F/>`
- No `className` prop, no strings of its own, no brand, gradient or focus colour, no `fixed`, no `truncate` or `whitespace-nowrap`, no `outline-none`.
- Height: 1 + 8 + 32 + 4 + 18 + 8 = 71px plus the inset. The snapshot says this, and nothing depends on it.

### `src/app/shell/app-nav.tsx` (server component)
```ts
export function AppNav({ current }: { current: NavHref }) // <BottomNav label="Main" items={NAV_ITEMS} current={current} />
export function AppShell({ current, children }: { current: NavHref; children: ReactNode }) // <div className={SHELL_COLUMN}>{children}<AppNav current={current} /></div>
```

### `src/app/shell/landing-shell.tsx` (`"use client"`)
```ts
export function useSetupOpened(): () => void           // context value, or a module-level no-op without a provider
export function LandingShell({ nav, children }: { nav: ReactNode; children: ReactNode })
```
- `LandingShell` holds `const [generation, setGeneration] = useState(0)` and `useLayoutEffect(() => () => setGeneration((g) => g + 1), [])`, and renders `<Shell key={generation} nav={nav}>{children}</Shell>`. When Next hides the page, the cleanup re-keys it, so the next showing starts with the setup closed and the nav visible.
- `Shell` (file-local) holds `const [setupOpen, setSetupOpen] = useState(false)` and a stable `opened = useCallback(() => setSetupOpen(true), [])`, and renders `<SetupOpenedContext value={opened}><div className={SHELL_COLUMN}>{children}{setupOpen ? null : nav}</div></SetupOpenedContext>`.
- No router, fetch, storage, title, logging or the word "account".

### `src/app/setup/setup-flow.tsx` (modify `SetupLauncher` only)
Add `const opened = useSetupOpened();` and change the button to `onClick={() => { setOpen(true); opened(); }}`. Nothing else changes. On results and dead ends there's no provider, so `opened` is the no-op and behaviour is identical.

### `src/app/page.tsx`
```tsx
<LandingShell nav={<AppNav current="/" />}>
  <main …unchanged classes…>
    <div …unchanged…>
      <SetupLauncher label="Start" variant="primary">…unchanged hero…</SetupLauncher>
    </div>
  </main>
</LandingShell>
```
The `Account` `<Link>` and the `next/link` import go (D7, R10). It stays a server component with no cookies and no auth.

### `src/app/account/page.tsx`, `src/app/account/interests/page.tsx`
Wrap the existing `<main>` (unchanged, `<Suspense>` inside) in `<AppShell current="/account">` and `<AppShell current="/account/interests">` respectively. The nav sits outside `<Suspense>`, in the static shell, so it shows in the Loading… fallback and in every view (signed out, signed in, couldn't check, unavailable, deleted, load failed). The "Back to start" and "Back to your account" links stay (A3).

### `src/app/layout.tsx`
`export const viewport: Viewport = { colorScheme: "light dark", viewportFit: "cover" };`. `<html lang="en">` is already set, so hyphenation works. Effect on other pages: the `env()` insets become non-zero, but only the nav uses them. In portrait, Safari's own toolbars already sit over the top and bottom edges. In landscape, every screen's content is a centred column of at most 384px, far from the notch. Nothing in `src/app` uses `fixed` or `sticky` positioning today (checked 2026-11-26: `grep -rnw "fixed\|sticky" src/app` finds only comments), so nothing else is pinned to an edge. Manual check M8 confirms this on a notched iPhone.

## UI
- States: none of its own (no loading, disabled or badge). The current tab gets `text-ink`, the filled icon and the `surface-sunken` pill. Other tabs are `text-ink-muted`, `text-ink` on hover, scale 0.95 when pressed (skipped with reduced motion), and get the global focus ring.
- Copy: "Plans", "My interests", "My account"; landmark "Main". All of it lives in `src/lib/core/nav.ts` and `app-nav.tsx`.
- Layout: the sticky nav is the last child of a `min-h-dvh` column. Pages keep their `py-12` bottom padding, so "Start" and "Save" stay above the nav. On wide screens the bar's background spans the viewport and the tabs stay inside `max-w-sm`.

## Privacy enforcement
1. **No personal data:** the nav has fixed strings and a literal `current`. Scans forbid any auth, DB, cookie or header import in the nav files.
2 and 3. **Swipes and results:** the nav is never rendered under `/s`. A scan forbids any `src/app/s` or `src/app/setup` file, and `layout.tsx`, from naming `AppNav`, `BottomNav`, `AppShell` or `LandingShell` or importing `shell/app-nav` or `shell/bottom-nav`.
4. **Links:** the hrefs are exactly `/`, `/account/interests` and `/account` (unit test), with no session code.
5. **Retention:** nothing stored.
6. **Server-only access:** the nav makes no requests and runs no JS of its own. `prefetch={false}` on every tab means `/` never fetches an account route, so the proxy and token refresh run only on a tap. The proxy matcher is unchanged.
7. **Analytics:** no `@vercel/analytics` import or `track(` in the nav files (scan). Existing masking strips queries.
- **Accounts separation:** `landing-shell.tsx` and `column.ts` join the "session code" list in `accounts-separation.test.ts`. `bottom-nav.tsx`, `app-nav.tsx` and `core/nav.ts` don't, because they must name `/account/interests` (D4). They get their own stricter "reads nothing" scan instead.

## Deliberate test amendments (and why)
- `src/app/accounts-separation.test.ts`, "AT1/A1: the landing page is static and links to the account": D7 removes the landing "Account" link, which amends accounts R1, A1 and AT1. It's rewritten as "the landing page is static and reaches the account only through the nav". The page must contain `<AppNav current="/" />` and must not contain `href="/account"`, `>Account<` or `next/link`. The existing static checks stay (no `next/headers`, `cookies(`, `@/lib/auth` or `"use client"`). `NAV_ITEMS` must contain `{ href: "/account", label: "My account" }`, and `bottom-nav.tsx` must contain `prefetch={false}`. The accounts static-landing check moves to the My account tab, as D7 says.
- The same file's `S` list gains `src/app/shell/landing-shell.tsx` and `src/app/shell/column.ts`. That is an addition, not a weakening.
- No other existing test changes. `create-copy.test.ts` ("landing opens the setup") still passes unchanged. The "AT5: session screens don't know about accounts" test and the A2 proxy-matcher test stay as they are.

## Ops & config
None: no dependency, env var, job, service or dashboard step. Deploy is merge only.

## Decisions & risks
- **P1: Per-page nav in `src/app/shell/`, not a route group layout.** That avoids moving files and breaking path-based tests, needs no `usePathname`, and keeps `/s` free of the word "account".
- **P2: `BottomNav` is a server component and `current` is a literal.** No client JS, no URL read, identical markup for everyone (R6, R7).
- **P3: Hide during setup through a context provided by `LandingShell` and called by `SetupLauncher`.** The landing page stays a static server page. Without a provider (Swipe again, dead ends) the hook is a no-op, so session screens are unchanged.
- **P4: The landing page resets to "setup closed" whenever Next hides it** (the `useLayoutEffect` cleanup and re-key, the same pattern as `InterestsForm`). Without it, Next's `<Activity>` would restore a half-filled setup when someone taps "Plans" after leaving the setup by browser Back, which would break R4. Side effect: browser Back from a just-created session shows the hero, not the Where step (Question 1).
- **P5: `viewportFit: "cover"` in the root layout** (Question 2). Risk: an element that sits at a screen edge without `env()` padding could slide under a notch or home indicator. Today none does (centred column). M8 checks it on a device.
- **P6: Tabs are `next/link` with `prefetch={false}`**, as the snapshot says: soft navigations, exactly like today's "Account" and "Back to …" links. Next keeps up to 3 routes mounted in `<Activity>`, and the account pages refetch on each push because they're dynamic and per-person. M5 checks that after deletion, "Plans" then "My account" shows the signed-out view.
- **R-a:** `pb-[calc(--spacing(2)+env(safe-area-inset-bottom,0px))]` relies on Tailwind 4's `--spacing()` in an arbitrary value. T02 confirms the compiled CSS contains `safe-area-inset-bottom`, and if it doesn't, uses `pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]`.
- **R-b:** most of R11, R12, R13 and R17's visual parts can only be checked by hand. The repo has no component rendering or e2e tests, and this plan doesn't add any (that would be a new dependency).

## Acceptance test mapping
Automated tests are Vitest source scans or unit tests. Manual checks M1 to M9 are listed below and go in the PR.

| AT | Task | Test type | Test location / manual steps |
|----|------|-----------|------------------------------|
| AT1 | T01, T04 | unit + source + manual | `src/lib/core/nav.test.ts` "items, labels and order", "marks Plans on /"; `src/app/shell/landing-shell.test.ts` "landing renders the nav and keeps the hero"; M1 |
| AT2 | T01, T03 | unit + source + manual | `nav.test.ts` "marks My account on /account"; `src/app/shell/shell-pages.test.ts` "account page renders the shell around everything"; M2 |
| AT3 | T01, T03 | unit + source + manual | `nav.test.ts` "marks My interests on /account/interests"; `shell-pages.test.ts` "interests page renders the shell around everything"; M2 |
| AT4 | T01, T03, T04 | unit + manual | `nav.test.ts` current-tab cases; M3 |
| AT5 | T03 | source + manual | `shell-pages.test.ts` "the nav is outside Suspense, so every view gets it"; M4 |
| AT6 | T02 | source + manual | `src/app/shell/shell-scan.test.ts` "session screens and the root layout never render the nav"; existing `accounts-separation.test.ts` "AT5: session screens don't know about accounts"; M6 |
| AT7 | T02, T04 | source + manual | `shell-scan.test.ts` (same test, covers `src/app/setup`); `landing-shell.test.ts` "SetupLauncher is a no-op without the landing shell"; M6 step 4 |
| AT8 | T02, T04 | source + manual | `shell-scan.test.ts` "the nav reads nothing and sends nothing"; `accounts-separation.test.ts` amended A1 test; M5 (byte-identical `/` and static build) |
| AT9 | T02, T04 | source | `shell-scan.test.ts` "the nav reads nothing and sends nothing"; `landing-shell.test.ts` "the landing shell reads nothing and sends nothing"; amended A1 test |
| AT10 | T02 | source + manual | `shell-scan.test.ts` "plain links, never prefetched"; M7 |
| AT11 | (none, existing) | source | existing `accounts-separation.test.ts` "A2: one proxy, only for the account page and My interests" (unchanged, must stay green) |
| AT12 | T04 | source + manual | `landing-shell.test.ts` "Start hides the nav", "the landing resets when hidden"; M1 steps 4–7 |
| AT13 | T04 | source + manual | amended `accounts-separation.test.ts` A1 test; `landing-shell.test.ts` "no separate Account link"; M1 step 2 |
| AT14 | T02, T03, T04 | source + manual | `shell-scan.test.ts` "sticky, safe-area aware, full-height column"; M8 |
| AT15 | T02 | source + manual | `shell-scan.test.ts` "landmark, list, current page and tap size"; M9 |
| AT16 | T02 | source + manual | `shell-scan.test.ts` "labels are never truncated, hyphenation has a language"; M8 steps 3–4 |
| AT17 | T02 | source + manual | existing `design-system-scan.test.ts` (covers `src/app/shell/` automatically); `shell-scan.test.ts` "never the brand, gradient or focus colours"; M1 step 8 |
| AT18 | T02 | source + manual (production, after merge) | `shell-scan.test.ts` "the nav reads nothing and sends nothing" (no analytics import); M7 step 4 |
| AT19 | T01 | unit | `nav.test.ts` "hrefs are exact, with no query or fragment", "hrefs agree with the account constants" |
| AT20 | (none, existing) | existing source + manual | existing `interests-copy.test.ts` "review: a hidden page re-seeds from the stored set"; M3 steps 4–6 |
| AT21 | T02 | source + manual | `shell-scan.test.ts` session-screen test; existing separation tests; M6 step 5 |

### Manual checks (for the PR; run locally with `npm run build && npm start` unless noted)
- **M1 (AT1, AT12, AT13, AT17), landing.**
  1. Open `/` signed out at 390 × 844. Expected: the hero, "Start", and the nav at the bottom with "Plans", "My interests", "My account" in order. Plans has the filled die on a pill and darker text.
  2. Expected: no other "Account" link on the page.
  3. Hover the other tabs (desktop). Expected: text darkens and nothing else changes.
  4. Tap "Start". Expected: the nav disappears.
  5. Step through occasion, who, when, day and where. Expected: no nav at any step.
  6. Submit the Where step and watch "Creating…". Expected: still no nav, then the session page with no nav.
  7. Reload `/`. Expected: setup closed, nav shown.
  8. Switch the OS to dark mode. Expected: the bar is a raised surface with a hairline top edge, the current tab reads by its filled icon, and there's no pink anywhere in the nav.
- **M2 (AT2, AT3), signed out.**
  1. From `/`, tap "My account". Expected: the signed-out account view, nav with "My account" current.
  2. Tap "My interests". Expected: the sign-in view, nav with "My interests" current.
  3. Tap "Plans". Expected: `/` with the setup closed and "Plans" current.
- **M3 (AT4, AT20), signed in (tester account).**
  1. Tap "My interests". Expected: saved tiles, "My interests" current.
  2. Tap "Plans". Expected: `/`, setup closed, "Plans" current.
  3. Tap "My account". Expected: the signed-in view, "My account" current.
  4. On My interests, toggle a tile without saving.
  5. Tap "Plans", then "My interests". Expected: the tiles show the stored set and the toggle wasn't saved.
  6. Expected: no prompt at any point.
- **M4 (AT5), account states.**
  1. Without `SUPABASE_PUBLISHABLE_KEY` locally (or on a preview deployment), open `/account` and `/account/interests`. Expected: the unavailable view with the nav and the right tab current.
  2. Delete a throwaway account. Expected: "Your account is deleted." with the nav, "My account" current.
  3. Couldn't-check and load-failed can't be reproduced reliably. They're covered structurally by `shell-pages.test.ts` (the nav is outside `<Suspense>`).
- **M5 (AT8, P6), static and identical.**
  1. Run `npm run build`. Expected: `/` has the same route symbol as on `main` (static, not dynamic).
  2. Run `curl -s http://localhost:3000/ -o a.html` and then `curl -s -H 'Cookie: acct=x; acct-code-verifier=y' http://localhost:3000/ -o b.html`, then `cmp a.html b.html`. Expected: identical. (The browser never sends real account cookies to `/`, because their path is `/account`.)
  3. Sign in, sign out, sign in again and delete the account, viewing `/` each time. Expected: the nav looks identical every time.
  4. After the deletion, tap "Plans" then "My account". Expected: the signed-out view, not a stale signed-in one.
- **M6 (AT6, AT7, AT21), session screens.**
  1. Create a pair session.
  2. Open the link in a private window (join). Expected: no nav.
  3. Join, then check the picks, waiting, swipe, done and results screens, plus an expired code and `/s/doesnotexist`. Expected: no nav, and none of the three labels anywhere.
  4. On results, tap "Swipe again" and step through the setup. Expected: no nav at any step.
  5. While signed in on the creator's browser, open the session link there and on another device. Expected: no nav, account link or sign-in state on either.
- **M7 (AT10, AT18), network.**
  1. DevTools Network, "Preserve log" on. Load `/`, scroll, and hover all three tabs without tapping. Expected: no request to `/account` or `/account/interests`.
  2. Tap "My account". Expected: exactly one request for `/account` (RSC navigation).
  3. Repeat for "My interests". Expected: the same.
  4. **Production, after merge:** move `/` → `/account` → `/account/interests` → `/` with the nav and watch the `/_vercel/insights/view` payloads. Expected: URLs exactly `/`, `/account`, `/account/interests`, `/`, with no query, no fragment and no custom event.
- **M8 (AT14, AT16, P5), layout. Use a notched iPhone or the iOS Simulator; Chrome devtools can't emulate the safe-area inset.**
  1. Open `/`, `/account` (signed out, signed in, deleted) and `/account/interests` with all six tiles at 390 × 844, and scroll to the end. Expected: the last button or link is fully visible above the nav and tappable, and the bar's colour runs under the home indicator.
  2. Repeat at 320 × 568 (devtools is fine). Expected: the same.
  3. At 320px wide, check the labels. Expected: all three on one line, untruncated.
  4. At 200% text zoom (browser zoom or iOS Larger Text), check the labels. Expected: labels may wrap but nothing is clipped, and the bar grows.
  5. Open a swipe screen and a results screen in portrait and landscape. Expected: nothing sits under the notch or home indicator, and nothing moved compared with `main`.
- **M9 (AT15), keyboard and screen reader.**
  1. On `/account`, press Tab until the nav. Expected: Plans, then My interests, then My account, each with the 3px focus ring around the whole tab.
  2. With VoiceOver or NVDA, check the announcement. Expected: "Main, navigation", a list of 3 items, links named by their labels, and the current one announced as "current page".
  3. In devtools, check each tab's box. Expected: at least 48 × 48.

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 | Core nav items and current-tab rule | sonnet | none | A | todo |
| T02 | BottomNav component, AppNav/AppShell and safe-area viewport | sonnet | T01 | B | todo |
| T03 | Nav on the account page and My interests | sonnet | T02 | C | todo |
| T04 | Nav on the landing page, hidden while setup is open; drop the Account link | sonnet | T02 | C | todo |
| T05 | Docs: CLAUDE.md and the accounts spec amendment | sonnet | T03, T04 | D | todo |

T03 and T04 touch disjoint files and may run in parallel, but only in separate worktrees or cloud sessions.

## Decisions (user, 2026-11-26)
1. **Back from a just-created session:** the landing page resets whenever it is left, so Back shows the hero (P4).
2. **`viewport-fit=cover`:** the whole app, in the root layout (P5).
