# T05: TopNav component

Feature: desktop-shell
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01
Covers: AT9 (source part), AT11 (source part), AT22 (glass and mark roles)

## Goal
`TopNav` exists as a server component (`src/app/shell/top-nav.tsx`) following `TopNav.md`, with `NAV_HOME` in `src/lib/core/nav.ts`, the design-system glass allowlist updated, and source-scan tests. It isn't rendered anywhere yet (T06 wires it).

## Context to read first
- `CLAUDE.md` (Design system roles; "The bottom nav is per page"; tokens-only rules; spacing scale)
- `.claude/features/design-system/reference/components/TopNav.md` and `BottomNav.md`
- `src/app/shell/bottom-nav.tsx` (copy patterns; `NavIcon`)
- `src/lib/core/nav.ts`, `src/lib/core/nav.test.ts`
- `src/app/shell/shell-scan.test.ts`
- `src/app/design-system-scan.test.ts` (test "glass only on the nav and action buttons, with reduced transparency")

## Design (copied from plan.md)
- `src/lib/core/nav.ts`: add
  `export type NavHome = { readonly href: string; readonly label: string };`
  `export const NAV_HOME = { href: "/", label: "Swipe it out" } as const satisfies NavHome;`
- `src/app/shell/bottom-nav.tsx`: change `function NavIcon` to `export function NavIcon`. Nothing else in this file changes in this task.
- `src/app/shell/top-nav.tsx` (no `"use client"`, no hooks, no handlers):
  - `import Link from "next/link";`, `import { markCurrent, type NavHome, type NavItem } from "@/lib/core/nav";`, `import { NavIcon } from "./bottom-nav";`
  - `export function TopNav({ label, items, current, home }: { label: string; items: readonly NavItem[]; current: string; home: NavHome })`
  - `<nav aria-label={label} className="pointer-events-none sticky top-0 z-10 hidden w-full pt-[calc(--spacing(3)+env(safe-area-inset-top,0px))] pr-[calc(--spacing(7)+env(safe-area-inset-right,0px))] pl-[calc(--spacing(7)+env(safe-area-inset-left,0px))] desktop:block">` with a short comment: sticky as the page's first element so content scrolls under the glass; the transparent wrapper ignores the pointer so content beside the capsule stays clickable; hidden below the desktop breakpoint, where the bottom nav shows.
  - Capsule: `<div className="pointer-events-auto mx-auto flex max-w-(--size-page) items-center justify-between gap-4 rounded-pill bg-glass p-2 shadow-(--shadow-float) backdrop-blur-glass backdrop-saturate-160 reduce-transparency:bg-surface-raised reduce-transparency:backdrop-filter-none">`
  - Name: `<Link href={home.href} prefetch={false} className="flex min-h-(--size-tap) items-center rounded-pill px-4 text-button text-ink no-underline">{home.label}</Link>` (no `aria-current`, never current).
  - Tabs: `<ul className="flex flex-wrap items-center justify-end gap-1">` → `{markCurrent(items, current).map((item) => (<li key={item.href}><Link href={item.href} prefetch={false} aria-current={item.current ? "page" : undefined} className={`flex min-h-(--size-tap) items-center gap-2 rounded-pill px-4 no-underline [-webkit-tap-highlight-color:transparent] transition-transform duration-(--dur-press) ease-spring active:scale-94 motion-reduce:active:scale-100 ${item.current ? "bg-surface-sunken text-ink" : "text-ink-muted hover:text-ink"}`}><NavIcon name={item.icon} filled={item.current} /><span className="text-caption wrap-break-word hyphens-auto">{item.label}</span></Link></li>))}`
  - Keep the whole tab class template on one source line (the press-scale scan checks `active:scale-94` and `motion-reduce:active:scale-100` on the same line).
  - No `truncate`, `whitespace-nowrap`, `line-clamp`, `overflow-hidden`, `<button`, `<form`, `<input`, `fixed`, `TideMark`, `tide-mark`, brand/focus colours, or copy of its own.
- `design-system-scan.test.ts`: in "glass only on the nav and action buttons, with reduced transparency", add `"shell/top-nav.tsx"` to `allowed` and rename the test "glass only on the nav (bottom capsule or desktop top bar) and the action buttons, with reduced transparency".

## Files
- Create: `src/app/shell/top-nav.tsx`
- Modify: `src/app/shell/bottom-nav.tsx` (export `NavIcon` only)
- Modify: `src/lib/core/nav.ts`, `src/lib/core/nav.test.ts`
- Modify: `src/app/shell/shell-scan.test.ts`, `src/app/design-system-scan.test.ts`

## Steps
1. Write the tests; see them fail.
2. Implement `NAV_HOME`, export `NavIcon`, create `top-nav.tsx`, update the glass allowlist.
3. `npm run check`, `npm test`.

## Tests
`src/lib/core/nav.test.ts`
- "home link": `NAV_HOME` equals `{ href: "/", label: "Swipe it out" }`; `NAV_HOME.href === NAV_ITEMS[0].href`; `markCurrent(NAV_ITEMS, NAV_HOME.href)` still marks only Plans.

`src/app/shell/shell-scan.test.ts`
- Add `"src/app/shell/top-nav.tsx"` to `NAV_FILES` (the "reads nothing and sends nothing" test then covers it).
- New `describe("top nav source")` reading `top-nav.tsx` as `TOP`:
  - "a server component with no handlers": no `"use client"`, no `on[A-Z]…={`, no `use[A-Z]…(`.
  - "plain links, never prefetched": `<Link` appears exactly 2 times, `prefetch={false}` exactly 2 times; contains `href={home.href}` and `href={item.href}`; no `<a `, no ``href={` ``, no `?`-query in any href.
  - "landmark, current page, tap size": contains `<nav aria-label={label}`, `<ul`, `<li key={item.href}>`, `aria-current={item.current ? "page" : undefined}`; `aria-current` appears exactly once (the name is never current); `min-h-(--size-tap)` appears 2 times; no `outline-none`, `focus:`, `focus-visible:`.
  - "desktop only, sticky at the top": contains `hidden`, `desktop:block`, `sticky`, `top-0`, `pt-[calc(--spacing(3)+env(safe-area-inset-top,0px))]`, `pl-[calc(--spacing(7)+env(safe-area-inset-left,0px))]`, `pr-[calc(--spacing(7)+env(safe-area-inset-right,0px))]`, `max-w-(--size-page)`, `pointer-events-none`, `pointer-events-auto`; does not match `/(?<![\w-])fixed(?![\w-])/`; no `bottom-0`.
  - "a glass capsule like the bottom nav": contains `rounded-pill bg-glass p-2 shadow-(--shadow-float) backdrop-blur-glass backdrop-saturate-160`, `reduce-transparency:bg-surface-raised`, `reduce-transparency:backdrop-filter-none`; the only `shadow-` match is `shadow-(--shadow-float)`.
  - "quiet colours and no mark": no brand/brand-end/focus/on-brand colour utility (reuse the bottom-nav regex), no `bg-linear`, no `TideMark`, no `tide-mark`; contains `bg-surface-sunken`, `text-ink-muted`, `text-ink`; every `hover:` occurrence is `hover:text-ink`.
  - "press on the spring, not under reduced motion": contains `active:scale-94`, `motion-reduce:active:scale-100`, `duration-(--dur-press) ease-spring`; no `duration-\d`.
  - "labels never truncated": contains `text-caption`, `hyphens-auto`; none of `truncate`, `whitespace-nowrap`, `line-clamp`, `overflow-hidden`.
  - "shares the bottom nav's icons and owns no copy": contains `import { NavIcon } from "./bottom-nav";` and `<NavIcon name={item.icon} filled={item.current} />`; no `<svg`; none of `"Plans"`, `"Friends"`, `"Interests"`, `"Account"`, `"Main"`, `Swipe it out`; the props slice (from `export function TopNav` to `return (`) has no `className` prop.
  - "nothing interactive but links": no `<button`, `<form`, `<input`, `<select`, `<details`.
- Existing "icons follow the snapshot" still reads `bottom-nav.tsx` and passes.

`src/app/design-system-scan.test.ts`
- The renamed glass test passes with `shell/top-nav.tsx` in `allowed` (it checks both reduce-transparency classes in each allowed file).

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/app/shell src/lib/core/nav.test.ts src/app/design-system-scan.test.ts` passes
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T05: TopNav component`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Rendering `TopNav` on any page, `AppTopNav`, `LandingShell`'s `top` slot, `BottomNav`'s `desktop:hidden` (all T06).
- Moving `NavIcon` to its own file.

## Notes / blocked reason
Done as designed; no deviations. `TopNav` is not rendered anywhere yet (T06).
