# T09: Enforce tokens: reset default scales, drop old exports, source scan, build and diff checks

Feature: design-system
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T03, T04, T05, T06, T07, T08
Parallel group: D
Covers: AT2, AT3, AT5, AT6, AT7 (automated or scripted); AT10 (production build), AT13 (full pass), AT17 (320px, all screens) (manual)

## Goal
The token rules can only hold once every screen is ported. This task makes them enforceable:
- **Scales reset.** Tailwind's default colour, radius and shadow scales are reset, so a palette class produces no CSS at all.
- **Leftovers gone.** The temporary aliases and old exports are deleted.
- **Scan test.** A Vitest scan fails on any named-palette colour, `white`/`black`, faded text, `dark:` variant, colour literal, Arial/Geist/Google Fonts or reference-bundle use.
- **Recorded checks.** The build-output and git-diff checks (AT3, AT5–AT7) are run and recorded for the PR.

## Context to read first
- `CLAUDE.md`
- `.claude/features/design-system/spec.md`: R2, R5, R15, R16, AT2, AT3, AT5, AT6, AT7, AT10, AT13, AT17
- `.claude/features/design-system/plan.md`: *Tokens*, decisions P5–P8
- `src/app/globals.css` (T01), `src/app/s/[code]/views/ui.tsx` (T02), `activity-card.tsx` (T03), `src/app/design-tokens.test.ts` (T01, which must still pass)
- `src/app/s/[code]/views/picks-copy.test.ts` (the pattern for reading source with `node:fs`)

## Design (copied from plan.md)
**`src/app/globals.css`:**
- As the first three lines inside `@theme static { … }`, add:
  ```
  --color-*: initial;
  --radius-*: initial;
  --shadow-*: initial;
  ```
- Delete the two temporary lines `--color-background: var(--color-surface);` and `--color-foreground: var(--color-ink);` and their comment.
- Nothing else changes. The AT1 parser already skips names containing `*`.

**`src/app/s/[code]/views/ui.tsx`:**
- Delete `Emoji`.
- Make `secondaryButton` module-private (drop `export`). Do this only if `grep -rn 'secondaryButton\|Emoji' src/app --include='*.tsx' | grep -v 'views/ui.tsx'` prints nothing. If anything still imports them, that task wasn't finished: fix the import (a one-line change) and note it.

**`src/app/s/[code]/views/activity-card.tsx`:** delete `export const GRADIENTS = ART;` and its comment. It's unused after T05; check with `grep -rn GRADIENTS src/app`.

**New `src/app/design-system-scan.test.ts`:**
- **Files.**
  - `appFiles` holds every `.ts`, `.tsx` and `.css` file under `src/app/`, found recursively with `readdirSync(dir, { recursive: true })` (Node 26), **excluding `*.test.ts`**.
  - `srcFiles` holds the same extensions under `src/`, also excluding tests.
  - Paths are resolved from `new URL("./", import.meta.url)` (for `src/app/`) and `new URL("../", import.meta.url)` (for `src/`).
- **Helper.** A local `findings(files, re, { skipLine? })` returns `"<relative path>:<line>: <match>"` for every line matching `re`. Use a fresh `RegExp` per line, with no `g` state.
- **Patterns.** Define each as a named `const` so the self-test can use it:
  - `PALETTE = /(?<![\w-])(?:bg|text|border|ring-offset|ring|from|via|to|fill|stroke|outline|shadow|divide|placeholder|caret|accent|decoration)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d{2,3}(?![\w-])/`
  - `WHITE_BLACK = /(?<![\w-])(?:bg|text|border|ring|from|via|to|fill|stroke|outline|divide|placeholder|caret|decoration)-(?:white|black)(?![\w-])/`
  - `LEGACY = /foreground\/|(?<![\w-])(?:bg|text|border|ring|from|to)-(?:background|foreground)(?![\w-])/`
  - `FADED_TEXT = /(?<![\w-])text-[a-z][\w-]*\/\d+/`
  - `DARK_VARIANT = /(?<![\w-])dark:/`
  - `HEX = /(?<![&\w])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w])/i`
  - `COLOR_FN = /\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color-mix)\(/i`
  - `TOKEN_DEF_LINE = /^\s*--(?:color|shadow)-[\w-]+\s*:/`. In `.css` files only, lines matching this are skipped for `HEX` and `COLOR_FN`.
  - `FONTS = /Arial|Geist|fonts\.googleapis\.com|fonts\.gstatic\.com/`
  - `BUNDLE = /bundle\.(?:css|js)\b|reference\/components|(?<![\w-])sio-/`
  - `DEFAULT_SCALE = /(?<![\w-])(?:rounded-(?:xs|lg|xl|2xl|3xl|4xl|full)|shadow-(?:2xs|xs|sm|md|lg|xl|2xl))(?![\w-])/`

## Files
- Create: `src/app/design-system-scan.test.ts`
- Modify: `src/app/globals.css`, `src/app/s/[code]/views/ui.tsx`, `src/app/s/[code]/views/activity-card.tsx`

## Steps
1. Write `design-system-scan.test.ts` and run it. If T02–T08 were done correctly it may already pass. Prove it isn't vacuous: temporarily add `className="bg-pink-500"` to any view, watch "AT2: no named-palette colours" fail, then revert.
2. Edit `globals.css`, `ui.tsx` and `activity-card.tsx` as designed.
3. Run `npm test`, `npm run check` and a **fresh** `npm run build` (`rm -rf .next` first: a stale `.next/` from `main` contains Geist).
4. Run the AT3 block and the AT5–AT7 commands under *Done when*, and paste their output into *Notes*.
5. Run the manual checks.

## Tests
**`src/app/design-system-scan.test.ts`:**
1. `"scan finds the app's files"`: `appFiles.length > 15`, and it includes paths ending in `views/swipe-deck.tsx` and `globals.css`. It excludes every `*.test.ts`.
2. `"scan patterns catch known bad samples and skip lookalikes"`. These must match their pattern:
   - `bg-pink-500` and `focus-visible:ring-pink-500` (PALETTE), `from-orange-400` (PALETTE);
   - `text-white` (WHITE_BLACK), `bg-foreground/5` (LEGACY), `text-ink/70` (FADED_TEXT), `dark:bg-surface` (DARK_VARIANT);
   - `color: #fffaf7` (HEX), `rgba(0, 0, 0, 0.5)` (COLOR_FN), `font-family: Arial` (FONTS);
   - `import "./bundle.css"` and `className="sio-btn"` (BUNDLE), `rounded-2xl` and `shadow-lg` (DEFAULT_SCALE).

   These must **not** match:
   - `centered-500`, `bg-surface-raised`, `text-ink-muted` and `from-cat-food-from` (PALETTE, WHITE_BLACK, FADED_TEXT);
   - `&#8217;` (HEX), `session-view` (BUNDLE), `ui-rounded`, `rounded-card`, `rounded-pill` and `shadow-(--shadow-card)` (DEFAULT_SCALE).

   `TOKEN_DEF_LINE` matches `  --color-surface: #fffaf7;` and `  --shadow-card: 0 1px rgba(0,0,0,.1);`, and doesn't match `  background-color: #fff;`.
3. `"AT2: no named-palette colours in src/app"`: `findings(appFiles, PALETTE)` toEqual `[]`.
4. `"AT2: no white, black or legacy foreground/background classes"`: WHITE_BLACK and LEGACY findings are `[]`.
5. `"R2: no text faded with opacity, no dark: variants"`: FADED_TEXT and DARK_VARIANT findings are `[]`.
6. `"AT2: no colour literals outside token definitions"`: HEX and COLOR_FN findings are `[]`, skipping `TOKEN_DEF_LINE` lines in `.css` files only.
7. `"AT2/R5: no Arial, Geist or Google Fonts hosts"`: FONTS findings are `[]`.
8. `"AT3: nothing in src/ uses the reference bundle"`: `findings(srcFiles, BUNDLE)` is `[]`.
9. `"R2: no default radius or shadow scale"`: DEFAULT_SCALE findings are `[]`.

Every failure message lists the findings, so the failing file and line are obvious.

**Manual checks** (list them in the PR):
1. **AT10 (production):** run `npm run build && npm run start` and open DevTools with "Disable cache" on.
   - Load `/`, then run a full session through to results in two browsers.
   - The Network panel shows requests only to `localhost:3000`, and font files come from `/_next/static/media/`.
   - "Rendered Fonts" for the `h1`, body text, a button and the picks text box all read "Bricolage Grotesque".
2. **AT13 (full pass):** using only the keyboard, tab through every AT8 screen in both themes. Every focusable element shows the 3px `focus` ring with a 2px offset, including around gradient buttons. Every button, link and tile is at least 48px in both dimensions (DevTools box model).
3. **AT17 (320px):** at 320px wide, no AT8 screen scrolls horizontally: landing, join, share, picks, both waiting screens, swipe, results (all three variants), the dead ends and Loading.
4. **Reset works:** in DevTools on any page, `getComputedStyle(document.documentElement).getPropertyValue('--color-pink-500')` is empty, and `--color-surface` is set.

## Done when
- [ ] `npx vitest run src/app/design-system-scan.test.ts src/app/design-tokens.test.ts` passes
- [ ] `npm test` passes, `npm run check` passes, and `rm -rf .next && npm run build` passes
- [ ] **AT3, build output.** Run this from the repo root after the fresh build. The output must be exactly `ok: bricolage face`, with no `FAIL` line:
  ```sh
  CSS=$(find .next/static -name '*.css')
  FACES=$(grep -ohE '@font-face\{[^}]*\}' $CSS)
  echo "$FACES" | grep -qi 'bricolage' && echo "ok: bricolage face"
  echo "$FACES" | grep -qi 'geist' && echo "FAIL: geist face in built CSS"
  echo "$FACES" | grep -oE 'src:[^;}]*' \
    | grep -vE '^src:(url\((\.\./media/|/_next/static/media/)[^)]+\)format\("woff2"\),?)+$' \
    | grep -vE '^src:local\("?Arial"?\)$' | grep -q . && echo "FAIL: font src outside /_next/static/media/"
  grep -rlE 'fonts\.(googleapis|gstatic)\.com' .next/static --exclude='*.map' | grep -q . && echo "FAIL: google host in .next/static"
  grep -rlE 'fonts\.(googleapis|gstatic)\.com' .next/server/app --include='*.html' --include='*.rsc' --include='*.meta' --include='*.body' | grep -q . && echo "FAIL: google host in prerendered output"
  grep -l -- '--color-pink-500' $CSS | grep -q . && echo "FAIL: default palette still emitted"
  ```
  - `../media/` is relative to `/_next/static/chunks/`, so it resolves to `/_next/static/media/`.
  - `local(Arial)` is allowed only because `next/font` generates the metric-adjusted `Bricolage Grotesque Fallback` face from it (spec AT3).
  - If a font file isn't woff2, report it in *Notes* rather than loosening the regex.
- [ ] **AT5:** `git diff --name-status main -- ':(glob)src/**/*.test.ts'` prints only lines starting with `A`, for the three new test files.
- [ ] **AT6:** `git diff --name-only main -- src/lib supabase scripts .github next.config.ts ':(glob)src/**/actions.ts'` prints nothing.
- [ ] **AT7:** `git diff main -- package.json package-lock.json .env.example` prints nothing.
- [ ] *Notes* contain the output of the four blocks above (AT3, AT5, AT6, AT7)
- [ ] One commit on the feature branch: `T09: Enforce tokens: reset default scales, drop old exports, source scan, build and diff checks`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Restyling screens. If the scan finds a leftover class in a view, fix that one class here and note it (it's a T02–T08 miss). If a fix needs more than a class swap, set `blocked`.
- Changing any token value, or loosening a scan pattern to get green. A real false positive goes to *Notes* with `blocked`.
- CLAUDE.md (T10).

## Notes / blocked reason
- Local `main` is a stale one-commit stub, so AT5-AT7 were run against `origin/main` (the real base).
- AT3 output: `ok: bricolage face` (no FAIL lines).
- AT5 (run before the scan test was staged, so it lists two; the scan test is the third `A`):
  `A src/app/design-tokens.test.ts`, `A src/app/s/[code]/views/swipe-deck-constants.test.ts`.
- AT6: prints nothing. AT7: prints nothing.
- Scan was already green on first run; proved non-vacuous by adding `bg-pink-500` to dead-end.tsx (AT2 palette test failed), then reverted.
- Removed `Emoji` and the `GRADIENTS` alias; `secondaryButton` is now module-private (no other importers). No view needed a class fix.
- Manual checks (AT10, AT13, AT17, reset check) not run: no browser in this environment; list in PR.
- `npm run lint` shows 2 pre-existing warnings from reference/components/bundle.js (no errors).
