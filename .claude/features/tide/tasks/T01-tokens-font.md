# T01: Tide tokens, Figtree and parity tests

Feature: tide
Status: done
Model: sonnet
Depends on: none
Parallel group: A
Covers: AT1, AT2, AT3, AT4 (token-only `color-mix()` allowance only), AT10 (command check), R2–R10

## Goal
`src/app/globals.css` defines every Tide token, two custom variants, the mark animations and the hero, mark and art utilities. The app loads Figtree as a variable font. `design-tokens.test.ts` passes again: it has been red since 16668cc, and this is the commit that turns CI green. No later task edits `globals.css`.

## Context to read first
- `CLAUDE.md`: *Design system* (tokens only, shadows outside `@theme`, the font self-hosted by `next/font`, never a font `<link>`), *Next 16 gotchas*.
- `.claude/features/tide/spec.md`: R2–R10, AT1–AT4 and AT10.
- `.claude/features/design-system/reference/tokens.json`, the source of every value. `reference/tokens.css` shows the same values compiled, for reference only. Never import or copy that file.
- `.claude/features/design-system/reference/brand-book.md` (*Using it in the app*).
- `reference/components/bundle.css`, the `/* ScreenHeader and the Tide mark */` and `/* Category art */` sections. This is the reference for the keyframes and gradients below. Port the values; never import the file.
- `src/app/globals.css`, `src/app/layout.tsx`, `src/app/design-tokens.test.ts`, `src/app/design-system-scan.test.ts`.

## Design (copied from plan.md)
`src/app/globals.css` has this shape, in this order:

1. `@import "tailwindcss";`
2. `@custom-variant reduce-transparency (@media (prefers-reduced-transparency: reduce));` and `@custom-variant tall (@media (min-height: 800px));`
3. `@theme static { … }` containing:
   - **Resets:** `--color-*: initial; --radius-*: initial; --shadow-*: initial; --blur-*: initial; --ease-*: initial; --animate-*: initial;`
   - **Font:** `--font-sans: var(--font-figtree), ui-rounded, system-ui, sans-serif;`
   - **Colours:** all 33 light colours as `--color-<name>` (from `tokens.json` `color.tokens`, `value.light` or the plain string). Aliases are written as `--color-pass: var(--color-ink-muted);` and `--color-focus: var(--color-brand);`. Keep the comment above the `google-*` lines.
   - **Radii:** `--radius-tile: 18px; --radius-md: 24px; --radius-card: 32px; --radius-pill: 9999px;`, with no `--radius-sm`.
   - **Type:** for each of the nine type styles, `--text-<name>`, `--text-<name>--line-height`, `--text-<name>--font-weight` and, when the token has one, `--text-<name>--letter-spacing`. `display` is 42px / 44px / 800 / -0.03em. `title` is 28px / 32px / 750 / -0.02em. `button` is 18px / 24px / 700.
   - **Blur:** `--blur-glass: 20px;`
   - **Easings:** `--ease-out`, `--ease-spring` and `--ease-in-out`, with the exact `tokens.json` values (`ease-spring` is the long `linear(…)` string).
   - **Defaults:** `--default-transition-duration: var(--dur-instant); --default-transition-timing-function: var(--ease-out);`
   - **Animations:**
     - `--animate-morph: tide-morph var(--dur-morph) var(--ease-in-out) infinite alternate;`
     - `--animate-mark-in: tide-mark-in var(--dur-reveal) var(--ease-spring) both;`
     - `--animate-rise: tide-rise var(--dur-reveal) var(--ease-spring) both;`
   - **Keyframes**, inside `@theme`:
     - `@keyframes tide-morph { 0% { border-radius: 42% 58% 63% 37% / 45% 40% 60% 55%; transform: rotate(0deg); } 50% { border-radius: 60% 40% 38% 62% / 55% 62% 38% 45%; } 100% { border-radius: 38% 62% 55% 45% / 40% 52% 48% 60%; transform: rotate(40deg); } }`
     - `@keyframes tide-mark-in { from { transform: scale(0.6); opacity: 0.4; } }`
     - `@keyframes tide-rise { from { transform: translateY(12px); opacity: 0.4; } }`
4. **Exactly one** top-level `:root { … }` (outside any `@media`), holding:
   - `--shadow-card`, `--shadow-float` and `--shadow-button` (light values);
   - `--dur-instant: 120ms; --dur-press: 280ms; --dur-fly: 260ms; --dur-settle: 560ms; --dur-reveal: 720ms; --dur-morph: 9000ms;`
   - `--size-tap: 48px; --size-button: 58px; --size-action: 68px; --size-column: 400px; --size-deck: 500px;`

   Keep the existing comment explaining why shadows sit outside `@theme`, and add "Sizes stay out of `@theme`: Tailwind would read `--size-*` as the `size-*` utility namespace."
5. `@media (prefers-color-scheme: dark) { :root { … } }` holds every colour that has a dark value (`surface`, `surface-raised`, `surface-sunken`, `glass`, `ink`, `ink-muted`, `line`, `line-strong`, `brand`, `focus`, `like`, `danger`, `attribution`, `google-fill`, `google-stroke`, `google-text`, `cat-neutral-from`, `cat-neutral-to`) and the three dark shadows.
6. **Utilities.** Every `color-mix()` stays on one line, and every colour inside it is a `var(--color-…)`.
   - `@utility type-hero { font-size: clamp(36px, 11vw, 48px); line-height: 1.05; font-weight: var(--text-display--font-weight); letter-spacing: var(--text-display--letter-spacing); }`
   - `@utility tide-mark { border-radius: 42% 58% 63% 37% / 45% 40% 60% 55%; background: radial-gradient(55% 55% at 30% 26%, color-mix(in oklch, var(--color-brand) 50%, var(--color-on-brand)) 0%, transparent 70%), linear-gradient(135deg, var(--color-brand), var(--color-brand-end)); }`
   - The seven art utilities below, with `X` per row:

     | Utility | `X` |
     |---|---|
     | `art-food-drink` | `food` |
     | `art-entertainment` | `entertainment` |
     | `art-active` | `active` |
     | `art-outdoors` | `outdoors` |
     | `art-culture` | `culture` |
     | `art-chill` | `chill` |
     | `art-neutral` | `neutral` |

     Each one is:
     ```css
     @utility art-food-drink {
       background:
         radial-gradient(70% 70% at 18% 20%, var(--color-cat-food-from) 0%, transparent 70%),
         radial-gradient(80% 80% at 86% 86%, var(--color-cat-food-to) 0%, transparent 72%),
         linear-gradient(135deg, color-mix(in oklch, var(--color-cat-food-from) 55%, var(--color-cat-food-to)), color-mix(in oklch, var(--color-cat-food-to) 70%, var(--color-cat-food-from)));
     }
     ```
7. `@layer base`:
   - `html` unchanged (`color-scheme: light dark; background-color: var(--color-surface); color: var(--color-ink);`);
   - add `h1, h2 { text-wrap: balance; }`;
   - `:focus-visible` unchanged (3px solid `var(--color-focus)`, offset 2px).

Don't define `--spacing` or any `--space-*`. Tailwind's default `--spacing: 0.25rem` (4px) makes `p-N` equal `space-N`.

`src/app/layout.tsx`:
- replace `Bricolage_Grotesque` with `import { Figtree } from "next/font/google";`;
- `const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });`, with no `weight` and no `axes`, so the variable 300–900 font loads;
- `className={`${figtree.variable} h-full antialiased`}`.

Nothing else changes (metadata, viewport and body stay as they are).

`src/app/design-system-scan.test.ts`, colour-mix allowance only (AT4, first part). In the colour-literal test, a `color-mix(…)` whose colour arguments are all `var(--color-…)` is allowed anywhere. Add a constant:
```ts
const TOKEN_MIX = /color-mix\(in (?:oklch|oklab|srgb), var\(--color-[\w-]+\)(?: \d+%)?, var\(--color-[\w-]+\)(?: \d+%)?\)/g;
```
In "AT2: no colour literals outside token definitions", strip `TOKEN_MIX` matches from each line before testing `HEX` and `COLOR_FN`. To do that, let `findings` take an optional `transform(line)`, or pre-map the files. The skip for token-definition lines stays. Add self-test samples:
- allowed: `color-mix(in oklch, var(--color-cat-food-from) 55%, var(--color-cat-food-to))`;
- still flagged: `color-mix(in oklch, var(--color-brand) 50%, white)`, `color-mix(in oklch, #fff 50%, var(--color-brand))` and `color-mix(in oklch, var(--art-from) 55%, var(--color-cat-food-to))`.

## Files
- Modify: `src/app/globals.css`, `src/app/layout.tsx`, `src/app/design-tokens.test.ts`, `src/app/design-system-scan.test.ts`

## Steps
1. Rewrite `design-tokens.test.ts` (Tests below) and add the scan allowance and samples. Run `npx vitest run src/app/design-tokens.test.ts` and see it fail.
2. Rewrite `globals.css` and `layout.tsx` as designed.
3. Run `npx vitest run src/app/design-tokens.test.ts src/app/design-system-scan.test.ts`, then `npm run check`, `npm test` and `npm run build`.
4. Confirm in the built CSS (`.next/static/css/*.css`) that `--ease-spring`, `--dur-fly` and `--color-glass` exist. These may be absent until a later task uses them, which is not an error:
   - the `@keyframes tide-*` rules (Tailwind may emit `@theme` keyframes only once their `animate-*` is used; T07 checks them);
   - `.type-hero` and `.art-*` (an `@utility` emits only when its class is used, from T02 and T05).
5. Run the AT10 command check (below) and paste its output in the task notes.

## Tests
All in `src/app/design-tokens.test.ts`. Keep the existing helpers (`readScopes`, `resolveVars`, `resolveAlias`, `checkTokenParity`) and the four fixture tests ("a token missing from the CSS fails", "a wrong dark value fails", "aliases resolve on both sides", "shadows are read from :root").
- **"AT1: colour and shadow parity"**: `checkTokenParity(realTokens, realCss)` equals `[]`, and `color.tokens.length + shadow.tokens.length` is 36 (33 + 3).
- **"AT1: no stale colour or shadow tokens"**: every `--color-*` and `--shadow-*` name declared in the light or dark scope of `globals.css` is a token in `tokens.json` (colour names prefixed `--color-`, shadow names used as is). A fixture CSS with `--color-brand-old: red;` in `@theme static` must make this check report `--color-brand-old`. Put the check in a function and test it on the fixture too.
- **"AT2: type styles"**: exactly 9 styles. Each matches size, line height, weight and letter spacing (as the existing test does). `--text-title--font-weight` is `750`, and `--text-button` is `18px`.
- **"AT2: radii"**: exactly 4 radius tokens, all matching. `--radius-sm` is absent from both scopes.
- **"AT2: spacing steps"**:
  - `tokens.json` has exactly 11 spacing tokens;
  - for each `space-N`, the value is `${N * 4}px` (N from the name);
  - `globals.css` doesn't declare `--spacing:` or any `--space-`, so Tailwind's 4px step applies.
- **"AT2: sizes, blur, durations and easings"**:
  - exactly 5 size tokens, each `--<name>` in the light scope equal to the token;
  - exactly 1 blur token (`--blur-glass: 20px`);
  - exactly 6 duration tokens (`--dur-*`);
  - exactly 3 easing tokens (`--ease-out`, `--ease-spring`, `--ease-in-out`), each compared after `norm()`.
- **"AT2: hero clamp"**: the CSS contains an `@utility type-hero` block (use `findBlocks` with `/@utility\s+type-hero\s*\{/`) whose body contains `font-size: clamp(36px, 11vw, 48px)` and `line-height: 1.05`.
- **"AT3: font stack"**: `--font-sans` in the light scope is `var(--font-figtree), ui-rounded, system-ui, sans-serif`.
- **"AT3: layout loads variable Figtree"**: `layout.tsx` contains `import { Figtree } from "next/font/google"` and `variable: "--font-figtree"`, and contains none of `weight:`, `axes`, `opsz` or `Bricolage`.
- **"AT3: no Bricolage in src"**: no non-test `.ts`, `.tsx` or `.css` file under `src/` contains `Bricolage`. Build the needle as `"Brico" + "lage"` so this test file doesn't match itself, or skip `*.test.ts`.
- **"R8: Tide easings and default transitions"**: the `@theme static` body contains `--ease-*: initial`, `--blur-*: initial`, `--animate-*: initial`, `--default-transition-duration: var(--dur-instant)` and `--default-transition-timing-function: var(--ease-out)`.
- **"R20 and A3: custom variants"**: the CSS contains both `@custom-variant` lines exactly as designed.
- **"R4: html follows the system theme"** (keep the existing test) plus `text-wrap: balance`.

### Command check (AT10, run after `npm run build`; paste output in the notes)
1. `grep -rlE "fonts\.(googleapis|gstatic)\.com" .next/static .next/server/app`. Expected: no output.
2. `grep -ohE "@font-face\{[^}]*\}" .next/static/css/*.css | grep -oE "url\([^)]*\)" | grep -v "/_next/static/media/"`. Expected: no output.
3. `grep -ohE "font-family:[^;}]*" .next/static/css/*.css | sort -u`. Expected: Figtree names, and no Bricolage.

## Done when
- [x] `npm run check` passes
- [x] `npm test` passes (all green, including the design-system scan)
- [x] `npm run build` passes, and the AT10 command check output is recorded below
- [x] One commit on `feat/tide`: `T01: Tide tokens, Figtree and parity tests`
- [x] This file's `Status:` set to `done`

## Out of scope
- Changing any component class (T02 onwards). In this intermediate commit, square stamps (`rounded-sm` no longer emits CSS) and a gradient primary button are expected and fine.
- The rest of the scan tightening (T13).

## Notes / blocked reason

- Check 1 (googleapis/gstatic in .next/static, .next/server/app): no output.
- Check 2: Turbopack emits CSS in `.next/static/chunks/*.css` (not `static/css`), and font urls are relative: `url(../media/4032351b19cb998e-s.19g-lkcx7iw64.woff2)` and `url(../media/cb4b92673aedbbad-s.p.0-95eo-012xnf.woff2)`. Both are self-hosted media files; no external hosts.
- Check 3: `Figtree`, `Figtree Fallback`, `Figtree,Figtree Fallback`, plus `var(--font-sans)`, `var(--font-mono)` and Tailwind's default stacks. No Bricolage.
- Built CSS contains `--ease-spring`, `--dur-fly`, `--color-glass`, `tide-` keyframes, `.art-*` and `.type-hero` already.
- Keyframes sit inside `@theme static` as designed; the tokens test ignores them.
- Added to design-tokens.test.ts a `staleTokens` helper; the scan test's `findings` got an optional `transform`.
