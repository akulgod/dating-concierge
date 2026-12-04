# Tide: implementation plan

Spec: ./spec.md (`Status: approved`, 2026-12-04, A8 and A16 accepted)
Status: building <!-- draft → approved (user only) → building → done -->
Branch: `feat/tide` (one PR, D6). Snapshot: `.claude/features/design-system/reference/` (16668cc).

## Design summary
Tide is a token-and-class port. Only T01 edits `src/app/globals.css`, and it puts everything there:
- every token;
- two custom variants (`reduce-transparency:`, `tall:`);
- the mark keyframes and `animate-*` names;
- the hero type utility;
- the seven category-art utilities and the Tide mark's background, written as `@utility` blocks whose colours are all `var(--color-…)`.

Later tasks only use those classes. Components keep their files, props and copy, and change class strings only.

There are three small structural additions:
1. **`ScreenActions`** in `ui.tsx` is the thumb-first bottom group (`mt-auto`). Every screen's trailing buttons go in it.
2. **`SCREEN_MAIN` and `SCREEN_BODY`** in `src/app/shell/column.ts` are one literal Tide column, used by all six `<main>`s.
3. **`tide-mark.tsx`** is a server-safe, CSS-only mark with three states: landing morph, match reveal, and the pop-up's still mark.

The deck keeps its ref guards, thresholds, queue and commit-time `matchMedia`. Its new motion comes from:
- the top card's inline transform (as today), plus classes that pick the transition for each state;
- the next card's growth, set by one inline CSS variable (`--grow`) and applied only under `motion-safe:`.

Nothing reads reduced motion during render, so there's no hydration mismatch. Every commit leaves `npm run check` and `npm test` green. Each task updates the pinned tests it affects. The tightened scans (AT4, AT5) land last, once nothing violates them.

## Data model
None. No migration, no `db:types` change.

## Access control
No change. No route, action, cookie, header, query or DB read is added or changed (R50, AT11).

## Server logic
None.

## Integrations
None new. Figtree comes from `next/font/google` at build time, as Bricolage does today (R10, R51).

## Tokens and global CSS (T01; the only task that edits `globals.css`)
`src/app/globals.css` has this shape, in this order. Values come from `reference/tokens.json`.

1. `@import "tailwindcss";`
2. Custom variants (Tailwind 4.3.3 has none built in):
   - `@custom-variant reduce-transparency (@media (prefers-reduced-transparency: reduce));`
   - `@custom-variant tall (@media (min-height: 800px));`
3. `@theme static { … }` holds:
   - **Resets:** `--color-*: initial; --radius-*: initial; --shadow-*: initial; --blur-*: initial; --ease-*: initial; --animate-*: initial;`
   - **Font:** `--font-sans: var(--font-figtree), ui-rounded, system-ui, sans-serif;`
   - **Colours:** all 33 `--color-<name>` with light values. `--color-pass: var(--color-ink-muted);` and `--color-focus: var(--color-brand);` (aliases). `--color-glass: #ffffffdb;`. `--color-cat-neutral-from/-to`.
   - **Radii:** `--radius-tile: 18px; --radius-md: 24px; --radius-card: 32px; --radius-pill: 9999px;` and no `--radius-sm`.
   - **Type:** the nine `--text-<name>`, `--text-<name>--line-height`, `--text-<name>--font-weight` and `--text-<name>--letter-spacing` (where given). `display` stays 42px / 44px. `title` has weight 750. `button` is 18px.
   - **Blur:** `--blur-glass: 20px;`
   - **Easings:** `--ease-out: cubic-bezier(0.16, 1, 0.3, 1); --ease-spring: linear(…exact snapshot value…); --ease-in-out: cubic-bezier(0.45, 0, 0.55, 1);`
   - **Defaults:** `--default-transition-duration: var(--dur-instant); --default-transition-timing-function: var(--ease-out);`
   - **Animations:** `--animate-morph: tide-morph var(--dur-morph) var(--ease-in-out) infinite alternate;`, `--animate-mark-in: tide-mark-in var(--dur-reveal) var(--ease-spring) both;` and `--animate-rise: tide-rise var(--dur-reveal) var(--ease-spring) both;`, with their `@keyframes` inside `@theme`:
     - `tide-morph`: 0% `border-radius: 42% 58% 63% 37% / 45% 40% 60% 55%; transform: rotate(0deg)`; 50% `border-radius: 60% 40% 38% 62% / 55% 62% 38% 45%`; 100% `border-radius: 38% 62% 55% 45% / 40% 52% 48% 60%; transform: rotate(40deg)`.
     - `tide-mark-in`: `from { transform: scale(0.6); opacity: 0.4; }`
     - `tide-rise`: `from { transform: translateY(12px); opacity: 0.4; }`
4. One top-level `:root { … }` (the parity test reads only the first) holds the light shadows (`--shadow-card`, `--shadow-float`, `--shadow-button`), the six `--dur-*` and the five `--size-*`. They're plain custom properties, used as `shadow-(--shadow-x)`, `duration-(--dur-x)` and `min-h-(--size-x)`. Don't put `--size-*` in `@theme`: Tailwind reads `--size-*` as the `size-*` utility namespace.
5. `@media (prefers-color-scheme: dark) { :root { … } }` holds every dark colour (surface ×3, glass, ink ×2, line ×2, brand, focus, like, danger, attribution, google ×3, cat-neutral ×2) and the three dark shadows.
6. Utilities. Each `color-mix()` sits on one line, and every colour inside it is a `var(--color-…)`:
   - `@utility type-hero { font-size: clamp(36px, 11vw, 48px); line-height: 1.05; font-weight: var(--text-display--font-weight); letter-spacing: var(--text-display--letter-spacing); }`
   - `@utility tide-mark { border-radius: 42% 58% 63% 37% / 45% 40% 60% 55%; background: radial-gradient(55% 55% at 30% 26%, color-mix(in oklch, var(--color-brand) 50%, var(--color-on-brand)) 0%, transparent 70%), linear-gradient(135deg, var(--color-brand), var(--color-brand-end)); }`
   - Seven art utilities: `art-food-drink` (tokens `cat-food-*`), `art-entertainment`, `art-active`, `art-outdoors`, `art-culture`, `art-chill` and `art-neutral`. Each is `background: radial-gradient(70% 70% at 18% 20%, var(--color-cat-X-from) 0%, transparent 70%), radial-gradient(80% 80% at 86% 86%, var(--color-cat-X-to) 0%, transparent 72%), linear-gradient(135deg, color-mix(in oklch, var(--color-cat-X-from) 55%, var(--color-cat-X-to)), color-mix(in oklch, var(--color-cat-X-to) 70%, var(--color-cat-X-from)));`
7. `@layer base`:
   - `html` keeps `color-scheme: light dark; background-color: var(--color-surface); color: var(--color-ink);`
   - add `h1, h2 { text-wrap: balance; }`
   - keep `:focus-visible { outline: 3px solid var(--color-focus); outline-offset: 2px; }`

Spacing has no CSS variables. Tailwind's default `--spacing` (0.25rem, 4px) stays, so `p-7` is `space-7` (28px). Never redefine `--spacing`.

`src/app/layout.tsx`: `import { Figtree } from "next/font/google"` and `const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });`. Give it no `weight` (so it loads the variable 300–900 font) and no `axes`. Use `figtree.variable` on `<html>`. Nothing else changes.

## Class vocabulary (decided; tasks copy these literally)
- **Durations:** always `duration-(--dur-instant|press|fly|settle)`. Never `duration-<number>`: Tailwind still emits numeric durations without a theme value. The only arbitrary duration is the deck's `motion-reduce:duration-[200ms]`.
- **Easings:** `ease-out`, `ease-spring` and `ease-in-out` now resolve to Tide's curves through `@theme`.
- **Press:** buttons, tiles and the Google button use `transition-transform duration-(--dur-press) ease-spring active:scale-96 disabled:scale-100 motion-reduce:scale-100`. `disabled:` is ordered after `active:`, and media variants after both, so a disabled or reduced-motion control never scales. Action buttons use `active:scale-90`, and the nav icon pill uses `group-active:scale-94`.
- **Disabled:** `disabled:opacity-60`.
- **Glass** (only in `action-button.tsx` and `bottom-nav.tsx`): `bg-glass backdrop-blur-glass backdrop-saturate-160 shadow-(--shadow-float) reduce-transparency:bg-surface-raised reduce-transparency:backdrop-filter-none`.
- **Sizes:** `min-h-(--size-button)`, `size-(--size-action)`, `max-w-(--size-column)`, `h-[min(var(--size-deck),60vh)]`. Use `min-h-12` (48px) for taps.
- **Rings:**
  - secondary button and fields: `border-[1.5px] border-line-strong`;
  - danger button: `border-2 border-danger` (`account-copy.test.ts` pins `border-2`, `border-danger` and `text-danger`);
  - selected tile: `border-2 border-ink`;
  - stamps: `border-3 border-like` / `border-pass`.

## Components (decided class strings)

### `src/app/s/[code]/views/ui.tsx` (T02, T07)
Each style is a plain string literal; `account-copy.test.ts` matches `const dangerButton =\s*"…"`.
- `primaryButton = "flex min-h-(--size-button) w-full items-center justify-center rounded-pill bg-brand px-6 py-3 text-center text-button text-on-brand shadow-(--shadow-button) transition-transform duration-(--dur-press) ease-spring active:scale-96 disabled:scale-100 disabled:opacity-60 motion-reduce:scale-100"`
- `secondaryButton = "flex min-h-(--size-button) w-full items-center justify-center rounded-pill border-[1.5px] border-line-strong bg-transparent px-6 py-3 text-center text-button text-ink transition-transform duration-(--dur-press) ease-spring active:scale-96 disabled:scale-100 disabled:opacity-60 motion-reduce:scale-100"`
- `dangerButton = "flex min-h-(--size-button) w-full items-center justify-center rounded-pill border-2 border-danger bg-transparent px-6 py-3 text-center text-button text-danger transition-transform duration-(--dur-press) ease-spring active:scale-96 disabled:scale-100 disabled:opacity-60 motion-reduce:scale-100"`
- `export function ScreenActions({ children }: { children: ReactNode })` renders `<div className="mt-auto flex w-full flex-col gap-3 pt-2">`. With the parent's `gap-6`, that puts `space-8` above the group, and `space-3` between its items.
- **`ScreenHeader`** has props `{ title, emoji?, mark?: MarkKind, subtitle?, size = "screen", level = 1 }`. There's no `className`, and `level` stays.
  - Container: `` `flex flex-col items-center ${size === "hero" ? "gap-4" : "gap-3"} text-center text-ink` ``.
  - Lead: `mark ? <TideMark kind={mark} /> : emoji && <div aria-hidden className="text-5xl leading-none">{emoji}</div>` (48px).
  - Heading class: `size === "hero" ? "type-hero" : "text-title"`, plus `" motion-safe:animate-rise"` when `mark === "match"`.
  - Subtitle: `text-body text-ink-muted`.
- `mark` arrives in T07. T02 restyles the header without it.

### `src/app/s/[code]/views/tide-mark.tsx` (T07, new, no directive)
`export type MarkKind = "landing" | "match" | "still";`, and `export function TideMark({ kind }: { kind: MarkKind })` renders `<div aria-hidden className={MARK[kind]} />` with:
- `landing: "tide-mark mb-2 size-37 motion-safe:animate-morph"` (148px, slow morph);
- `match: "tide-mark size-22 motion-safe:animate-mark-in"` (88px, the reveal);
- `still: "tide-mark size-22"` (88px, no animation; the pop-up, D7).

The reveal is plain CSS that runs when the element mounts. React keeps the DOM across `router.refresh()` and swap state, so it plays once per mount and doesn't replay on re-renders (R40).

### `src/app/shell/column.ts` (T03)
- `SCREEN_MAIN = "mx-auto flex w-full max-w-(--size-column) flex-1 flex-col items-center pt-[calc(--spacing(12)+env(safe-area-inset-top,0px))] pr-[calc(--spacing(7)+env(safe-area-inset-right,0px))] pb-[calc(--spacing(12)+env(safe-area-inset-bottom,0px))] pl-[calc(--spacing(7)+env(safe-area-inset-left,0px))] text-center"`
- `SCREEN_BODY = "flex w-full flex-1 flex-col items-center gap-6"`

Used as `<main className={SCREEN_MAIN}><div className={SCREEN_BODY}>` on `/`, `/s/[code]`, `/account`, `/account/interests`, `/account/plans` and `/account/profiles`. Content starts at the top, with no `justify-center`. On nav screens `<main>` keeps its bottom inset, which puts a little more room above the capsule. That's accepted, to keep one literal.

### `SetupLauncher` (`src/app/setup/setup-flow.tsx`, T03)
New optional prop `before?: ReactNode`. When closed, it renders `<>{children}<ScreenActions>{before}<Button …>{label}</Button>{after}</ScreenActions></>`. Callers that put JSX in `before` build it in a `const` first, so `<SetupLauncher[^>]*>\s*\{summaryEl\}` (`setup-summary.test.ts`) still matches.

### Cards and the deck (T05)
- **Art:** `categoryArt(category)` returns `ART[category] ?? "art-neutral"`, where `ART` maps the six slugs to the literals `art-food-drink` … `art-chill`. No `bg-linear` remains.
- **`ActivityCard` frame:** `flex h-full w-full flex-col overflow-hidden rounded-card bg-surface-raised text-left text-ink shadow-(--shadow-card)`, with no `ring-*`.
  - Art: `min-h-30 flex-1`, emoji `text-8xl`.
  - Body: `flex flex-col gap-2 p-6`.
  - `Chip` is unchanged.
- **`PlaceCard`:** `FRAME` is the same frame string with no ring, and each body is `p-6`. The logo's 10px pull moves from `place-card.tsx` into `google-maps-attribution.tsx`, as `export function CardLogoPull({ children }: { children: ReactNode })` (`<div className="-ms-2.5">{children}</div>`). `place-card.tsx` then reads `<CardLogoPull>` + `<GoogleMapsLogo />` + `</CardLogoPull>`. That keeps `place-card-privacy.test.ts` (one `<GoogleMapsLogo />`, after `<PhotoCredit`) and `google-maps-attribution.test.ts` (no `variant` or `Outline`) green, and the off-scale value stays inside an AT4-exempt Google file. `place-photo.tsx` is unchanged.
- **`ActionButton`:** `` `inline-flex size-(--size-action) items-center justify-center rounded-pill bg-glass text-3xl leading-none shadow-(--shadow-float) backdrop-blur-glass backdrop-saturate-160 transition-transform duration-(--dur-press) ease-spring active:scale-90 disabled:scale-100 disabled:opacity-60 motion-reduce:scale-100 reduce-transparency:bg-surface-raised reduce-transparency:backdrop-filter-none ${kind === "like" ? "text-like" : "text-pass"}` ``
- **`SwipeDeck`.** The physics, refs, queue, keys, pop-up wiring and copy are unchanged.
  - `const FLY_MS = 260;` (= `dur-fly`; the `setTimeout` needs a number).
  - Stack: `relative h-[min(var(--size-deck),60vh)] w-full`.
  - `const grow = flying ? 1 : overlay;` (`overlay` is unchanged: `Math.min(Math.abs(dx) / THRESHOLD_PX, 1)`).
  - **Next card:** `style={{ "--grow": grow } as CSSProperties}` and `` className={`pointer-events-none absolute inset-0 motion-safe:scale-[calc(0.95+0.05*var(--grow))] motion-safe:opacity-[calc(0.8+0.2*var(--grow))] ${dragging ? "" : "motion-safe:transition-[scale,opacity] motion-safe:duration-(--dur-settle) motion-safe:ease-spring"}`} ``. Under reduced motion none of these apply, so the card is at full size and full opacity.
  - **Top card:** keep `touchAction: "none"` and `` transform: `translateX(${offset}px) rotate(${offset / 20}deg)` `` in `style`. Remove the inline `transition`. The class is `` `absolute inset-0 cursor-grab select-none ${dragging ? "transition-none motion-safe:scale-102" : flying ? "transition-[transform,scale] duration-(--dur-fly) ease-out" : "transition-[transform,scale] duration-(--dur-settle) ease-spring motion-reduce:duration-[200ms] motion-reduce:ease-out"}` ``. Tailwind's `scale-*` sets the CSS `scale` property, which composes with the inline `transform`.
  - **Stamps:** `pointer-events-none absolute left-4 top-4 -rotate-12 rounded-pill border-3 border-like bg-surface-raised px-4 py-1 text-stamp text-like` (YES), and the mirror `right-4 top-4 rotate-12 … border-pass … text-pass` (NOPE). The opacity styles are unchanged.
  - **Why classes and a CSS variable:** reading `prefers-reduced-motion` during render would differ between server and client. CSS media variants apply from the first paint. The commit-time `window.matchMedia(...)` stays as it is.
  - **Not ported** (R28 doesn't ask for them): the reference's next-card `translateY` and its `td-next-in` fade.
  - **Fit check (R24, 320 × 568, no insets):** 568 − 48 − 48 = 472px available. Counter 18 + 20 + deck 340.8 (60vh) + 20 + buttons 68 = 466.8px. That leaves about 5px of slack, so add no wrapper, gap or padding around the swipe view.

### Fields, tiles, LinkBox, Google button (T04)
- **`TextField` textarea:** `min-h-26 w-full resize-y rounded-md border-[1.5px] border-line-strong bg-surface-raised p-4 text-body text-ink placeholder:text-ink-muted transition-colors duration-(--dur-instant) ease-out focus:border-ink disabled:opacity-60`
- **`TextInput` and `PasswordInput`:** `min-h-12 w-full rounded-pill border-[1.5px] border-line-strong bg-surface-raised px-5 py-3 text-body text-ink placeholder:text-ink-muted transition-colors duration-(--dur-instant) ease-out focus:border-ink disabled:opacity-60`
- **`PickTile`:**
  - `base = "relative flex min-h-24 w-full flex-col items-start justify-between gap-3 rounded-md border-2 p-4 text-left text-ink transition-transform duration-(--dur-press) ease-spring active:scale-96 disabled:scale-100 disabled:opacity-60 motion-reduce:scale-100"`
  - `on = "border-ink bg-surface-raised"`, `off = "border-transparent bg-surface-sunken"`
  - The emoji stays `text-3xl`. The ✓ badge is unchanged (`bg-ink text-surface`).
- **LinkBox well** (`share-controls.tsx` `data-testid="share-link"`, and `nudge-button.tsx` `data-testid="nudge-link"`): `min-h-12 w-full select-all break-all rounded-md bg-surface-sunken p-4 text-body-sm text-ink`. "Copied!" is an instant text swap. Nothing animates, and `dur-instant` is only the upper bound (R34).
- **`GoogleButton`:** `flex min-h-(--size-button) w-full items-center justify-center gap-[10px] rounded-pill border border-google-stroke bg-google-fill px-3 text-button text-google-text transition-transform duration-(--dur-press) ease-spring active:scale-96 motion-reduce:scale-100`. The `<img>` and form are unchanged.

### Bottom nav (T06)
- `<nav aria-label={label} className="sticky bottom-0 z-10 w-full px-3 pb-[calc(--spacing(3)+env(safe-area-inset-bottom,0px))]">`
- The capsule, a `<div>`: `mx-auto max-w-(--size-column) rounded-pill bg-glass p-2 shadow-(--shadow-float) backdrop-blur-glass backdrop-saturate-160 reduce-transparency:bg-surface-raised reduce-transparency:backdrop-filter-none`. It holds `<ul className="grid grid-cols-4">`.
- Tab link: `` `group flex min-h-[54px] min-w-12 flex-col items-center justify-center gap-1 rounded-md text-center no-underline [-webkit-tap-highlight-color:transparent] ${item.current ? "text-ink" : "text-ink-muted hover:text-ink"}` ``
- Icon pill: `` `flex h-8 w-14 items-center justify-center rounded-pill transition-transform duration-(--dur-press) ease-spring group-active:scale-94 motion-reduce:group-active:scale-100 ${item.current ? "bg-surface-sunken" : ""}` ``
- Label: `text-caption wrap-break-word hyphens-auto`, with no scale.
- The icons, `Link`, `prefetch={false}`, `aria-current`, the sticky comment and the props are unchanged.

### Pop-up (T08)
- Dialog class: `m-auto w-[calc(100%-3rem)] max-w-(--size-column) rounded-card bg-surface-raised p-6 text-center text-ink shadow-(--shadow-card) backdrop:bg-surface motion-safe:transition-[opacity,scale] motion-safe:duration-(--dur-instant) motion-safe:ease-out motion-safe:starting:scale-95 motion-safe:starting:opacity-0`, with no `ring-*` (A14, A16, D8).
- Close is instant: there are no exit styles, so it's ≤ 200ms.
- Header: `<ScreenHeader mark="still" title={HEADING} size="hero" level={2} />`. The art tile keeps `size-24 rounded-tile text-6xl` with `categoryArt`.

### Area dropdown (T10)
`absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-md border-[1.5px] border-line-strong bg-surface-raised` (D11: no shadow, no glass). The options, the logo foot and `border-t-2 border-line` are unchanged.

### Setup selects (T10)
`when-step.tsx` `selectClass = "min-h-12 w-full rounded-pill border-[1.5px] border-line-strong bg-surface-raised px-5 py-3 text-body text-ink transition-colors duration-(--dur-instant) ease-out focus:border-ink"`.

## UI: thumb-first per screen (R23, A2)
Rule: a screen's trailing buttons go in one `ScreenActions`, in today's order, and content above stays where it is. Anything with a `flex-col` root that contains a `ScreenActions` gets `flex-1` on that root, so `mt-auto` has room to work.

| Screen (file) | Into `ScreenActions`, in order | Root needs `flex-1` |
|---|---|---|
| Landing, dead ends (`SetupLauncher`) | `{before}`, the launcher Button, `{after}` | none (fragments in `SCREEN_BODY`) |
| Results, match (`results.tsx`) | `before={matchActions}`, with `const matchActions = (<><SaveButton code={code} />{nudge && <NudgeButton …/>}</>)` defined in the branch; then "Start a new one" | none |
| Results, no match | `before={noMatchActions}` (same shape, its own const), then "Swipe again" | none |
| Join | the `<form>` holding Join | none |
| Share | `<ShareControls …/>` and `<SaveButton code={code} />` | share root div |
| Picks (`picks-form.tsx`) | Continue `PrimaryButton`, then the error `<p role="alert">` | `picks.tsx` root div and the `<form>` |
| Waiting, 3 variants | `ShareControls` or `NudgeButton` (`{!…}` conditions kept), then `<SaveButton code={code} />`. `<RefreshPoller />` stays after the group | each root div |
| Waiting for the pool, 3 variants | same as Waiting | each root div |
| Moved | the "Start a plan" `PrimaryLink` | none |
| Swipe, waiting for picks, finish-swiping | none (R42; no buttons; the inline retry stays) | none |
| Setup `ChoiceScreen` | new prop `actions?: ReactNode` (Who: "That's us"; When: "Lock it in"), then Back | `ChoiceScreen` root |
| Setup Where (`create-form.tsx`) | Start, Back | the `<form>` |
| Signed out | `<GoogleButton/>`, "or", `<PasswordForm/>`, the forgot line, `<BackToStart />` | none |
| Signed in (`account-actions.tsx`) | new prop `lead?: ReactNode` (signed-in passes the My interests `PrimaryLink`), Sign out form, all-devices form, Delete, `<BackToStart />`. The sign-out alert stays above | non-confirming root div |
| Delete confirmation (`account-actions.tsx`) | the Delete `<form>`, "Keep my account" | confirming root div |
| Deleted | Back to start | root div |
| Unreachable, unavailable, the three load-failed views | the trailing `PrimaryLink` and back `Link` run | none |
| Back links (`back-link.tsx`, and "Back to your account" in the interests and profiles views and load-failed views) | n/a: class becomes `inline-flex min-h-12 items-center justify-center text-body-sm text-ink-muted underline underline-offset-4` (R18) | none |
| My interests (`interests-form.tsx`) | Save, the status `<p>`, the error `<p>` | the `<form>` |
| My Plans | empty state: "Start a plan". Row buttons stay in rows, stacked (`flex flex-col gap-3`, replacing `flex flex-wrap justify-center gap-2`); entries are `rounded-card bg-surface-raised p-6` | none |
| Friends & groups (`profiles-list.tsx`) | "Plan for friends" moves after the sections and notices: `{showPlanButton(profiles) && (<ScreenActions>…</ScreenActions>)}`. Rows `ul` gap becomes `gap-3`. Edit and Delete stay text buttons (D10, unchanged). Inline editors and confirmations stay in place | none |
| Friends planner, select step | Next, Cancel | root div |

Landing (T07): the hero is wrapped as `<div className="w-full tall:pt-4"><ScreenHeader size="hero" mark="landing" … /></div>`, which gives 48 + 16 = `space-16` above it at ≥ 800px tall (A3). Results with a match: `<ScreenHeader mark="match" title={…unchanged…} />`. No match: 🤏, unchanged. Results rows (`ActivityRow`, `PlaceRow`) go from `items-center` to `items-start` (snapshot `td-row`). Nothing else in rows changes. The "Your plan" swap tile button (`swappable-plan.tsx`) gains `min-h-12` so it's a 48px tap target (R18); nothing else in that file changes.

## Privacy enforcement
1. **No personal data:** nothing new is collected, stored or sent. Scans and AT11 keep `src/lib`, actions, routes and `session-view.ts` untouched.
2. **No individual swipes:** rows get no per-row animation, stagger or marker. The reveal is on the header only (`ScreenHeader mark="match"`), and `results-header.test.ts` asserts no `animate-` on rows. Stamps and next-card growth follow only the caller's own `dx`.
3. **Results after everyone finishes:** views and `resolveView` are untouched. The pop-up wiring (`handleSwipe`, `match-queue`) is untouched.
4. **Links and group size:** untouched.
5. **Retention:** nothing stored.
6. **Server-only data access:** the font is self-hosted by `next/font`. The scan bans `fonts.googleapis.com` and `fonts.gstatic.com`, and AT10's build check proves it. No Google content goes under glass: glass exists only in two files (AT5), and the area dropdown is solid (AT26).
7. **Analytics:** untouched.

Google's rules: the files in `public/google*` and `google-maps-attribution.test.ts` stay unchanged. The only edit to `google-maps-attribution.tsx` adds `CardLogoPull` (the same −10px pull, moved).

## Deliberate test amendments (and why)
- `design-tokens.test.ts`, `design-system-scan.test.ts`, `swipe-deck-constants.test.ts`, `shell-scan.test.ts`, `shell-pages.test.ts`, `landing-shell.test.ts` and `match-popup-copy.test.ts` change, as the spec's *Tests that must change* lists.
- **One extra amendment in `landing-shell.test.ts`** (owner decision 1, 2026-12-04; made in T03, the task that puts `SetupLauncher`'s button in `ScreenActions`). The regex `/<\/Button>\s*\{after\}\s*<\/>/` on `setup-flow.tsx` becomes `/<\/Button>\s*\{after\}\s*<\/ScreenActions>/`, with the same intent: the My Plans link sits right below Start. Thumb-first needs Start and the link inside one bottom group. The owner approved this amendment.
- **Unchanged and must stay green:**
  - `account-copy.test.ts` (danger button `border-2`; `My interests` `PrimaryLink` string in `signed-in.tsx`; `{children}` once and before the sign-out alert; "Keep my account" after a closed `</form>`);
  - `google-maps-attribution.test.ts`, `place-card-privacy.test.ts`, `area-combobox.test.ts`, `setup-summary.test.ts`;
  - `save-copy.test.ts` (`<SaveButton code={code} />` counts 1, 3, 3, 2);
  - `plan-copy.test.ts`, `plan-swap-ui.test.ts`, `profiles-plan.test.ts`, `plans-copy.test.ts`;
  - every copy and privacy test.

## Ops & config
None. No dependency, env var, job, service, quota or dashboard step. Deploy is merge only. Run AT14 once against production after merge.

## Decisions & risks
- **P1: `globals.css` is edited only in T01.** That includes the art and mark recipes as `@utility` blocks with token-only `color-mix()` (A6, AT4), so later tasks can't conflict there and the scan rule is literal.
- **P2: Easings live in `@theme static` (with `--ease-*: initial`), not plain `:root`.** That makes Tailwind's `ease-out` and `ease-in-out` resolve to Tide's curves (R8) and adds `ease-spring`. The brand book's "outside `@theme`" note is about dark overrides, and easings have none. Durations, sizes and shadows stay in `:root`.
- **P3: `--default-transition-*` point at `dur-instant` and `ease-out`.** A bare `transition-*` without a duration class can then never fall back to Tailwind's 150ms curve.
- **P4: No render-time reduced-motion read in the deck.** CSS `motion-safe:` and `motion-reduce:` variants carry it, and `--grow` is the only new inline value. That avoids a hydration mismatch and keeps the commit-time `matchMedia` unchanged.
- **P5: `ScreenActions` plus one `SCREEN_MAIN` literal** implement thumb-first on every screen (A2). The per-screen table above leaves the implementer no layout choices.
- **P6: `CardLogoPull` moves the logo's pull into the exempt Google file** (R6, AT4) without touching the logo markup.
- **P7: Each AT26 part is tested with the task that owns it.** There's no "all tests" task. Only AT4 and AT5 (whole-tree scans) land in T13, because they can pass only after every file is ported.
- **P8: AT10 and AT11 are command checks, not Vitest.** CI runs `npm test` before `build`, and AT11 forbids editing `package.json`, `scripts/` and `.github/`. The commands are in T13 and T14's *Done when* and in the PR's manual list (owner decision 3).
- **R-a: Arbitrary values** (`scale-[calc(0.95+0.05*var(--grow))]`, `pt-[calc(--spacing(12)+env(…))]`, `min-h-(--size-button)`, `backdrop-saturate-160`) depend on Tailwind 4.3.3 behaviour. Each owning task greps the built CSS to confirm the rule compiled, with a stated fallback.
- **R-b: Variant order.** Pseudo-class variants come in registration order (`active` before `disabled`), then media variants (`motion-*`, custom variants). T02 confirms in built CSS that `disabled:scale-100` comes after `active:scale-96`.
- **R-c: R11 exceptions (owner decision 2).** Every button keeps today's role (R25, R50). M1's "at most one cobalt button" check lists the two exceptions.
- **R-d: 14 tasks**, above the usual 12. Splitting the feature was rejected by D6 (one PR). Several tasks touch 6 to 10 files, each with a one-line or wrapper-only change.

## Acceptance test mapping
| AT | Task | Test type | Test location / manual steps |
|----|------|-----------|------------------------------|
| AT1 | T01 | unit (source) | `src/app/design-tokens.test.ts` "AT1: colour and shadow parity" (count 36), "AT1: no stale colour or shadow tokens", plus the four existing fixture cases |
| AT2 | T01 | unit (source) | `design-tokens.test.ts` "AT2: type styles", "AT2: radii", "AT2: spacing steps", "AT2: sizes, blur, durations and easings", "AT2: hero clamp" |
| AT3 | T01 | unit (source) | `design-tokens.test.ts` "AT3: font stack", "AT3: layout loads variable Figtree", "AT3: no Bricolage in src" |
| AT4 | T01 (colour-mix), T13 (rest) | source scan | `src/app/design-system-scan.test.ts` (see T13) |
| AT5 | T13 | source scan | `design-system-scan.test.ts` "AT5: brand roles" block |
| AT6 | T05 | source | `src/app/s/[code]/views/swipe-deck-constants.test.ts` (rewritten) |
| AT7 | T07, T08 | source | `landing-shell.test.ts` (mark pin); `src/app/s/[code]/views/results-header.test.ts`; `match-popup-copy.test.ts` (amended) |
| AT8 | T03, T06 | source | `shell-pages.test.ts`, `landing-shell.test.ts` (column pins); `shell-scan.test.ts` (glass capsule) |
| AT9 | T04 | source | existing `google-maps-attribution.test.ts` and `account-copy.test.ts` byte checks; new `src/app/account/views/google-button.test.ts` |
| AT10 | T01, T13 | command (manual in PR) | M-BUILD below |
| AT11 | T14 | command (manual in PR) | M-DIFF below |
| AT12 | every task, T14 | command | `npm run check && npm test && npm run build` |
| AT13 | T02–T12 | manual | M1 |
| AT14 | after merge | manual | M2 |
| AT15 | T05 | manual | M3 |
| AT16 | T05, T07, T08 | manual | M4 |
| AT17 | T05, T06 | manual | M5 |
| AT18 | all UI tasks | manual | M6 |
| AT19 | T02, T04, T06 | manual | M7 |
| AT20 | T07 | manual (+ source in `results-header.test.ts`) | M8 |
| AT21 | T08 | manual (+ source in `match-popup-copy.test.ts`) | M9 |
| AT22 | T04, T05 | manual | M10 |
| AT23 | T03, T05, T07 | manual | M11 |
| AT24 | after T13 | manual (device) | M12 |
| AT25 | T14 | source review | CLAUDE.md diff (T14 done-when greps) |
| AT26 | T02 (no underline in Buttons), T07 (page and results), T08 (pop-up), T09 (session views), T10 (dropdown), T11 (Friends buttons) | source | `ui-tide.test.ts`, `results-header.test.ts`, `match-popup-copy.test.ts`, `screens-tide.test.ts`, `src/app/setup/setup-tide.test.ts`, `src/app/account/account-lists-tide.test.ts` |

### Command checks (run on the finished branch; record the output in the PR)
- **M-BUILD (AT10)**, after `npm run build`:
  1. `grep -rlE "fonts\.(googleapis|gstatic)\.com" .next/static .next/server/app`. Expected: no output.
  2. `grep -ohE "@font-face\{[^}]*\}" .next/static/chunks/*.css | grep -oE "url\([^)]*\)" | grep -vE "\((\.\./media/|/_next/static/media/)"`. Expected: no output (Turbopack writes CSS to `.next/static/chunks/` and self-hosted font urls are relative `../media/…`). Fallback faces use `local()` and are allowed.
  3. `grep -ohE "font-family:[^;}]*" .next/static/chunks/*.css | sort -u`. Expected: Figtree faces (and Figtree's fallback), and no `Bricolage`.
- **M-DIFF (AT11):**
  1. `git diff --name-only main...HEAD | grep -E '^(src/lib/|supabase/|scripts/|\.github/)|(^|/)actions\.ts$|/route\.ts$|session-view\.ts$|^next\.config\.ts$|^package(-lock)?\.json$|^\.env\.example$'`. Expected: no output.
  2. `git diff --name-only --diff-filter=M main...HEAD -- '*.test.ts'`. Expected: exactly `src/app/design-tokens.test.ts`, `src/app/design-system-scan.test.ts`, `src/app/s/[code]/views/swipe-deck-constants.test.ts`, `src/app/s/[code]/views/match-popup-copy.test.ts`, `src/app/shell/landing-shell.test.ts`, `src/app/shell/shell-pages.test.ts` and `src/app/shell/shell-scan.test.ts`.

### Manual checks (for the PR; local `npm run build && npm start`, both themes, at 320 × 568 and 390 × 844, plus 375 × 667 where stated. Chromium DevTools ▸ Rendering emulates reduced motion and reduced transparency. Stop local Supabase to trigger server errors)
- **M1 (AT13), every screen.** For each state in spec AT13 states 1 to 13:
  - the page is `surface`, cards are `surface-raised`, and rows and wells are `surface-sunken`;
  - text is only ink or ink-muted (plus danger for errors and attribution for "Google Maps");
  - at most one cobalt button shows. Exceptions (R11, owner decision 2): the Friends & groups editor's "Save" while "Plan for friends" shows; more than one "Open here" on My Plans;
  - the gradient shows only on the mark, and glass only on the nav and the Pass and Like buttons;
  - buttons sit at the bottom of the column, full width and stacked (Who's − and + and Friends' Edit and Delete are the two side-by-side exceptions);
  - nothing clips or scrolls sideways;
  - the copy matches `main`.
- **M2 (AT14), production after merge.** With the cache disabled, load `/`, a full places session and every account screen. Expected: requests go only to the app origin (plus Google's consent page during Google sign-in), fonts come from `/_next/static/media/`, and Rendered Fonts shows Figtree for headings, body, buttons and fields.
- **M3 (AT15), deck feel, motion on.**
  1. Drag 90px and release. Expected: it springs back with a small overshoot.
  2. While holding, check the card. Expected: it's slightly larger, and the next card grows from 95% and 80% to full size at 100px.
  3. Drag 110px. Expected: the YES or NOPE pill is fully opaque and readable on every category art and on a photo, in both themes, and the card flies off in about 260ms (Animations panel).
  4. Flick 40px fast. Expected: it commits.
  5. Check the Pass and Like buttons. Expected: they're glass, the ✕ is grey and the ♥ green, and both bounce on press.
  6. Press the arrow keys. Expected: each commits with no stamp.
  7. Double-tap Like. Expected: the counter moves by exactly one.
- **M4 (AT16), reduced motion on.**
  - Cards advance instantly, with no lift or fly-away, and the next card is already at full size.
  - A short drag eases back in about 200ms.
  - The landing mark is still, and results show the mark and title with no reveal.
  - No press scale on buttons, tiles, action buttons, the Google button or nav tabs.
  - The pop-up appears with no animation.
- **M5 (AT17), reduced transparency on (Chromium emulation).** Expected: the nav capsule and the Pass and Like buttons are solid `surface-raised` with no blur. Record whether iOS Safari ("Reduce Transparency") and Firefox honour it. Where they don't, check that the M6 contrast still holds.
- **M6 (AT18), contrast.** Measure with the DevTools picker, on the actual composite, in both themes. Expected 4.5:1 or better for:
  - nav labels (current and not) over a scrolled photo row or card;
  - `on-brand` on the primary button;
  - `ink-muted` and `danger` on each surface;
  - subtitles, help and status lines;
  - "Google Maps" on rows.

  The ♥ and YES need 3:1 or better (C2).
- **M7 (AT19), focus and taps.** Tab through M1's screens. Inline Google text links ("Open in Google Maps", "Photo: <name>", "View photo") are exempt from the 48 × 48 check (R18 exception, owner decision 4).
  - Expected: the 3px ring with a 2px offset shows on every focusable element, visible around cobalt, on glass and on the Google button.
  - A focused tile and a selected tile differ.
  - Every control is at least 48 × 48. Buttons and the Google button are 58px tall, and the action buttons 68px.
- **M8 (AT20), reveal and privacy.**
  1. In a pair where A liked {1, 2} and B {2, 3}, open results. Expected: the mark grows and the title rises once, and no row animates.
  2. Reload. Expected: it plays once more.
  3. Open a "Your plan" swap and wait through polling re-renders. Expected: no replay.
  4. Open a no-match result. Expected: 🤏, no mark and no reveal.
  5. In a 5-person group with one unanimous match and one 4-of-5 match, compare the rows. Expected: they look identical apart from content.
  6. Check the near misses. Expected: identical row by row, in today's order.
- **M9 (AT21), live-match pop-up (pair; like a card the other already liked).**
  - The sheet is solid on an opaque backdrop.
  - The 88px mark sits still above "It's a match!", with no morph, grow or rise, and no 🎉.
  - "Keep swiping" is the only cobalt.
  - It enters in about 120ms and closes within 200ms (Animations panel). With reduced motion it's instant.
  - Several matches in a row each enter the same way.
  - Escape and the button close it, and focus returns to Like.
- **M10 (AT22), Google.**
  - Ok place card: the plain logo, 18px tall, with clear space, at the bottom, left-aligned with the text.
  - Photo card: author avatar, "Photo: …" and "View photo".
  - Rows: "Google Maps" in attribution, on its own line.
  - "Continue with Google": Google's colours in both themes, and as tall as "Sign in".
  - My Plans, scrolled to the end at rest: the capsule covers no part of a place row.
- **M11 (AT23), layout.**
  1. At 375 × 667, 390 × 844 and 320 × 568, open a pair's round-1 swipe screen. Expected: the counter, the whole card and both action buttons are visible without scrolling.
  2. On landing, join, dead ends and each setup step, check the layout. Expected: content starts at the top, and buttons sit at the bottom of the column.
  3. At 390 × 844, check the landing hero. Expected: 64px above it.
  4. At 320px wide, check every screen. Expected: no sideways scroll.
- **M12 (AT24), performance.** On a low-end Android phone (4 GB RAM or less, current Chrome), use remote-debugging Performance and record 10s each of:
  - five swipes on a places deck;
  - scrolling My Plans with matches under the capsule;
  - idling on the landing page.

  Expected: a median of 50 fps or better, and no frame over 100ms. If any run fails, stop and report to the owner (A12).

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 | Tide tokens, Figtree and parity tests | sonnet | none | A | todo |
| T02 | Buttons, ScreenHeader and ScreenActions | sonnet | T01 | B | todo |
| T03 | Screen column and thumb-first frame | sonnet | T02 | C | todo |
| T04 | Fields, pick tiles, LinkBox and the Google button | sonnet | T02 | C | todo |
| T05 | The deck: cards, art, stamps, action buttons and motion | opus | T01 | B | todo |
| T06 | Glass bottom nav capsule | sonnet | T01 | B | todo |
| T07 | Tide mark, landing hero and the results reveal | sonnet | T03 | D | todo |
| T08 | Live-match pop-up | sonnet | T05, T07 | E | todo |
| T09 | Session views: thumb-first actions | sonnet | T03 | D | todo |
| T10 | Setup flow and area dropdown | sonnet | T03 | D | todo |
| T11 | My Plans, Friends & groups and My interests screens | sonnet | T03 | D | todo |
| T12 | My account screens | sonnet | T03 | D | todo |
| T13 | Tightened design scan and brand-role scan | sonnet | T01–T12 | F | todo |
| T14 | CLAUDE.md for Tide | sonnet | T13 | G | todo |

How the tasks run:
- They are ordered for one checkout and run serially in ID order.
- Tasks in the same group touch disjoint files and may run in parallel, but only in separate worktrees or cloud sessions:
  - group B: T02, T05 and T06;
  - group C: T03 and T04;
  - group D: T07, T09, T10, T11 and T12.
- T07 owns `ui.tsx`, `page.tsx` and `results.tsx` in group D. No other group-D task touches them.
- No task leaves a test red. T13 is the first point where AT4 and AT5 exist, and it fixes any leftover finding.

## Owner decisions (2026-12-04, each the recommended option; the spec records them as D12–D15)
1. **`landing-shell.test.ts`:** the one regex line is amended to end in `</ScreenActions>`, in T03 (the task that introduces `ScreenActions` on the landing page, dead ends and results).
2. **R11:** every button keeps today's role. Two exceptions are listed in M1: the Friends & groups editor's "Save" while "Plan for friends" shows, and more than one "Open here" on My Plans.
3. **AT10 and AT11:** checked by exact commands in T13 and T14 and in the PR checklist (M-BUILD, M-DIFF), not by Vitest tests.
4. **R18:** inline Google text links ("Open in Google Maps", "Photo: <name>", "View photo") are exempt from the 48 × 48 rule. M7 excludes them.

AT4's spacing exemption naming only the two Google files is resolved in the plan by `CardLogoPull` (P6), with no spec change.

## Questions for the user
None open.
