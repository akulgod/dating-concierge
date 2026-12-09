# Desktop shell: implementation plan

Spec: ./spec.md (must be `Status: approved`)
Status: draft <!-- draft → approved (user only) → building → done -->
Branch: `feat/desktop-shell`

## Design summary
Layout only, all in CSS and client components; no data, route, cookie, action or third party changes. One Tailwind breakpoint, `desktop:` (1024px), comes from the token `--breakpoint-desktop` in `@theme static`, and `--size-page` (864px) joins the sizes in `:root`. Every desktop rule is a `desktop:`-prefixed class, so nothing changes below 1024px. The nav gets a second form, `TopNav` (`src/app/shell/top-nav.tsx`), a sticky glass capsule rendered **first** in the shell column, `hidden desktop:block`; `BottomNav` gets `desktop:hidden`. Both are always in the HTML, so the server sends the same page to every width and CSS leaves exactly one "Main" landmark. `AppShell` renders both; `LandingShell`/`SetupShell` take a new `top` slot beside `nav` and hide both while setup is open. `ScreenActions` gets `desktop:mt-0`, so on desktop its buttons follow the content (the existing `pt-2` plus the column's 24px gap = 32px). The deck's keyboard rules move into a pure, unit-tested module `src/lib/core/deck-keys.ts`: arrows swipe only without modifiers, without auto-repeat, outside text fields; a repeated Enter keydown on Pass, Like (and the live-match pop-up's button) is `preventDefault`ed so a held Enter clicks once. Pass and Like get `aria-keyshortcuts`. A desktop-only, `aria-hidden` hint "← Pass · Like →" sits under them. Scan tests enforce the one-breakpoint rule, both nav forms, and no width reads on the server.

## Verified facts (findings)
- **Tailwind breakpoint from a token.** Installed `tailwindcss` is 4.3.3. In `node_modules/tailwindcss/dist/lib.js`, every `--breakpoint-<name>` theme variable registers a static variant `<name>:` as `@media (width >= <value>)`, plus `max-<name>:` (`width < value`) and the arbitrary `min-[…]:`/`max-[…]:`. So `--breakpoint-desktop: 1024px;` in `@theme static` gives `desktop:` = `@media (width >= 1024px)`. The value is read at build time; `var()` can't be used in a media query, which is why `tokens.css` writes the width literally. Base utilities sort before variants, so `hidden desktop:block` is `display:block` at ≥ 1024px.
- **Default breakpoints are kept.** Tailwind's default `sm` (40rem) stays, because the four tile grids use `sm:grid-cols-3` and changing it would change phones. `md`/`lg`/`xl`/`2xl` also stay defined but the design-system scan fails on any use. Tailwind's docs warn that breakpoints in mixed units (rem and px) may sort unexpectedly; that only matters when one element has both variants for the same property, so the scan also forbids `sm:` and `desktop:` on one line. The token is px (1024px), as the snapshot says.
- **`hover:`** in Tailwind 4 is wrapped in `@media (hover: hover)`, so a nav tab's hover darkening never sticks on touch (R10).
- **Held Enter on a button.** Chromium, Gecko and WebKit activate a focused `<button>` on Enter from the keydown/keypress default action, so each auto-repeat keydown (`repeat === true`) fires another `click`; `preventDefault()` on that keydown suppresses its click. Space activates on **keyup**, so a held Space already clicks once, on release. We therefore suppress only repeated Enter keydowns and leave Space to the browser (preventing Space repeats might cancel the release click in some engine; not worth the risk). AT26's manual check covers Enter and Space in Chrome, Firefox and Safari.
- **Auto-repeat flag.** `KeyboardEvent.repeat` is true for auto-repeated keydowns in all current engines (including X11, where browsers detect the synthetic release/press pairs). The arrow rule relies on it; no keyup tracking is needed.
- **Shortcut ARIA.** WAI-ARIA 1.2 `aria-keyshortcuts` takes UI Events `key` values, so Pass is `aria-keyshortcuts="ArrowLeft"` and Like `"ArrowRight"`. React passes `aria-*` through and its types include `aria-keyshortcuts`. Screen-reader support varies: Chromium exposes it as the accessible keyboard shortcut (NVDA reads it with "Report object shortcut keys", on by default); VoiceOver support is weaker. AT21 checks it by hand (see Questions, 1).
- **AT19 "as today".** Today's handler doesn't look at the focus target at all; it's true only because the swipe screen has no text field. The new rule adds the text-field guard explicitly.
- **Token test is red on the branch.** The committed snapshot added `size-page` and the `breakpoint` family, so `design-tokens.test.ts` (`sizes` length 5) fails now; T01 fixes it.
- **Session code and shells.** `src/app/page.tsx` is in the session-separation scan list (`accounts-separation.test.ts`), so it may name `AppTopNav` (no "account" in it) but never `/account/profiles`.

## Data model
None.

## Access control
No change. The width is never sent to the server (R3); no data access depends on it.

## Server logic
None. No route, action, header or cookie is added or read. Pages stay request-time exactly as today.

## Integrations
None.

## UI

### Tokens and breakpoint (`src/app/globals.css`)
- In `@theme static`, after the `--blur-glass` line: `--breakpoint-desktop: 1024px;` (with a one-line comment: the one width breakpoint, used as `desktop:`). No reset of `--breakpoint-*`.
- In the plain `:root` block, after `--size-deck`: `--size-page: 864px;`. Used as `max-w-(--size-page)`.

### Breakpoint rule (enforced by `design-system-scan.test.ts`)
- The only width variant is `desktop:`. `sm:` is allowed only as `sm:grid-cols-3`, once each, in exactly: `s/[code]/views/picks-form.tsx`, `account/interests/interests-form.tsx`, `account/profiles/profile-editor.tsx`, `f/[code]/friend-link-form.tsx`.
- Forbidden anywhere in `src/app` code: `md:`, `lg:`, `xl:`, `2xl:`…, `xs:`, any `max-…:` or `min-…:` (including `max-desktop:`, `min-[…]:`, `max-[…]:`), container variants `@sm:` etc., and a line with both `sm:` and `desktop:`.
- `globals.css` has no `@media` on `width`/`min-width`/`max-width` and exactly one `--breakpoint-` definition.

### `TopNav` (`src/app/shell/top-nav.tsx`, server component, no handlers)
Props: `{ label: string; items: readonly NavItem[]; current: string; home: NavHome }`, no `className`, no copy of its own.
- `<nav aria-label={label}>` classes: `pointer-events-none sticky top-0 z-10 hidden w-full pt-[calc(--spacing(3)+env(safe-area-inset-top,0px))] pr-[calc(--spacing(7)+env(safe-area-inset-right,0px))] pl-[calc(--spacing(7)+env(safe-area-inset-left,0px))] desktop:block`. The wrapper ignores the pointer so content scrolled under the transparent strip beside the capsule stays clickable.
- Capsule `<div>`: `pointer-events-auto mx-auto flex max-w-(--size-page) items-center justify-between gap-4 rounded-pill bg-glass p-2 shadow-(--shadow-float) backdrop-blur-glass backdrop-saturate-160 reduce-transparency:bg-surface-raised reduce-transparency:backdrop-filter-none`.
- Name: `<Link href={home.href} prefetch={false} className="flex min-h-(--size-tap) items-center rounded-pill px-4 text-button text-ink no-underline">{home.label}</Link>`. Never `aria-current`, no mark, no press scale, no hover.
- Tabs: `<ul className="flex flex-wrap items-center justify-end gap-1">`, one `<li key={item.href}>` per `markCurrent(items, current)` item, each `<Link href={item.href} prefetch={false} aria-current={item.current ? "page" : undefined}>` with classes (one line) `flex min-h-(--size-tap) items-center gap-2 rounded-pill px-4 no-underline [-webkit-tap-highlight-color:transparent] transition-transform duration-(--dur-press) ease-spring active:scale-94 motion-reduce:active:scale-100` plus `bg-surface-sunken text-ink` when current, else `text-ink-muted hover:text-ink`. Content: `<NavIcon name={item.icon} filled={item.current} />` then `<span className="text-caption wrap-break-word hyphens-auto">{item.label}</span>`. No `truncate`/`whitespace-nowrap`.
- Icons: `NavIcon` is exported from `bottom-nav.tsx` (unchanged) and imported by `top-nav.tsx`; the four drawn icons stay in one file.

### Nav data (`src/lib/core/nav.ts`)
`export type NavHome = { readonly href: string; readonly label: string };` and `export const NAV_HOME = { href: "/", label: "Swipe it out" } as const satisfies NavHome;`.

### Shell wiring (`src/app/shell/app-nav.tsx`, `landing-shell.tsx`, pages)
- `AppTopNav({ current }: { current: NavHref })` returns `<TopNav label="Main" items={NAV_ITEMS} current={current} home={NAV_HOME} />`. `AppNav` unchanged.
- `AppShell` renders `<AppTopNav current={current} />`, `{children}`, `<AppNav current={current} />` in that order inside `SHELL_COLUMN`.
- `LandingShell` (and its alias `SetupShell`) takes `{ top: ReactNode; nav: ReactNode; children }` and renders `{setupOpen ? null : top}{children}{setupOpen ? null : nav}`.
- `src/app/page.tsx`: `<LandingShell top={<AppTopNav current="/" />} nav={<AppNav current="/" />}>`.
- `src/app/account/profiles/page.tsx`: `<SetupShell top={<AppTopNav current="/account/profiles" />} nav={<AppNav current="/account/profiles" />}>`.
- `BottomNav`'s `<nav>` gains `desktop:hidden` (nothing else changes).
- Never under `src/app/s`, `src/app/f`, `src/app/setup` or `src/app/layout.tsx` (shell scan).

### Desktop placement (`ScreenActions` in `src/app/s/[code]/views/ui.tsx`)
Class becomes `"mt-auto flex w-full flex-col gap-3 pt-2 desktop:mt-0"`. Below 1024px unchanged; at ≥ 1024px the group follows the content 32px below it (8px padding + the parent's 24px gap), full column width, same order. The column itself (`SCREEN_MAIN`) is already centred and 400px; no change.

### Deck keyboard (`src/lib/core/deck-keys.ts`, client-safe, no imports)
```ts
export const PASS_KEY = "ArrowLeft";
export const LIKE_KEY = "ArrowRight";
export type KeyPress = { key: string; repeat: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; isComposing?: boolean };
export type KeyTarget = { tagName?: string; isContentEditable?: boolean } | null | undefined;
export function isTypingTarget(target: KeyTarget): boolean;        // INPUT, TEXTAREA, SELECT (any case) or isContentEditable === true
export function swipeForKey(e: KeyPress, target: KeyTarget): "like" | "pass" | null;
//   null if e.repeat, any of alt/ctrl/meta/shift, e.isComposing, or isTypingTarget(target);
//   LIKE_KEY → "like", PASS_KEY → "pass", anything else → null
export function isHeldEnter(e: { key: string; repeat: boolean }): boolean; // e.repeat && e.key === "Enter"
```
- `swipe-deck.tsx` keydown listener: `const action = swipeForKey(e, e.target instanceof HTMLElement ? e.target : null); if (action) commit(action === "like");`. It never calls `preventDefault`, so Alt+Left still goes Back (R12). `popupOpen()` still blocks in `commit`.
- `action-button.tsx` becomes `"use client"`; it sets `aria-keyshortcuts={kind === "like" ? LIKE_KEY : PASS_KEY}` and `onKeyDown={(e) => { if (isHeldEnter(e)) e.preventDefault(); }}`, both after `{...props}`, and adds `"onKeyDown" | "aria-keyshortcuts"` to its `Omit`. No visual change.
- `match-popup.tsx`: the `<dialog>` gets the same `onKeyDown` guard, so an Enter held from the matching like doesn't dismiss "It's a match!" before it's seen (decision D6).
- Keyboard hint in `swipe-deck.tsx`, directly after the Pass/Like row and before the save-failed alert: `<p aria-hidden="true" className="hidden text-caption text-ink-muted desktop:block">← Pass · Like →</p>` (U+2190, U+00B7, U+2192, plain characters). The deck's `gap-5` puts it 20px under the buttons; `display: none` below 1024px means no gap is added on phones. Shown in both rounds (both use `SwipeDeck`), not in the "All done!" state.

### States
No new empty/loading/error states. The nav and hint are static.

## Privacy enforcement
1. No personal data: nothing collected; the width is never sent, stored or logged. `width-privacy.test.ts` (T01) scans `src/` for `user-agent`, `sec-ch-`, `userAgent`, `innerWidth`, `outerWidth`, `screen.width`, `devicePixelRatio`, and a `matchMedia(` mentioning `width`; and checks `@vercel/analytics` is imported only by `src/app/analytics.tsx` with no `track(` anywhere (R3, AT3).
2. Nobody sees others' swipes / 3. results only after everyone: no view's content changes; every desktop class is layout only. The hint is static text.
4. Visitor sees only the occasion: no nav under `/s` or `/f` (shell scan, T06).
5–7. Unchanged. No new analytics event or prop.

## Ops & config
None: no dependency, env var, job, service or dashboard step. Deploy: merge (no `db push`).

## Decisions & risks
- **D1:** `--breakpoint-desktop` lives in `@theme static` as `1024px`, read by Tailwind at build time; `desktop:` is the only width variant, enforced by a scan rather than by resetting Tailwind's breakpoints, because resetting would also drop `sm` and risk changing the tile grids on phones.
- **D2:** Both nav forms are always rendered and CSS hides one (`hidden desktop:block` / `desktop:hidden`), as the snapshot requires; no client width detection, so the server HTML is width-independent.
- **D3:** `TopNav` reuses `NavIcon` from `bottom-nav.tsx` (exported, not moved) to keep the change small and the icons in one file.
- **D4:** `LandingShell` gets a separate `top` slot rather than one `nav` node, because the top bar must come first in DOM order (tab and reading order), which CSS `order` can't fix.
- **D5:** The top bar's transparent wrapper is `pointer-events-none` with the capsule `pointer-events-auto`, so content scrolled beside the capsule stays clickable.
- **D6:** The held-Enter guard also goes on the live-match pop-up, so an Enter held from the like that made the match doesn't instantly dismiss "It's a match!". It's outside R19's letter but in its spirit (Questions, 2).
- **D7:** Space is left to the browser (it clicks once on release); only repeated Enter keydowns are prevented (see findings).
- **D8:** The arrow rule ignores keys typed into INPUT, TEXTAREA, SELECT and contenteditable, and during IME composition.
- **Risk:** `aria-keyshortcuts` isn't announced by every screen reader (see Questions, 1). **Risk:** the mixed-unit breakpoint sort; mitigated by the scan rule above. **Risk:** visual regressions at phone widths; every desktop change is `desktop:`-prefixed or `display:none` below 1024px, and AT1 compares screenshots against `main`.

## Acceptance test mapping
| AT | Task | Test type | Test location / manual steps |
|----|------|-----------|------------------------------|
| AT1 | T08 | manual | PR check M1 in T08 (375px and 1023px screenshots vs `main`) |
| AT2 | T06 | manual | T06 manual check 1 (resize 1023↔1024 on `/account/plans`) |
| AT3 | T01, T08 | unit (source scan) + manual | `src/app/width-privacy.test.ts`; T08 M2 (curl with two user agents, diff) |
| AT4 | T08 | manual | T08 M3 (join screen at 375 and 1440) |
| AT5 | T08 | manual | T08 M4 (group of 3, swipe and done screens, accessibility tree) |
| AT6 | T06 | manual | T06 manual check 2 |
| AT7 | T06 | unit (source scan) | `src/app/shell/shell-scan.test.ts`, `shell-pages.test.ts` |
| AT8 | T06 | unit (source scan) + manual | `src/app/shell/landing-shell.test.ts`; T06 manual check 3 |
| AT9 | T05, T06 | unit (source scan) + manual | `shell-scan.test.ts` "top nav" block; T06 manual check 4 |
| AT10 | T06 | manual | T06 manual check 5 |
| AT11 | T05, T06 | unit (source scan) + manual | `shell-scan.test.ts` "top nav" block; T06 manual check 6 |
| AT12 | T03, T07 | manual | T07 manual check 1 (join + swipe at 1440×900), T03 manual check 1 |
| AT13 | T07 | unit (source scan) + manual | `src/app/s/[code]/views/ui-tide.test.ts`; T07 manual check 2 |
| AT14 | T08 | manual | T08 M5 (touch emulation at 1180px) |
| AT15 | T08 | manual | T08 M6 (1280px at 200% zoom) |
| AT16 | T02, T03 | unit + source scan + manual | `src/lib/core/deck-keys.test.ts`; `src/app/s/[code]/views/swipe-deck-keys.test.ts`; T03 manual check 2 |
| AT17 | T02, T03 | unit + manual | `deck-keys.test.ts`; T03 manual check 3 |
| AT18 | T02, T03 | unit + manual | `deck-keys.test.ts`; T03 manual check 4 (pair, live match) |
| AT19 | T02, T03 | unit + source scan | `deck-keys.test.ts`; `swipe-deck-keys.test.ts` |
| AT20 | T03 | source scan + manual | `swipe-deck-keys.test.ts`; T03 manual check 5 |
| AT21 | T03, T04, T08 | source scan + manual | `swipe-deck-keys.test.ts` (hint `aria-hidden`), `deck-buttons-keys.test.ts` (`aria-keyshortcuts`); T08 M7 (screen reader) |
| AT22 | T01, T05 | unit (source scan) | `src/app/design-system-scan.test.ts`, `shell-scan.test.ts` |
| AT23 | T08 | manual | T08 M8 (reduced motion + transparency) |
| AT24 | T01 | unit | `src/app/design-tokens.test.ts` (snapshot already committed) |
| AT25 | T01, T08 | unit (source scan with fixtures) + review | `design-system-scan.test.ts` breakpoint block; CLAUDE.md edits in T08 |
| AT26 | T02, T04 | unit + source scan + manual | `deck-keys.test.ts`; `deck-buttons-keys.test.ts`; T04 manual check 1 |

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 | Desktop tokens, breakpoint scan and width-privacy scan | sonnet | none | A | todo |
| T02 | Deck key rules in core | sonnet | none | A | todo |
| T03 | Deck arrow keys and desktop hint | sonnet | T01, T02 | B | todo |
| T04 | Pass/Like shortcuts and held-Enter guard | sonnet | T02 | B | todo |
| T05 | TopNav component | sonnet | T01 | B | todo |
| T06 | Wire TopNav into the shells and hide BottomNav on desktop | sonnet | T05 | C | todo |
| T07 | ScreenActions follow the content on desktop | sonnet | T01 | B | todo |
| T08 | CLAUDE.md desktop wording and final manual checks | sonnet | T01–T07 | D | todo |

Parallelism: A (T01, T02) touch disjoint files. In B, T03, T04, T05 and T07 touch disjoint files (T03: `swipe-deck.tsx`; T04: `action-button.tsx`, `match-popup.tsx`; T05: `top-nav.tsx`, `bottom-nav.tsx` export, `nav.ts`, `shell-scan.test.ts`, `design-system-scan.test.ts` glass list; T07: `ui.tsx`). T01 and T05 both edit `design-system-scan.test.ts`, so T05 runs after T01. Per CLAUDE.md, parallel only in separate worktrees; one at a time per checkout.

## Questions for the user
1. How should Pass and Like announce their arrow keys to screen readers? (a) `aria-keyshortcuts` only, recommended (the standard attribute, nothing extra read on phones; support varies, AT21 verifies it); (b) `aria-keyshortcuts` plus a description such as "Shortcut: left arrow key" (always announced, also on phone screen readers where there's no keyboard); (c) description only.
2. Should a held Enter also be stopped from dismissing the "It's a match!" pop-up? (a) Yes, recommended (otherwise the Enter that made the match can close the pop-up before it's seen); (b) No, limit the guard to Pass and Like as R19 says.
