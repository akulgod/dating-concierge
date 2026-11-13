# Design system ("Swipe it out"): implementation plan

Spec: ./spec.md (`Status: approved`, 2026-11-12)
Status: building <!-- draft → approved (user only) → building → done -->

## Design summary
This is a restyle only. Every colour, shadow, radius and type style from `reference/tokens.json` becomes a CSS custom property in `src/app/globals.css`:
- **Where the values live.** Colours, radii, type styles and the font stack go in one Tailwind v4 `@theme static` block, which gives utilities such as `bg-surface`, `text-ink-muted`, `from-brand`, `rounded-card` and `text-title`. The two shadows go in a plain top-level `:root` block and are used as `shadow-(--shadow-card)`.
- **Dark theme.** One `@media (prefers-color-scheme: dark) { :root { … } }` block overrides the values that differ. Because every utility reads a variable, the whole app switches theme with no `dark:` variants.
- **`html` base.** `html` gets `color-scheme: light dark` and a `surface` background, so the first paint, the overscroll area and native controls follow the theme.
- **Focus ring.** One global `:focus-visible` rule draws the 3px `focus` ring on every focusable element.
- **Font.** Bricolage Grotesque (with the `opsz` axis) is self-hosted through `next/font/google` and replaces Geist.
- **Components.** The ten reference components are ported to TSX + Tailwind under `src/app/` and never loaded from `reference/`:
  - `ui.tsx`: Button (`PrimaryButton`, `PrimaryLink`, `SecondaryButton`) and `ScreenHeader`;
  - `activity-card.tsx`: `ActivityCard`, `Chip` and `categoryArt`;
  - `action-button.tsx`, `pick-tile.tsx` and `text-field.tsx`;
  - `ResultRow` inside `results.tsx`;
  - `share-controls.tsx`, which is the `LinkBox`.
- **Unchanged.** Copy, aria attributes, `data-*` attributes, logic, routes, actions and data stay as they are. `swipe-deck.tsx` changes only in its JSX.
- **Old exports during the build.** Old exports (`Emoji`, `secondaryButton`, `GRADIENTS`) and two legacy colour aliases stay available while screens are ported, so the view tasks can run in parallel.
- **Final task.** It resets Tailwind's default colour, radius and shadow scales, deletes the dead exports and adds a source-scan test (AT2). It also runs the build-output and git-diff checks (AT3, AT5–AT7).
- **Tests.** Vitest covers token parity (AT1), swipe constants (AT4) and the source scan (AT2). Everything visual is a manual check for the PR.

## Step 0 (main session, before T01)
The spec, `reference/`, this plan and `tasks/` are untracked, and the implementer refuses to start on a dirty tree. Once the user approves the plan, the main session sets spec and plan to `building` and commits these files on `feat/design-system` as one commit: `chore: design-system spec, reference snapshot and plan`. Only then does T01 start.

## Data model
None. No migration, no schema or type change (R15, AT6).

## Access control
Unchanged. No new route, action or data access. RLS, `resolveView` and `loadSessionView` are untouched (AT6).

## Server logic
None. No Server Action, route handler or job changes. `src/app/actions.ts` and `src/app/s/[code]/actions.ts` are untouched (AT6).

## Integrations
None at runtime.
- **Font.** `next/font/google` downloads Bricolage Grotesque **at build time** (on Vercel and in CI), exactly as it downloads Geist today, and serves the files from `/_next/static/media/`. The visitor's browser makes no third-party request (R5).
- **Reference bundle.** `bundle.css` / `bundle.js` are never imported, copied or loaded (AT3 source check).

## Tokens: `src/app/globals.css` (T01, finished in T09)
The CSS file has this exact shape, so the AT1 parser can rely on it:

```css
@import "tailwindcss";

/* Design tokens from .claude/features/design-system/reference/tokens.json.
   design-tokens.test.ts (AT1) checks every value. Change a token there first. */
@theme static {
  /* T09 adds here: --color-*: initial; --radius-*: initial; --shadow-*: initial; */
  --font-sans: var(--font-bricolage), ui-rounded, system-ui, sans-serif;
  --color-<token>: <light value>;      /* every colour token, see list */
  --color-background: var(--color-surface);   /* TEMPORARY, removed in T09 */
  --color-foreground: var(--color-ink);       /* TEMPORARY, removed in T09 */
  --radius-<name>: <value>;            /* sm, tile, md, card, pill */
  --text-<style>: <size>; --text-<style>--line-height: …; --text-<style>--font-weight: …; [--text-<style>--letter-spacing: …;]
}

/* Shadows live outside @theme: Tailwind bakes @theme shadow values into the
   utility, so a dark override would not apply. Use shadow-(--shadow-card). */
:root {
  --shadow-card: <light>;
  --shadow-button: <light>;
}

@media (prefers-color-scheme: dark) {
  :root {
    --color-<token>: <dark value>;     /* only tokens whose dark value differs */
    --shadow-card: <dark>;
    --shadow-button: <dark>;
  }
}

@layer base {
  html {
    color-scheme: light dark;
    background-color: var(--color-surface);
    color: var(--color-ink);
  }
  :focus-visible {
    outline: 3px solid var(--color-focus);
    outline-offset: 2px;
  }
}
```

**Colour tokens** (CSS name `--color-<token name>`). The values are copied verbatim from `tokens.json`. "Same" means the variable isn't overridden in dark mode.

| Token | Light (`@theme static`) | Dark (`@media … :root`) |
|---|---|---|
| surface | `#fffaf7` | `#14100e` |
| surface-raised | `#ffffff` | `#211b18` |
| surface-sunken | `#f5ede8` | `#2a231f` |
| ink | `#1c1512` | `#f8f1ec` |
| ink-muted | `#6e6059` | `#b9aba3` |
| line | `#e8ddd6` | `#3a302b` |
| line-strong | `#9c8d85` | `#7d6f68` |
| brand | `oklch(58% 0.24 4)` | same |
| brand-end | `oklch(59% 0.2 36)` | same |
| on-brand | `#ffffff` | same |
| focus | `var(--color-brand)` | `oklch(72% 0.2 4)` |
| like | `oklch(55% 0.14 162)` | `oklch(72% 0.15 162)` |
| pass | `var(--color-ink-muted)` | same (resolves to the dark ink-muted) |
| danger | `oklch(57.7% 0.245 27.325)` | `oklch(72% 0.17 25)` |
| cat-food-from / -to | `oklch(75% 0.183 55.934)` / `oklch(65.6% 0.241 354.308)` | same |
| cat-entertainment-from / -to | `oklch(60.6% 0.25 292.717)` / `oklch(66.7% 0.295 322.15)` | same |
| cat-active-from / -to | `oklch(84.1% 0.238 128.85)` / `oklch(69.6% 0.17 162.48)` | same |
| cat-outdoors-from / -to | `oklch(74.6% 0.16 232.661)` / `oklch(70.4% 0.14 182.503)` | same |
| cat-culture-from / -to | `oklch(58.5% 0.233 277.117)` / `oklch(74.6% 0.16 232.661)` | same |
| cat-chill-from / -to | `oklch(87.9% 0.169 91.605)` / `oklch(71.2% 0.194 13.428)` | same |

**Shadows** (CSS name `--<token name>`):
- `--shadow-card`: light `0 20px 25px -5px rgba(28, 21, 18, 0.12), 0 8px 10px -6px rgba(28, 21, 18, 0.10)`, dark `0 20px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.4)`.
- `--shadow-button`: light `0 10px 15px -3px rgba(28, 21, 18, 0.12), 0 4px 6px -4px rgba(28, 21, 18, 0.10)`, dark `0 10px 15px -3px rgba(0, 0, 0, 0.5), 0 4px 6px -4px rgba(0, 0, 0, 0.4)`.

**Radii:** `--radius-sm: 8px`, `--radius-tile: 12px`, `--radius-md: 16px`, `--radius-card: 24px` and `--radius-pill: 9999px`. These give the utilities `rounded-sm`, `rounded-tile`, `rounded-md`, `rounded-card` and `rounded-pill`.

**Type styles** (`--text-<name>`, with `--line-height` and `--font-weight`, plus `--letter-spacing` where given). These give the utilities `text-display`, `text-title` and so on.

| Style | Size | Line height | Weight | Letter spacing |
|---|---|---|---|---|
| display | 44px | 44px | 800 | -0.02em |
| title | 28px | 32px | 800 | -0.01em |
| card-title | 26px | 30px | 700 | n/a |
| stamp | 28px | 28px | 800 | 0.04em |
| body | 17px | 24px | 400 | n/a |
| body-sm | 14px | 20px | 400 | n/a |
| row-title | 17px | 22px | 700 | n/a |
| button | 19px | 24px | 700 | n/a |
| caption | 13px | 18px | 600 | n/a |

**Spacing and sizes** map to Tailwind's default 4px scale. No new tokens are added for them.

| Snapshot | Utility |
|---|---|
| space-1, 2, 3, 4, 5, 6, 10, 12 | `*-1`, `*-2`, `*-3`, `*-4`, `*-5`, `*-6`, `*-10`, `*-12` |
| size-tap (48px) | `min-h-12` (and `min-w-12` where the width isn't already larger) |
| size-action (64px) | `size-16` |
| size-column (384px) | `max-w-sm` |
| size-deck (480px, at most 58vh) | `h-[min(58vh,480px)]`, which is the existing value |

Emoji glyph sizes aren't type styles. Use `text-7xl leading-none` (72px header emoji), `text-8xl leading-none` (96px card art) and `text-3xl leading-none` (30px tile, row and action glyphs).

**Why these choices:**
- **`static`.** Variables used only from CSS (`--color-focus` in `:focus-visible`, `--color-surface` on `html`) or only through `var()` chains (`--color-pass`) must always be emitted. Without `static`, Tailwind prunes unused theme variables.
- **No `inline`.** Utilities must reference `var(--color-…)` so that the dark override applies.
- **Shadows outside `@theme`.** Tailwind's shadow utility reads the theme value raw and rewrites its colours, so a `@theme` shadow would be baked in light. The documented custom-property form `shadow-(--shadow-card)` emits `--tw-shadow: var(--shadow-card)`. It still composes with `ring-1 ring-line`.
- **Global focus ring.** R13 says "every focusable element", so one CSS rule is more reliable than a class on each component. Tailwind's preflight doesn't remove outlines, and this rule comes after it in `@layer base`.
- **Default scales reset only in T09.** Until then, screens not yet ported keep their old classes and stay readable. The two legacy aliases (`background` and `foreground` mapped to `surface` and `ink`) do the same for `bg-background` and `text-foreground/70`.
- **Theme-colour meta skipped.** `<meta name="theme-color">` would need colour literals in `layout.tsx` (AT2), and the spec doesn't ask for it.

## Font: `src/app/layout.tsx` (T01)
- Replace `Geist` and `Geist_Mono` with `Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], axes: ["opsz"] })`. No `weight`, because the variable font covers 200–800 and type styles use 400/600/700/800. No `fallback` option: the stack is in `--font-sans`. Keep the default `display: "swap"` and `adjustFontFallback`.
- `<html lang="en" className={`${bricolage.variable} h-full antialiased`}>`; `<body className="min-h-full flex flex-col">` is unchanged.
- Add `export const viewport: Viewport = { colorScheme: "light dark" };`. The type allows `'light dark'`, and it emits `<meta name="color-scheme" content="light dark">`, so the browser picks a dark canvas before CSS loads.
- `metadata` is unchanged.
- In `globals.css`, the old `:root`/`@theme inline`/dark `--background`/`--foreground` blocks and the `body { … font-family: Arial … }` rule are deleted. `html` now carries the background and text colour. Preflight already sets `html { font-family: var(--default-font-family) }` from `--font-sans`.

## UI: component ports
All files are under `src/app/`. **Nothing under `src/lib/` changes** (AT6): category labels and art classes live in `activity-card.tsx`, not in `src/lib/core/categories.ts`.

These rules apply to every task:
- **Copy is the app's, not the reference's.** Every string, entity (`&apos;` stays a straight apostrophe), emoji, `aria-*`, `role` and `data-*` attribute stays byte-identical to `main` (R15). In particular:
  - the literals `YES` / `NOPE`, not "Yes"/"Nope" with uppercase CSS;
  - `All done! 🎉`;
  - `Couldn&apos;t copy; select the link instead.` with `role="status"`;
  - `Couldn&apos;t finish up.`;
  - `data-testid="share-link"`, `data-testid="swipe-card"`, and every `data-view` on the same element as today.
- **Tokens only.** No palette colours, `white`/`black`, hex/rgb/oklch in components, `/NN` opacity on text, or `dark:` variants (R2; T09 enforces this).
- **Text classes.** Text uses only `text-ink` or `text-ink-muted`, plus `text-danger` for errors, `text-on-brand` on the gradient, and `text-like`/`text-pass` on the deck.
- **Gradients.** The brand gradient is `bg-linear-to-r from-brand to-brand-end`, only on `PrimaryButton`/`PrimaryLink`. Card art is `bg-linear-135 from-cat-…-from to-cat-…-to`. Tailwind's default `oklab` interpolation matches the reference, because the stops are oklch.
- **Press feedback.** It is `transition-transform duration-120 ease-out active:scale-95` (action buttons `active:scale-90`). `disabled:active:scale-100` stops a disabled button from shrinking.

### `views/ui.tsx` (T02)
- **`primaryButton` (private string):** `flex w-full min-h-12 items-center justify-center rounded-pill bg-linear-to-r from-brand to-brand-end px-8 py-4 text-center text-button text-on-brand shadow-(--shadow-button) transition-transform duration-120 ease-out active:scale-95 disabled:opacity-50 disabled:active:scale-100`.
- **`secondaryButton` (exported until T09):** `flex w-full min-h-12 items-center justify-center rounded-pill border-2 border-line-strong bg-transparent px-8 py-3 text-center text-button text-ink transition-transform duration-120 ease-out active:scale-95 disabled:opacity-50 disabled:active:scale-100`.
- **`PrimaryButton(props: Omit<ComponentProps<"button">, "className">)`, `PrimaryLink(props: Omit<ComponentProps<typeof Link>, "className">)`:** same signatures, restyled.
- **New: `SecondaryButton(props: Omit<ComponentProps<"button">, "className">)`.** It renders `<button type="button" {...props} className={secondaryButton} />`, so `type` defaults to `"button"` and callers may pass `type="submit"`.
- **New: `ScreenHeader({ title, emoji, subtitle, size = "screen", level = 1 }: { title: ReactNode; emoji?: string; subtitle?: ReactNode; size?: "screen" | "hero"; level?: 1 | 2 })`:**
  - wrapper `<div className="flex flex-col items-center gap-3 text-center text-ink">`;
  - the emoji, if given, in `<div aria-hidden className="text-7xl leading-none">`;
  - the title as `<h1>` (or `<h2>` when `level === 2`) with `text-display` if `size === "hero"`, else `text-title`;
  - the subtitle, if given, in `<p className="text-body text-ink-muted">`.
- **`Emoji`:** kept and restyled to `text-7xl leading-none` until T09 deletes it.

### `views/activity-card.tsx` (T03)
- **`ART` (private):** a `Record<string, string>` mapping `food-drink` → `from-cat-food-from to-cat-food-to`, and `entertainment`, `active`, `outdoors`, `culture`, `chill` → `from-cat-<c>-from to-cat-<c>-to`. Write each class as a full literal, because Tailwind scans source text.
- **`ART_FALLBACK`:** `from-surface-sunken to-line-strong`, the reference's neutral art.
- **`export function categoryArt(category: string): string`:** returns `` `bg-linear-135 ${ART[category] ?? ART_FALLBACK}` ``.
- **`export const GRADIENTS = ART`:** a temporary alias for `results.tsx` until T05. T09 deletes it.
- **`LABELS`:** unchanged.
- **`export function Chip({ category }: { category: string })`:** `<span className="w-fit rounded-pill bg-surface-sunken px-3 py-1 text-caption text-ink">{LABELS[category] ?? category}</span>`.
- **`ActivityCard`:**
  - outer `flex h-full w-full flex-col overflow-hidden rounded-card bg-surface-raised text-left text-ink shadow-(--shadow-card) ring-1 ring-line`;
  - art `flex min-h-30 flex-1 items-center justify-center ${categoryArt(category)}` with the emoji `text-8xl leading-none` in `aria-hidden`;
  - body `flex flex-col gap-2 p-5`, holding `<h2 className="text-card-title">`, `<Chip>` and `<p className="text-body text-ink-muted">`.

### `views/action-button.tsx` + `views/swipe-deck.tsx` + `views/finish-swiping.tsx` (T04)
- **`ActionButton({ kind, ...props }: { kind: "pass" | "like" } & Omit<ComponentProps<"button">, "className" | "children" | "type" | "aria-label">)`:**
  - renders `<button type="button" aria-label={kind === "like" ? "Like" : "Pass"} {...props} className=…>` with the glyph `♥` / `✕` as a direct child, as on `main`;
  - classes: `inline-flex size-16 items-center justify-center rounded-pill border-2 border-current bg-surface-raised text-3xl leading-none shadow-(--shadow-button) transition-transform duration-120 ease-out active:scale-90 disabled:opacity-40 disabled:active:scale-100`, plus `text-like` or `text-pass`.
- **`swipe-deck.tsx`:** JSX only. Every line above `if (done) {` stays byte-identical, except one added import line for `ActionButton` and one for `SecondaryButton`.
  - "All done! 🎉" `p`: `text-title text-ink` (role and text unchanged).
  - Counter: `text-caption text-ink-muted`.
  - Next-card wrapper and top-card wrapper: classes and styles unchanged. No `tabIndex`, so the top card can't take focus (D12).
  - YES: `absolute left-4 top-4 -rotate-12 rounded-sm border-4 border-like bg-surface-raised px-2 py-0.5 text-stamp text-like`.
  - NOPE: `absolute right-4 top-4 rotate-12 rounded-sm border-4 border-pass bg-surface-raised px-2 py-0.5 text-stamp text-pass`. The opacity styles are unchanged.
  - "Saving…": `flex h-full items-center justify-center text-body text-ink-muted`.
  - Actions row `flex items-center gap-10` (unchanged), with `<ActionButton kind="pass" onClick={() => commit(false)} disabled={!card} />` and `<ActionButton kind="like" onClick={() => commit(true)} disabled={!card} />`.
  - Save failure: `<div role="alert" className="flex w-full flex-col items-center gap-3">`, holding `<p className="text-body-sm text-danger">Couldn&apos;t save your last swipe</p>` and `<SecondaryButton onClick={retry}>Retry</SecondaryButton>`.
- **`finish-swiping.tsx`:** "Wrapping up…" `text-body text-ink-muted`. The failure block keeps its `div role="alert" className="flex w-full flex-col items-center gap-3"`, with `<p className="text-body-sm text-danger">Couldn&apos;t finish up.</p>` and `<SecondaryButton onClick={() => setAttempt((n) => n + 1)}>Try again</SecondaryButton>`.

### `views/results.tsx` (T05)
- **`ActivityRows`:** this is the `ResultRow` port. Matches and near-misses render through the same function, so the rows are identical (R9).
  - `ul` `flex w-full flex-col gap-3`;
  - `li` `flex items-center gap-4 rounded-md bg-surface-sunken p-3 text-left text-ink`;
  - art `span aria-hidden` `flex size-14 shrink-0 items-center justify-center rounded-tile text-3xl leading-none ${categoryArt(a.category)}`;
  - title `<p className="text-row-title">`, blurb `<p className="text-body-sm text-ink-muted">`.
- **Matches:** `<ScreenHeader emoji="🎉" title="You both said yes to:" />`, the rows, then `StartButton label="Start a new one" variant="secondary"`.
- **No match:** `<ScreenHeader emoji="🤏" title="No perfect match this time." subtitle={…} />`. The subtitle is "You were close on these:" when there are near-misses, else "You didn&apos;t overlap on anything this time. Fresh deck?".
  - With near-misses, the rows follow, then `<p className="text-body-sm text-ink-muted">One of you liked each of these.</p>`.
  - Then `StartButton label="Swipe again"`. The reading order is the same as on `main`.

### `views/share-controls.tsx` (LinkBox), `share.tsx`, `waiting.tsx`, `waiting-picks.tsx` (T06)
- **Link `p`:** `data-testid="share-link"`, `min-h-12 w-full select-all break-all rounded-md bg-surface-sunken px-4 py-3 text-body-sm text-ink`.
- **Buttons:** Copy and Share become `<SecondaryButton onClick=… disabled=…>`. Start stays `PrimaryLink`.
- **Copy failure:** `<p role="status" className="text-body-sm text-danger">`. R14 says this is `danger`; the reference's `sio-link-note` uses ink-muted, but the spec wins.
- **Headers:**
  - `share.tsx`: `<ScreenHeader emoji="💌" title="Send this to the person you&apos;re deciding with." />`. In a JS string, write the apostrophe as `'`.
  - `waiting.tsx`: `<ScreenHeader emoji="⏳" title="Nice. Waiting for the other person to finish…" subtitle={guestJoined ? undefined : "They haven't joined yet. Send them the link:"} />`, then `{!guestJoined && <ShareControls … />}` and `<RefreshPoller />`.
  - `waiting-picks.tsx`: `<ScreenHeader emoji="⏳" title={guestJoined ? "Nice. Waiting for the other person to pick…" : "Nice. Now send this to the person you're deciding with."} />`, then `{!guestJoined && <ShareControls code={code} showStart={false} />}` and `<RefreshPoller />`.
- Wrappers and `data-view` attributes are unchanged.

### `views/pick-tile.tsx`, `views/text-field.tsx`, `picks-form.tsx`, `picks.tsx` (T07)
- **`PickTile({ emoji, label, selected, onToggle, ...rest }: { emoji: string; label: string; selected: boolean; onToggle: () => void } & Omit<ComponentProps<"button">, "className" | "children" | "onClick" | "type" | "aria-pressed">)`:**
  - `<button type="button" {...rest} aria-pressed={selected} onClick={onToggle} className=…>`.
  - Base classes: `relative flex min-h-22 w-full flex-col items-start justify-between gap-2 rounded-md border-2 px-4 py-3 text-left text-ink transition-transform duration-120 ease-out active:scale-95 disabled:opacity-50 disabled:active:scale-100`.
  - Selected: `border-ink bg-surface-raised`. Unselected: `border-transparent bg-surface-sunken`.
  - Children:
    - `<span aria-hidden className="text-3xl leading-none">{emoji}</span>`;
    - `<span className="text-row-title hyphens-auto wrap-break-word">{label}</span>`. The hyphenation is there because "Entertainment" overflows a 320px-wide two-column tile otherwise;
    - when selected, `<span aria-hidden className="absolute right-3 top-3 flex size-6 items-center justify-center rounded-pill bg-ink text-sm leading-none font-extrabold text-surface">✓</span>`.
- **`TextField({ id, label, help, ...rest }: { id: string; label: ReactNode; help?: ReactNode } & Omit<ComponentProps<"textarea">, "className" | "id" | "aria-describedby">)`:**
  - wrapper `flex w-full flex-col gap-2 text-left text-ink`;
  - `<label htmlFor={id} className="text-row-title">`;
  - `<textarea id={id} aria-describedby={help ? `${id}-help` : undefined} {...rest} className="min-h-12 w-full resize-y rounded-md border-2 border-line-strong bg-surface-raised px-4 py-3 text-body text-ink placeholder:text-ink-muted focus:border-ink disabled:opacity-50" />`;
  - when `help` is given, `<p id={`${id}-help`} className="text-body-sm text-ink-muted">`.
  - Textarea only, with no `multiline` prop (YAGNI). The component holds no copy.
- **`picks-form.tsx`:**
  - `CHIPS` is unchanged (the `label: "…"` literals stay).
  - The tiles grid div is unchanged (`role="group" aria-label="Categories" className="grid grid-cols-2 gap-3 sm:grid-cols-3"`). Each tile is `<PickTile key={id} emoji={emoji} label={label} selected={on} disabled={pending} onToggle={() => toggle(id)} />`.
  - Hidden inputs are unchanged.
  - Hint `p aria-live="polite"`: `text-body-sm text-ink-muted`.
  - Text box: `<TextField id="picks-text" name="text" label="Anything specific? (optional)" help="The other person never sees what you type." value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_TEXT_LENGTH} rows={2} placeholder="e.g. bowling, pottery, something cosy" disabled={pending} />`. The `aria-describedby="picks-text-help"` link is kept through `${id}-help`.
  - Continue is unchanged.
  - Error: `<p role="alert" className="text-body-sm text-danger">`.
  - The form is `flex w-full flex-col gap-6`. Delete `chipBase`/`chipOn`/`chipOff`.
- **`picks.tsx`:** `<ScreenHeader emoji="✨" title="What are you up for?" subtitle="Pick at least 3. You'll only swipe on a handful of ideas." />`, then `<PicksForm code={code} />`. The wrapper and `data-view` are unchanged.

### Landing, join, dead ends, Loading (T08)
- **`src/app/page.tsx`:** keep `main` and the column `div`, then `<ScreenHeader size="hero" emoji="🎲" title="Can't decide what to do?" subtitle="Swipe it out." />` and `<StartButton />`.
- **`start-button.tsx`:** the secondary branch becomes `<SecondaryButton type="submit" disabled={pending}>`. Error: `<p role="alert" className="text-body-sm text-danger">`.
- **`join.tsx`:** `<ScreenHeader emoji="🎲" title="Someone wants to decide what to do with you." subtitle={<>Pick what you&apos;re into, swipe a few ideas; you&apos;ll only see what you <em>both</em> like.</>} />`. The form is unchanged.
- **`dead-end.tsx`:** `DeadEnd` renders `<ScreenHeader emoji={emoji} title={title} subtitle={children} />` and `PrimaryLink`.
- **`s/[code]/page.tsx`:** only the fallback changes, to `<p className="text-body text-ink-muted">Loading…</p>`. The comments, `Suspense`, switch and data loading are unchanged.

### Layout
Both pages already render `main.flex.flex-1.flex-col.items-center.justify-center.px-6.py-12.text-center > div.flex.w-full.max-w-sm.flex-col.items-center.gap-6`. That is the snapshot's column (384px, `space-6` gutter, `space-12` padding, `space-6` sections), so it stays as it is (R12).

At 375 × 667 the swipe column needs 48 + 18 + 20 + 387 + 20 + 64 + 48 = 605px, which fits.

## Privacy enforcement
1. **No personal data:** no field, request or storage is added. The font is a static asset from our own origin (R5, AT3, AT10).
2. **Nobody sees the other person's swipes:** `ResultsView` renders matches and near-misses through one `ActivityRows` function, which takes only `DeckActivity[]` and has no per-person input. So no row can carry a per-person mark (R9, AT15). The stamps use only the local `dx`.
3. **Results only after both finish / 4. two people, unguessable links / 6. server-only data:** untouched code paths (AT6 diff check).
5. **Retention:** nothing new is stored.
7. **No third-party requests:**
   - `next/font` self-hosts the font, and the T09 build check proves no Google host appears in served output;
   - the scan test bans `fonts.googleapis.com`, `fonts.gstatic.com`, `bundle.css`/`bundle.js` and `sio-` under `src/`;
   - no `<link>` or `<script>` is added.

## Ops & config
None.
- No new npm dependency, env var, hosted service or scheduled job (R16, AT7).
- No schema change, so no `supabase db push`.
- The build still downloads one Google font at build time, replacing the two Geist families. That is the same build-time dependency as today.

## Decisions & risks
- **P1, `@theme static` + dark `:root` override, no `inline`, no `dark:`.** Every utility reads a variable, so the theme switch needs no component code (R4).
- **P2, shadows outside `@theme`, used as `shadow-(--shadow-card)` / `shadow-(--shadow-button)`.** Tailwind bakes `@theme` shadow values into the utility, which would break the dark shadow. T02 and T03 check the built CSS for `--tw-shadow:var(--shadow-`.
- **P3, `opsz` axis requested (`axes: ["opsz"]`).** The snapshot's previews render with optical sizing (12–96), so `display` and `title` look as designed. The cost is a somewhat larger variable font file (latin only). The alternative, weight only, is smaller but looks slightly different at 44px. Listed under Questions for the user as confirm-only.
- **P4, one global `:focus-visible` rule rather than per-component focus classes.** R13 covers every focusable element, including links and the textarea.
- **P5, Tailwind's default colour, radius and shadow scales are reset (`--color-*: initial; --radius-*: initial; --shadow-*: initial;`) in T09, not T01.**
  - With the reset in place, a stray `bg-pink-500` or `rounded-2xl` produces no CSS at all, and the scan test fails on it.
  - Doing it last keeps every intermediate commit readable and lets the view tasks run in parallel.
- **P6, old exports kept until T09** (`Emoji`, `secondaryButton`, `GRADIENTS`, `--color-background`/`--color-foreground`), so no view task breaks another's imports.
- **P7, AT2 scan exclusions** (a deliberate, stated deviation from "every file under `src/app/`"; repeat it in the PR):
  - `*.test.ts` files are excluded, because the scan test and the AT1 fixtures must contain the banned strings;
  - in `.css` files, only lines that define `--color-*` or `--shadow-*` may contain hex, `rgb(a)` or `oklch` literals.
- **P8, AT3 is a shell check after a fresh `npm run build`, not a Vitest test.** CI runs `npm test` before `build`, and a stale `.next/` with Geist exists locally.
  - The built `@font-face` `src` values are relative: `url(../media/…)` from `/_next/static/chunks/`, which resolves to `/_next/static/media/`.
  - The check accepts `url(../media/…)` or `url(/_next/static/media/…)`, plus `local(Arial)` in the generated `… Fallback` face.
- **P9, AT4 is an added Vitest test that reads `swipe-deck.tsx`'s source,** plus a diff review that every changed line is an import or inside the returned JSX.
- **P10, the copy-failure text is `danger`** (R14) even though the reference LinkBox note is `ink-muted`. Spec over reference. Flagged for the product-manager as a minor inconsistency.
- **P11, tile labels use `hyphens-auto wrap-break-word`.** At 320px each tile has about 94px of content width, and "Entertainment" in 17px bold doesn't fit. The page has `lang="en"`, so the browser hyphenates "Entertain-ment".
- **P12, no `<meta name="theme-color">`.** It needs colour literals and isn't in the spec. The `color-scheme` meta and the `html` background cover the first paint and overscroll.
- **Risk: copy drift while moving strings into props.** For example, a `&apos;` in JSX text becomes `'` in a JS string. That's fine, because both render as U+0027, but a curly `’` would not be. Mitigation: each view task's done-check greps its user-visible strings, and AT8 compares with `main`.
- **Risk: hydration or layout shift from the font swap.** It's mitigated by `next/font`'s metric-adjusted fallback. Visual check only.

## Acceptance test mapping
| AT | Task | Test type | Location / manual steps |
|----|------|-----------|-------------------------|
| AT1 | T01 | unit | `src/app/design-tokens.test.ts` (parity, plus fixtures for missing, wrong-dark and alias cases) |
| AT2 | T09 (per-file greps in T02–T08) | unit | `src/app/design-system-scan.test.ts` |
| AT3 | T09 (source part also in the scan test) | scripted | T09 *Done when*: the build-output shell block after a fresh `npm run build`; scan test "AT3: no reference bundle" |
| AT4 | T04 | unit + diff review | `src/app/s/[code]/views/swipe-deck-constants.test.ts`; T04 diff check |
| AT5 | T09 (every task runs `npm test`) | scripted | `npm test`; `git diff --name-status main -- ':(glob)src/**/*.test.ts'` shows only `A` lines |
| AT6 | T09 | scripted | `git diff --name-only main -- src/lib supabase scripts .github next.config.ts ':(glob)src/**/actions.ts'` prints nothing |
| AT7 | T09 | scripted | `git diff main -- package.json package-lock.json .env.example` prints nothing |
| AT8 | T04 (states 6, 7, 12), T05 (9), T06 (3, 5, 8), T07 (4), T08 (1, 2, 10, 11); full pass in the PR | manual | each task's manual list; the PR lists all 12 states × 2 themes × 2 sizes |
| AT9 | T01 (theme switch, flash, overscroll), T07 (dark text box) | manual | T01 manual 2–4, T07 manual 5 |
| AT10 | T01 (dev), T09 (production build) | manual | T01 manual 1, T09 manual 1 |
| AT11 | T04 | manual | T04 manual 1–4 |
| AT12 | T04 | manual | T04 manual 5 |
| AT13 | T02 (buttons), T04 (action buttons, Retry), T07 (tiles, text box); full pass in the PR | manual | the per-task manual checks; T09 manual 2 |
| AT14 | T01 (token values), PR | manual | T01 manual 5 |
| AT15 | T05 | manual | T05 manual 3 |
| AT16 | T07 (+ existing `picks-copy.test.ts`) | unit + manual | `picks-copy.test.ts` unchanged and passing; T07 manual 1–8 |
| AT17 | T04 (375 × 667 swipe), T07 (picks at 320px), T09 (all screens at 320px) | manual | T04 manual 6, T07 manual 4, T09 manual 3 |
| AT18 | T10 | review + grep | T10 *Done when* greps |

The PR gathers every manual check into one list for the user, run locally with `npm run dev` (and `npm run build && npm run start` for AT10). Cloud sessions can't show the UI.

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 | Tokens, dark theme, focus ring and Bricolage font | sonnet | none (after Step 0) | A | done |
| T02 | Shared primitives: buttons and ScreenHeader | sonnet | T01 | B | done |
| T03 | ActivityCard, Chip and category art | sonnet | T01 | B | done |
| T04 | Swipe deck: stamps, action buttons, status and repair states | sonnet | T02, T03 | C | done |
| T05 | Results: rows and headers | sonnet | T02, T03 | C | done |
| T06 | Share link box and both waiting screens | sonnet | T02 | C | done |
| T07 | Picks screen: PickTile and TextField | sonnet | T02 | C | done |
| T08 | Landing, join, dead ends and Loading fallback | sonnet | T02 | C | done |
| T09 | Enforce tokens: reset default scales, drop old exports, source scan, build and diff checks | sonnet | T03, T04, T05, T06, T07, T08 | D | done |
| T10 | CLAUDE.md: design-system rules (R17) | sonnet | T09 | E | done |

Every task is `sonnet`: the design above fixes every class, signature and string, so no judgement is left.

**Dependency graph:**
```
Step 0 (commit spec, reference, plan) → T01 → T02 ─┬─ T06, T07, T08 ─────────┐
                                        T01 → T03 ─┴─ T04, T05 (need T02 + T03) ┴→ T09 → T10
```

**Parallelism:** groups run in letter order. Within a group, tasks touch disjoint files and may run concurrently, but only in separate worktrees or cloud sessions.
- **B:** T02 (`ui.tsx`) ∥ T03 (`activity-card.tsx`).
- **C:** T04 (`swipe-deck.tsx`, `action-button.tsx`, `finish-swiping.tsx`, `swipe-deck-constants.test.ts`) ∥ T05 (`results.tsx`) ∥ T06 (`share-controls.tsx`, `share.tsx`, `waiting.tsx`, `waiting-picks.tsx`) ∥ T07 (`pick-tile.tsx`, `text-field.tsx`, `picks-form.tsx`, `picks.tsx`) ∥ T08 (`src/app/page.tsx`, `start-button.tsx`, `join.tsx`, `dead-end.tsx`, `src/app/s/[code]/page.tsx`).
  - T06, T07 and T08 may start once T02 is done, even if T03 is still running.
- **D, E:** T09 then T10, sequential. T09 edits `globals.css`, `ui.tsx` and `activity-card.tsx`, which earlier groups own.

**Recommended order (one checkout, one task at a time):** T01 → T02 → T03 → T08 → T06 → T07 → T04 → T05 → T09 → T10.

## Open questions
1. **Optical-size axis for Bricolage Grotesque (confirm only; doesn't block).**
   - (a) Request `opsz` (`axes: ["opsz"]`). Headings render as in the design-system previews, with a somewhat larger font file.
   - (b) Weight axis only. The file is smaller, but 44px and 28px headings look slightly less refined than the previews.

   **Recommendation: (a).** The spec makes the snapshot the visual source of truth (R1). T01 records the built font size in its notes so you can revisit this.
2. **How AT2 is verified (confirm).** The spec says the scan covers "every `.ts`, `.tsx` and `.css` file under `src/app/`" (decision P7).
   - (a) Exclude `*.test.ts` files, which must contain the banned strings to test for them. In `.css`, allow colour literals only on `--color-*` / `--shadow-*` definition lines.
   - (b) Scan everything, and move the scan and token tests outside `src/app/`, e.g. into a new `src/design-system/` folder.

   **Recommendation: (a).** Test files aren't shipped, and (b) creates a folder just for two tests. The PR states the exclusion.
3. **How AT3 is verified (confirm).** The spec lists AT3 under "Automated" (decision P8).
   - (a) A scripted shell check (find + grep over `.next/`) run after a fresh `npm run build` in T09, with its output pasted into the PR.
   - (b) A Vitest test that reads `.next/`. CI runs `npm test` before `build`, and a stale local `.next/` contains Geist, so it would need an opt-in switch or reordered CI. That means a CI or test-config change.

   **Recommendation: (a).** It uses only existing tooling, and AT6 forbids `.github/` changes. A CI step for it can come later if you want it on every PR.
4. **Spec note for the product-manager (no action needed to build).** The plan follows the spec in two places where the snapshot differs:
   - R14 makes "Couldn't copy; select the link instead." `danger`, while the reference `LinkBox` shows it in `ink-muted`.
   - `reference/README.md` says "if the two disagree, ask the user which wins", while spec A1 says the committed snapshot wins for the build.

   **Recommendation:** build as specified. T10 records A1 in CLAUDE.md. A future snapshot refresh can align the LinkBox note.

## Decisions (approved by the user, 2026-11-13)
All four recommendations above are approved:
1. **Optical-size axis:** request `opsz` for Bricolage Grotesque (`axes: ["opsz"]`).
2. **AT2 scan:** excludes `*.test.ts` files; in `.css`, colour literals are allowed only on `--color-*` / `--shadow-*` definition lines. The PR states the exclusion.
3. **AT3:** verified with a scripted find + grep over `.next/` after a fresh `npm run build` (T09), output pasted into the PR. No CI changes.
4. **Snapshot vs spec:** build as the spec says where it differs ("Couldn't copy; select the link instead." is `danger`); the committed snapshot wins (A1).
