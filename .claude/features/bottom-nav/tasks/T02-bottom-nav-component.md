# T02: BottomNav component, AppNav/AppShell and safe-area viewport

Feature: bottom-nav
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01
Covers: AT6, AT7 (scan part), AT8 and AT9 (nav part), AT10, AT14 (source part), AT15, AT16, AT17, AT18 (source part), AT21

## Goal
`src/app/shell/` exists with a token-only port of the snapshot's `BottomNav`, the app's `AppNav` and `AppShell`, and the shared page-column class. The root viewport has `viewportFit: "cover"`. Source scans prove the nav reads nothing, sends nothing, is never prefetched and never appears on session screens. No page renders it yet.

## Context to read first
- `CLAUDE.md`: *Design system* (tokens only, port the bundle but never import it, no `className`, global focus ring, no `sio-` classes), *Next 16 gotchas* (on* props need `"use client"`; account sign-in is read only under `/account`)
- `.claude/features/design-system/reference/components/BottomNav.md`, the `/* BottomNav */` section of `components/bundle.css`, `NAV_ICONS`, `NavIcon` and `BottomNav` in `components/bundle.js`, and `BottomNavProps` in `components/index.d.ts`. These are a reference only: never import them.
- `src/lib/core/nav.ts` (T01)
- `src/app/s/[code]/views/ui.tsx` (class-string style, the `active:scale-95` and `duration-120` conventions)
- `src/app/design-system-scan.test.ts` (what fails the build: palette colours, hex, `rounded-full`, `sio-`)
- `src/app/accounts-separation.test.ts` (helper style for source scans)
- `src/app/layout.tsx`

## Design (copied from plan.md)

### `src/app/shell/column.ts` (no directive)
`export const SHELL_COLUMN = "flex min-h-dvh flex-1 flex-col";`: the full-height page column whose last child is the nav. It's a plain module because a string exported from a `"use client"` file becomes a client reference in a server importer.

### `src/app/shell/bottom-nav.tsx` (server component: no `"use client"`, no `on*` props, no hooks)
```ts
export function BottomNav({ label, items, current }: { label: string; items: readonly NavItem[]; current: string })
```
Markup, exactly:
- `<nav aria-label={label} className="sticky bottom-0 z-10 w-full border-t border-line bg-surface-raised px-6 pt-2 pb-[calc(--spacing(2)+env(safe-area-inset-bottom,0px))]">`
- `<ul className="mx-auto grid max-w-sm grid-cols-3 gap-1">`, then for each `markCurrent(items, current)` item a `<li key={item.href}>` holding:
- `<Link href={item.href} prefetch={false} aria-current={item.current ? "page" : undefined} className={…}>` from `next/link`, where the class is the base `group flex min-h-12 min-w-12 flex-col items-center justify-center gap-1 rounded-md text-center no-underline [-webkit-tap-highlight-color:transparent]` plus `text-ink` when current, or `text-ink-muted hover:text-ink` otherwise.
  - The icon pill: `<span className="flex h-8 w-14 items-center justify-center rounded-pill transition-transform duration-120 ease-out group-active:scale-95 motion-reduce:transition-none motion-reduce:group-active:scale-100">`, plus `bg-surface-sunken` when current. Inside it, `<NavIcon name={item.icon} filled={item.current} />`.
  - The label: `<span className="text-caption wrap-break-word hyphens-auto transition-transform duration-120 ease-out group-active:scale-95 motion-reduce:transition-none motion-reduce:group-active:scale-100">{item.label}</span>`
- `NavIcon({ name, filled }: { name: NavIcon; filled: boolean })` (file-local): `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className="block size-6">`, with these shapes. `F` means `fill={filled ? "currentColor" : "none"}`.
  - `plans`: `<rect x="4" y="4" width="16" height="16" rx="4" F/>`, plus three pips `<circle r="1.5" stroke="none" className={filled ? "fill-surface-sunken" : "fill-current"}/>` at (cx, cy) = (9,9), (12,12) and (15,15).
  - `interests`: `<path d="M12 3c.6 4.9 4.1 8.4 9 9-4.9.6-8.4 4.1-9 9-.6-4.9-4.1-8.4-9-9 4.9-.6 8.4-4.1 9-9z" F/>`
  - `account`: `<circle cx="12" cy="8" r="4" F/>` and `<path d="M4.5 20.5c.6-3.9 3.6-6.5 7.5-6.5s6.9 2.6 7.5 6.5z" F/>`
- No `className` prop, no strings of its own, no `brand`, gradient or `focus` colour, no `fixed`, no `truncate`, `whitespace-nowrap` or `line-clamp`, no `outline-none`, no per-component focus classes.
- Add a one-line comment above the `<nav>` explaining why it's sticky rather than fixed: as the last child of a full-height column it never covers the last item, whatever its height.

### `src/app/shell/app-nav.tsx` (server component)
```ts
export function AppNav({ current }: { current: NavHref }) // returns <BottomNav label="Main" items={NAV_ITEMS} current={current} />
export function AppShell({ current, children }: { current: NavHref; children: ReactNode }) // returns <div className={SHELL_COLUMN}>{children}<AppNav current={current} /></div>
```

### `src/app/layout.tsx`
Change only the viewport: `export const viewport: Viewport = { colorScheme: "light dark", viewportFit: "cover" };`. `<html lang="en">` stays; hyphenation needs it.

## Files
- Create: `src/app/shell/column.ts`, `src/app/shell/bottom-nav.tsx`, `src/app/shell/app-nav.tsx`, `src/app/shell/shell-scan.test.ts`
- Modify: `src/app/layout.tsx`

## Steps
1. Write `src/app/shell/shell-scan.test.ts` (below). Watch it fail: the files don't exist yet, so read them lazily inside each `it`, or let the failure be a missing-file error.
2. Create `column.ts`, `bottom-nav.tsx` and `app-nav.tsx` exactly as designed, then change the viewport in `layout.tsx`.
3. Run `npm run check`, `npm test` and `npm run build`. After the build, run `grep -l "safe-area-inset-bottom" .next/static/css/*.css` (or search the `.next` CSS output). It must match, which proves the arbitrary `pb-[calc(...)]` compiled. If it doesn't, change the class to `pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]`, rebuild and re-check (and update the scan string if needed).
4. Check the build's route table: `/`, `/account` and `/account/interests` keep the same route symbols as before the change. Run `npm run build` on the parent commit first if unsure.

## Tests
File `src/app/shell/shell-scan.test.ts`. Read files with `readFileSync(join(process.cwd(), path), "utf8")`. `NAV_FILES` = `["src/lib/core/nav.ts", "src/app/shell/column.ts", "src/app/shell/bottom-nav.tsx", "src/app/shell/app-nav.tsx"]`.
- **"the nav reads nothing and sends nothing"** (AT8, AT9, AT18): no file in `NAV_FILES` contains any of `@/lib/auth`, `@supabase`, `@/lib/db`, `next/headers`, `cookies(`, `headers(`, `fetch(`, `"use server"`, `useActionState`, `startTransition`, `localStorage`, `sessionStorage`, `document.`, `window.`, `history.`, `location.`, `logEvent`, `console.`, `@vercel/analytics`, `track(`, `usePathname`, `useSearchParams`, `useRouter`, `<form`.
- **"the nav is a server component with no handlers"** (AT9): `bottom-nav.tsx` and `app-nav.tsx` don't match `/^\s*["']use client["']/`, `/\son[A-Z][A-Za-z]*=\{/` or `/\buse[A-Z]\w*\(/` (no hooks).
- **"plain links, never prefetched"** (AT10, AT19): `bottom-nav.tsx` contains `from "next/link"`, exactly one `<Link` (count occurrences), `href={item.href}` and `prefetch={false}`, and no `<a ` (only `Link`, so `prefetch` can't be lost) and no `` href={` `` template.
- **"landmark, list, current page and tap size"** (AT15): `bottom-nav.tsx` contains `<nav aria-label={label}`, `<ul`, `<li key={item.href}>`, `aria-current={item.current ? "page" : undefined}`, `aria-hidden="true"`, `focusable="false"`, `min-h-12` and `min-w-12`, and doesn't contain `outline-none`, `focus:` or `focus-visible:`. `app-nav.tsx` contains `label="Main"` and `items={NAV_ITEMS}`.
- **"sticky, safe-area aware, full-height column"** (AT14): `bottom-nav.tsx` contains `sticky`, `bottom-0` and `env(safe-area-inset-bottom` and doesn't match `/(?<![\w-])fixed(?![\w-])/`. `column.ts` contains `min-h-dvh` and `flex-col`. `app-nav.tsx` contains `className={SHELL_COLUMN}` and `<AppNav current={current} />`, with the nav after the children: within the `AppShell` function body, `indexOf("{children}") < indexOf("<AppNav current={current} />")`. `layout.tsx` contains `viewportFit: "cover"` and `colorScheme: "light dark"`.
- **"labels are never truncated, hyphenation has a language"** (AT16): `bottom-nav.tsx` contains `text-caption` and `hyphens-auto`, and doesn't contain `truncate`, `whitespace-nowrap`, `line-clamp` or `overflow-hidden`. `layout.tsx` contains `<html lang="en"`.
- **"never the brand, gradient or focus colours"** (AT17): `bottom-nav.tsx` doesn't match `/(?<![\w-])(?:text|bg|from|to|via|fill|stroke|border|ring|outline)-(?:brand|brand-end|focus|on-brand)(?![\w-])/` and doesn't contain `bg-linear` or `shadow-`. It contains `bg-surface-raised`, `border-line`, `bg-surface-sunken`, `text-ink-muted` and `text-ink`.
- **"no className prop and no own copy"** (snapshot rule): the `BottomNav` props type in `bottom-nav.tsx` doesn't match `/className\??\s*:/`, and the file contains none of `"Plans"`, `"My interests"`, `"My account"` or `"Main"` (the caller owns strings).
- **"icons follow the snapshot"**: `bottom-nav.tsx` contains the path strings `M12 3c.6 4.9 4.1 8.4 9 9-4.9.6-8.4 4.1-9 9-.6-4.9-4.1-8.4-9-9 4.9-.6 8.4-4.1 9-9z` and `M4.5 20.5c.6-3.9 3.6-6.5 7.5-6.5s6.9 2.6 7.5 6.5z`, plus `fill-surface-sunken`, `strokeWidth={2}` and `stroke="currentColor"`.
- **"session screens and the root layout never render the nav"** (AT6, AT7, AT21): recursively list every `.ts`/`.tsx` (non-test) file under `src/app/s` and `src/app/setup`, plus `src/app/layout.tsx`. None contains `AppNav`, `BottomNav`, `AppShell`, `LandingShell`, `shell/app-nav` or `shell/bottom-nav`. Assert the list has more than 20 files, so the scan isn't empty.
- The existing `src/app/design-system-scan.test.ts` and `src/app/client-handlers.test.ts` must pass unchanged with the new files (AT17).

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/app/shell/shell-scan.test.ts src/app/design-system-scan.test.ts src/app/client-handlers.test.ts src/app/accounts-separation.test.ts` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes, the compiled CSS contains `safe-area-inset-bottom`, and the route symbols for `/`, `/account` and `/account/interests` are unchanged
- [ ] One commit on the feature branch: `T02: BottomNav component, AppNav/AppShell and safe-area viewport`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Rendering the nav on any page (T03, T04).
- `LandingShell` and any `SetupLauncher` change (T04).
- Changing `src/app/accounts-separation.test.ts` (T04).
- Any token change (the snapshot adds none).

## Notes / blocked reason
- The compiled CSS (`.next/static/chunks/*.css`) contains `safe-area-inset-bottom`, so the `--spacing(2)` arbitrary value compiled as designed.
- To satisfy the "nav-aria-label on one line" scan, `<nav aria-label={label}` is kept on one line.
- Route symbols after the build: `/` static, `/account` and `/account/interests` partial prerender (unchanged; no page renders the nav yet).
