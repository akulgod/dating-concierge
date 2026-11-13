# T01: Tokens, dark theme, focus ring and Bricolage font

Feature: design-system
Status: done
Model: sonnet
Depends on: none (Step 0 in plan.md must have committed the spec, reference, plan and tasks; otherwise the tree is dirty and you stop)
Parallel group: A
Covers: AT1 (automated); AT9, AT10, AT14 (manual, partial); groundwork for AT2/AT3

## Goal
`globals.css` defines every design-system token: light values by default and dark values under `prefers-color-scheme: dark`. It also sets the page background and `color-scheme`, and draws the 3px focus ring on every focusable element. The app renders in Bricolage Grotesque, self-hosted, with Geist and the Arial override gone. A Vitest test proves token parity with `reference/tokens.json`. Screens aren't restyled yet; they keep working through two temporary colour aliases.

## Context to read first
- `CLAUDE.md` (*Stack & architecture*, *Next 16 gotchas*, *Conventions*)
- `.claude/features/design-system/spec.md`: R2, R4, R5, R13, AT1, AT9, AT10, AT14
- `.claude/features/design-system/plan.md`: *Tokens*, *Font*, decisions P1–P4
- `.claude/features/design-system/reference/tokens.json` (the source of every value) and `brand-book.md` (*Colour*, *Type*)
- `src/app/globals.css`, `src/app/layout.tsx` (current)
- `node_modules/next/dist/docs/01-app/03-api-reference/02-components/font.md` (`axes`, `variable`) and `…/04-functions/generate-viewport.md` (`colorScheme`)
- `vitest.config.ts` (tests: `src/**/*.test.ts`, node environment)

## Design (copied from plan.md)
**`src/app/globals.css`** is replaced with exactly this shape, in this order:

```css
@import "tailwindcss";

/* Design tokens from .claude/features/design-system/reference/tokens.json.
   design-tokens.test.ts (AT1) checks every value. Change a token there first. */
@theme static {
  --font-sans: var(--font-bricolage), ui-rounded, system-ui, sans-serif;
  …colour tokens (light)…
  /* Temporary, for screens not yet restyled. Removed in T09. */
  --color-background: var(--color-surface);
  --color-foreground: var(--color-ink);
  …radii…
  …type styles…
}

/* Shadows live outside @theme: Tailwind bakes @theme shadow values into the
   utility, so a dark override would not apply. Use shadow-(--shadow-card). */
:root {
  --shadow-card: …light…;
  --shadow-button: …light…;
}

@media (prefers-color-scheme: dark) {
  :root {
    …dark colour overrides…
    --shadow-card: …dark…;
    --shadow-button: …dark…;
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

One declaration per line, each ending in `;`.

Colours, light, in `@theme static`. Copy these exactly:
```
--color-surface: #fffaf7;
--color-surface-raised: #ffffff;
--color-surface-sunken: #f5ede8;
--color-ink: #1c1512;
--color-ink-muted: #6e6059;
--color-line: #e8ddd6;
--color-line-strong: #9c8d85;
--color-brand: oklch(58% 0.24 4);
--color-brand-end: oklch(59% 0.2 36);
--color-on-brand: #ffffff;
--color-focus: var(--color-brand);
--color-like: oklch(55% 0.14 162);
--color-pass: var(--color-ink-muted);
--color-danger: oklch(57.7% 0.245 27.325);
--color-cat-food-from: oklch(75% 0.183 55.934);
--color-cat-food-to: oklch(65.6% 0.241 354.308);
--color-cat-entertainment-from: oklch(60.6% 0.25 292.717);
--color-cat-entertainment-to: oklch(66.7% 0.295 322.15);
--color-cat-active-from: oklch(84.1% 0.238 128.85);
--color-cat-active-to: oklch(69.6% 0.17 162.48);
--color-cat-outdoors-from: oklch(74.6% 0.16 232.661);
--color-cat-outdoors-to: oklch(70.4% 0.14 182.503);
--color-cat-culture-from: oklch(58.5% 0.233 277.117);
--color-cat-culture-to: oklch(74.6% 0.16 232.661);
--color-cat-chill-from: oklch(87.9% 0.169 91.605);
--color-cat-chill-to: oklch(71.2% 0.194 13.428);
```
Dark overrides, inside `@media (prefers-color-scheme: dark) { :root { … } }`:
```
--color-surface: #14100e;
--color-surface-raised: #211b18;
--color-surface-sunken: #2a231f;
--color-ink: #f8f1ec;
--color-ink-muted: #b9aba3;
--color-line: #3a302b;
--color-line-strong: #7d6f68;
--color-focus: oklch(72% 0.2 4);
--color-like: oklch(72% 0.15 162);
--color-danger: oklch(72% 0.17 25);
--shadow-card: 0 20px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.4);
--shadow-button: 0 10px 15px -3px rgba(0, 0, 0, 0.5), 0 4px 6px -4px rgba(0, 0, 0, 0.4);
```
Light shadows, in the top-level `:root`:
```
--shadow-card: 0 20px 25px -5px rgba(28, 21, 18, 0.12), 0 8px 10px -6px rgba(28, 21, 18, 0.10);
--shadow-button: 0 10px 15px -3px rgba(28, 21, 18, 0.12), 0 4px 6px -4px rgba(28, 21, 18, 0.10);
```
Radii, in `@theme static`: `--radius-sm: 8px; --radius-tile: 12px; --radius-md: 16px; --radius-card: 24px; --radius-pill: 9999px;`.

Type styles, in `@theme static`. For each style `S`: `--text-S: <size>; --text-S--line-height: <lh>; --text-S--font-weight: <w>;` plus `--text-S--letter-spacing: <ls>;` where given.

| S | size | line-height | weight | letter-spacing |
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

Why it's built this way:
- **`static`** keeps variables that only CSS or `var()` chains use, such as `--color-focus`.
- **No `inline`**, so utilities reference `var(--color-…)` and the dark override applies.
- **Shadows outside `@theme`**, because Tailwind bakes `@theme` shadows into the utility.
- **Delete everything else** in the old file: the `:root` `--background`/`--foreground`, the `@theme inline` with Geist fonts, the old dark block and the `body { … font-family: Arial … }` rule.
- **Don't add** `--color-*: initial` or the radius/shadow resets yet. T09 does that.
- **Keep comments clean.** Don't write the words `Arial` or `Geist` in comments in `globals.css` or `layout.tsx`: T09's scan bans them anywhere under `src/app/` outside tests.

**`src/app/layout.tsx`:**
- `import type { Metadata, Viewport } from "next";` and `import { Bricolage_Grotesque } from "next/font/google";`. Remove the `Geist` and `Geist_Mono` imports and constants.
- `const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], axes: ["opsz"] });`. Pass no `weight` (it's a variable font) and no `fallback` (the stack is in `--font-sans`).
- `export const viewport: Viewport = { colorScheme: "light dark" };`
- `<html lang="en" className={`${bricolage.variable} h-full antialiased`}>`. `body` is unchanged. `metadata` is unchanged.

## Files
- Create: `src/app/design-tokens.test.ts`
- Modify: `src/app/globals.css`, `src/app/layout.tsx`

## Steps
1. Write `src/app/design-tokens.test.ts` (below) and run it. It fails against the current `globals.css`.
2. Rewrite `globals.css` and `layout.tsx` as designed.
3. Run the tests, `npm run check` and `npm run build`, then the built-CSS checks under *Done when*.
4. Run the manual checks with `npm run dev` and record the results in *Notes*.

## Tests
**`src/app/design-tokens.test.ts`.** It defines a pure helper `checkTokenParity(tokens: unknown, css: string): string[]` in the test file itself (not in `src/lib/`: AT6 forbids changes there). The helper returns one message per problem, e.g. `"like (light): expected oklch(55% 0.14 162), got <missing>"`.

How the helper reads `tokens.json`:
- It reads `color.tokens[]` and `shadow.tokens[]`. A string `value` applies to both themes; an object `value` has `light` and `dark`.
- It resolves `{name}` aliases against the colour tokens of the same theme, recursively.
- Colour token `X` maps to the CSS variable `--color-X`. Shadow token `shadow-X` maps to `--shadow-X`.

How it reads the CSS:
- Strip `/* … */` comments.
- **Light scope:** the declarations inside `@theme static { … }` plus those in the first top-level `:root { … }` that isn't inside `@media`.
- **Dark scope:** the declarations inside `@media (prefers-color-scheme: dark) { :root { … } }`.
- Parse declarations as `--name: value;`. Skip names containing `*`, so T09's `--color-*: initial` is tolerated.
- **Effective dark value:** the dark scope's declaration, else the light one.
- Resolve `var(--x)` repeatedly (up to 10 levels) against the same theme's effective values.
- Normalise both sides before comparing: trim, collapse whitespace to one space, lowercase.

Test cases:
1. `"AT1: every colour and shadow token matches tokens.json in light and dark"`.
   - Input: the real `tokens.json` (`new URL("../../.claude/features/design-system/reference/tokens.json", import.meta.url)`) and the real `globals.css` (`new URL("./globals.css", import.meta.url)`).
   - Expect `checkTokenParity(...)` toEqual `[]`.
   - Also expect that the expected-token count is 28: 26 colours plus 2 shadows. That guards against parsing nothing.
2. `"AT1: a token missing from the CSS fails"`.
   - Fixture tokens: `{ color: { tokens: [{ name: "surface", value: { light: "#fff", dark: "#000" } }, { name: "like", value: "oklch(1 2 3)" }] }, shadow: { tokens: [] } }`.
   - Fixture CSS: `@theme static { --color-surface: #fff; } @media (prefers-color-scheme: dark) { :root { --color-surface: #000; } }`.
   - Expect the result to contain a message starting `like (light)`, and one starting `like (dark)`.
3. `"AT1: a wrong dark value fails"`. Same tokens, CSS with dark `--color-surface: #111;` and `--color-like: oklch(1 2 3);` in light. Expect exactly one message, starting `surface (dark)`.
4. `"AT1: aliases resolve on both sides"`.
   - Tokens: `surface` `{light "#fff", dark "#000"}`, `pass` `"{surface}"`.
   - CSS: light `--color-surface: #fff; --color-pass: var(--color-surface);`, dark `--color-surface: #000;`.
   - Expect `[]`. Then change the dark surface to `#111`: expect messages for both `surface (dark)` and `pass (dark)`.
5. `"AT1: shadows are read from :root, not only @theme"`.
   - Tokens: `shadow.tokens = [{ name: "shadow-card", value: { light: "0 1px red", dark: "0 2px blue" } }]`, no colours.
   - CSS: `:root { --shadow-card: 0 1px red; } @media (prefers-color-scheme: dark) { :root { --shadow-card: 0 2px blue; } }`.
   - Expect `[]`.
6. `"type styles and radii match tokens.json"`.
   - For every style in `type.groups[].styles[]`, the light scope has `--text-<name>` = `fontSize`, `--text-<name>--line-height` = `lineHeight`, `--text-<name>--font-weight` = `String(fontWeight)`, and `--text-<name>--letter-spacing` = `letterSpacing` when present.
   - For every `radius.tokens[]` entry `radius-X`, `--radius-X` equals its value.
7. `"R5: the font stack is Bricolage then the snapshot fallbacks"`. The light `--font-sans` is exactly `var(--font-bricolage), ui-rounded, system-ui, sans-serif`.
8. `"R4: html follows the system theme"`. The CSS contains `color-scheme: light dark;` and `background-color: var(--color-surface);`, and contains no `font-family: Arial`.

**Manual checks** (list them in the PR; run with `npm run dev` on a session URL, or `/`):
1. **AT10 (dev):** in DevTools > Network, filter by "font". Every font request goes to `/_next/static/media/…` on localhost, and nothing goes to `fonts.googleapis.com` or `fonts.gstatic.com`. In Elements > Computed > "Rendered Fonts", the `h1` on `/` is "Bricolage Grotesque", not Arial or Geist.
2. **AT9:** open `/` in light mode, then switch the OS (or DevTools > Rendering > "prefers-color-scheme") to dark. The page turns `#14100e` without a reload.
3. **AT9:** in dark mode, with DevTools throttling set to "Slow 4G" and the cache disabled, reload `/`. There's no white flash before the content.
4. **AT9:** in dark mode, in the device emulator or on a phone, overscroll the top and bottom of `/`. The revealed area is dark.
5. **AT14 (tokens):** using DevTools' colour picker, `ink-muted` on `surface` and `on-brand` on `brand` / `brand-end` (inspect computed `--color-*`) show at least 4.5:1, in both themes. Screens get restyled in later tasks; the PR repeats this check on real elements.

## Done when
- [ ] `npx vitest run src/app/design-tokens.test.ts` passes (8 tests)
- [ ] `npm test`, `npm run check` and `rm -rf .next && npm run build` pass (a stale `.next/` from `main` contains Geist)
- [ ] After the build:
  - `grep -ohE '@font-face\{[^}]*\}' $(find .next/static -name '*.css') | grep -ci bricolage` prints at least 1;
  - `grep -ohE '@font-face\{[^}]*\}' $(find .next/static -name '*.css') | grep -ci geist` prints 0;
  - `grep -c 'prefers-color-scheme:dark' $(find .next/static -name '*.css')` shows the dark block in the built CSS.
- [ ] `git diff --stat` touches only the three files above and this task file
- [ ] Notes record the total size of the Bricolage `.woff2` files in `.next/static/media/` (for plan question 1)
- [ ] One commit on the feature branch: `T01: Tokens, dark theme, focus ring and Bricolage font`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Restyling any component or view (T02–T08). Screens may look mixed until then; that's expected.
- `--color-*: initial`, `--radius-*: initial`, `--shadow-*: initial` and removing the two temporary aliases (T09).
- Any `dark:` variant, `<meta name="theme-color">`, toggle, or edit to `reference/`, `src/lib/`, `next.config.ts` or `package.json`.

## Notes / blocked reason

- Built as designed; no deviations. Files touched: only the three listed plus this task file.
- Bricolage `.woff2` total in `.next/static/media/` (with `opsz`): 120,564 bytes (3 files: 76,868 + 30,636 + 13,060; the only fonts in the build). For plan question 1.
- Built CSS: 4 Bricolage `@font-face` rules, 0 Geist, dark block present.
- `npm run check` reports 2 pre-existing lint warnings in `reference/components/bundle.js` (0 errors); unrelated.
- Manual checks 1-5 (AT9, AT10, AT14) NOT run: cloud session cannot open a browser. Left for the PR as manual checks.
