# T13: Tightened design scan and brand-role scan

Feature: tide
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01–T12 (all)
Parallel group: F
Covers: AT4, AT5, AT10 (command check), R1, R2, R3, R5, R6, R8, R10–R14, R20

## Goal
`src/app/design-system-scan.test.ts` pins the Tide rules across `src/app`:
- no Bricolage, no reference-bundle prefixes, no default radius or blur scales;
- no numeric or arbitrary durations (except the deck's reduced-motion `200ms`);
- spacing only on Tide's 11 steps (except Google's fixed values and the safe-area calc);
- every brand colour, glass, shadow, like/pass, danger, attribution and Google token used only in its role.

Each new pattern gets known-bad and known-good self-test samples. This task can only pass now, because every component is ported. If a scan finds something left over, fix it with the rules below.

## Context to read first
- `CLAUDE.md`: *Design system*.
- `.claude/features/tide/spec.md`: R1–R14, R20, AT4, AT5.
- `.claude/features/tide/plan.md`: *Class vocabulary* and *Components*, the decided class strings each file should now contain.
- `src/app/design-system-scan.test.ts` (with T01's `TOKEN_MIX` allowance). Keep its `list` and `findings` helpers and every existing test.

## Design (copied from plan.md and the spec)
Scope:
- `appFiles` covers every non-test `.ts`, `.tsx` and `.css` under `src/app/`; `srcFiles` the same under `src/`. Unchanged.
- Role rules run on `.ts` and `.tsx` files (`codeFiles = appFiles.filter((f) => /\.tsx?$/.test(f.rel))`). `globals.css` is the token file, and its rules are checked separately below.
- `rel` paths are relative to `src/app/`, for example `s/[code]/views/ui.tsx`.

### AT4 additions (append to the existing constants)
- `FONTS`: add `Bricolage`, so it becomes `/Arial|Geist|Bricolage|fonts\.googleapis\.com|fonts\.gstatic\.com/`.
- `BUNDLE`: add the `td-` prefix, so it becomes `/bundle\.(?:css|js)\b|reference\/components|(?<![\w-])(?:sio|td)-[a-z]/`.
- `DEFAULT_SCALE`: add `rounded-sm`, so the rounded alternatives are `sm|xs|lg|xl|2xl|3xl|4xl|full`.
- `DEFAULT_BLUR = /(?<![\w-])(?:backdrop-)?blur-(?:none|xs|sm|md|lg|xl|2xl|3xl)(?![\w-])/`
- `DURATION_NUM = /(?<![\w-])duration-\d/`. Tailwind emits numeric durations even with no theme value.
- `DURATION_ARB = /duration-\[[^\]]*\]/` and `MS_LITERAL = /\d+(?:\.\d+)?m?s(?![\w-])/`. Before matching, remove `motion-reduce:duration-[200ms]` from lines of `s/[code]/views/swipe-deck.tsx` (the one exception; assert it's still present there exactly once). Scan `.ts` and `.tsx` only, because `globals.css` defines the duration tokens.
  - `MS_LITERAL` must not flag identifiers such as `FLY_MS` or `BACKOFF_MS`, or numbers like `2000`. It needs a digit right before `ms` or `s`.
  - Also check the self-test good samples `const FLY_MS = 260;` and `setTimeout(advance, FLY_MS)`.
  - If a genuine non-transition literal shows up (e.g. `"2s"` in copy), list it in the notes and skip only that exact string.
- **Spacing (R6)**, on `.ts` and `.tsx`:
  ```ts
  const SPACING = /(?<![\w-])-?(?:m|mx|my|mt|mr|mb|ml|ms|me|p|px|py|pt|pr|pb|pl|ps|pe|gap|gap-x|gap-y|space-x|space-y|inset|inset-x|inset-y|top|right|bottom|left|start|end)-(\d+(?:\.\d+)?|\[[^\]\s]+\])(?![\w.-])/g;
  const ON_SCALE = new Set(["0", "1", "2", "3", "4", "5", "6", "7", "8", "10", "12", "16"]);
  const SAFE_CALC = /^\[calc\(--spacing\((\d+)\)\+env\(safe-area-inset-(?:top|right|bottom|left),0px\)\)\]$/;
  ```
  - A match is off-scale unless its value is in `ON_SCALE`, or matches `SAFE_CALC` with the captured N in `ON_SCALE`. `0` is allowed for `inset-0` and similar.
  - Files exempt (Google's fixed values, R6): `s/[code]/views/google-maps-attribution.tsx` and `account/views/google-button.tsx`.

### AT5: brand roles (new `describe("brand roles", …)`)
Each rule is "occurs only in these files" (an empty list means nowhere), checked with `findings(codeFiles, re)` filtered by `rel`.

| Rule | Regex | Allowed files (relative to `src/app/`) | Extra |
|---|---|---|---|
| Cobalt fill | `/(?<![\w-])bg-brand(?![\w-])/` | `s/[code]/views/ui.tsx` | exactly 1 occurrence, on the `const primaryButton =` line |
| Other brand utilities | `/(?<![\w-])(?:text\|border\|ring\|inset-ring\|outline\|from\|via\|to\|fill\|stroke\|decoration\|shadow\|caret\|accent)-brand(?:-end)?(?![\w-])/` | none | `text-on-brand` doesn't match |
| Coral | `/brand-end/` | none | |
| Gradient utilities | `/(?<![\w-])bg-(?:linear\|radial\|conic)(?![\w])/` | none | |
| The mark | `/(?<![\w-])tide-mark(?![\w-])/` | `s/[code]/views/tide-mark.tsx` | |
| Glass | `/(?<![\w-])(?:bg-glass\|backdrop-blur-glass)(?![\w-])\|--shadow-float/` | `s/[code]/views/action-button.tsx`, `shell/bottom-nav.tsx` | each of those two files contains `reduce-transparency:bg-surface-raised` and `reduce-transparency:backdrop-filter-none` |
| Button shadow | `/--shadow-button/` | `s/[code]/views/ui.tsx` | exactly 1 occurrence |
| Card shadow | `/--shadow-card/` | `s/[code]/views/activity-card.tsx`, `s/[code]/views/place-card.tsx`, `s/[code]/views/match-popup.tsx` | |
| Any other shadow | `/(?<![\w-])shadow-(?!\(--shadow-(?:card\|float\|button)\))/` | none | |
| Like and pass | `/(?<![\w-])(?:text\|bg\|border\|ring\|inset-ring\|fill\|stroke\|outline\|decoration)-(?:like\|pass)(?![\w-])/` | `s/[code]/views/action-button.tsx`, `s/[code]/views/swipe-deck.tsx` | |
| Danger fill | `/(?<![\w-])bg-danger(?![\w-])/` | none | |
| Attribution | `/(?<![\w-])(?:text\|bg\|border\|fill)-attribution(?![\w-])/` | `s/[code]/views/google-maps-attribution.tsx` | |
| Google colours | `/(?<![\w-])(?:bg\|text\|border\|ring\|fill\|stroke\|outline)-google-/` | `account/views/google-button.tsx` | |

`globals.css` rules (read the file directly):
- remove the whole `@utility tide-mark { … }` block (brace-match it) and every line matching `/^\s*--color-[\w-]+\s*:/`. What remains contains no `brand-end`;
- `@utility tide-mark` exists exactly once;
- `prefers-reduced-transparency` appears in the `@custom-variant reduce-transparency` line.

### Self-test samples (add to "scan patterns catch known bad samples and skip lookalikes")
Bad (must match):
- `FONTS`: `"Bricolage Grotesque"`;
- `BUNDLE`: `className="td-btn"`;
- `DEFAULT_SCALE`: `rounded-sm`;
- `DEFAULT_BLUR`: `backdrop-blur-md`, `blur-sm`;
- `DURATION_NUM`: `duration-120`, `motion-safe:duration-200`;
- `DURATION_ARB`: `duration-[300ms]`;
- `MS_LITERAL`: `transform 220ms ease-out`;
- off-scale spacing (via a helper `offScale(s)` returning the bad tokens): `py-0.5`, `gap-[10px]`, `mt-9`, `px-[13px]`, `pt-[calc(--spacing(9)+env(safe-area-inset-top,0px))]`;
- the role regexes: `bg-brand`, `to-brand-end`, `bg-linear-135`, `bg-glass`, `shadow-lg`, `shadow-[0_1px_red]`, `text-like`, `bg-danger`, `text-attribution`, `bg-google-fill`.

Good (must not match):
- `ui-rounded`, `rounded-md`, `rounded-pill`, `backdrop-blur-glass`, `backdrop-filter-none`;
- `duration-(--dur-press)`, `const FLY_MS = 260;`, `BACKOFF_MS = [500, 1000, 2000]`;
- for `offScale`: `p-6`, `inset-0`, `-ms-2.5` (still flagged; it's only allowed in the exempt Google file), `pb-[calc(--spacing(3)+env(safe-area-inset-bottom,0px))]`, `items-end`, `justify-end`, `top-full`;
- `text-on-brand`, `shadow-(--shadow-card)`, `text-ink-muted`, `text-button`, `td-` inside a word (`std-x`).

Make sure the `offScale` good list contains only things that should pass. `-ms-2.5` belongs in the bad list.

### Fixing leftovers
If a scan finds something in a file a previous task should have handled:
- replace numeric durations with `duration-(--dur-instant)` (colour or opacity), `duration-(--dur-press)` (press) or `duration-(--dur-settle)` (settle);
- replace an off-scale spacing value with the nearest step (4, 8, 12, 16, 20, 24, 28, 32, 40, 48, 64), rounding to the closer one, or down on a tie;
- remove a stray `shadow-*` or `ring-line`;
- use `rounded-pill` for a former `rounded-sm` on a pill-shaped element.

List each fix in the notes. If a fix would change copy, behaviour, a test outside this file, or a decided class from `plan.md`, stop and mark the task `blocked` with the finding.

## Files
- Modify: `src/app/design-system-scan.test.ts`
- Modify, only if a leftover is found: the offending component file(s)

## Steps
1. Add the constants, the tests and the self-test samples.
2. Run `npx vitest run src/app/design-system-scan.test.ts`. Self-tests must pass. Real-file findings must be `[]`. Fix leftovers as above.
3. Run `npm run check`, `npm test` and `npm run build`.
4. Run the AT10 command check and paste its output into the notes:
   1. `grep -rlE "fonts\.(googleapis|gstatic)\.com" .next/static .next/server/app`. Expected: no output.
   2. `grep -ohE "@font-face\{[^}]*\}" .next/static/css/*.css | grep -oE "url\([^)]*\)" | grep -v "/_next/static/media/"`. Expected: no output.
   3. `grep -ohE "font-family:[^;}]*" .next/static/css/*.css | sort -u`. Expected: Figtree, and no Bricolage.

## Tests
All in `src/app/design-system-scan.test.ts`. Add these tests:
- "AT4: no Bricolage, Arial, Geist or Google Fonts hosts" (the existing font test, renamed, with the new `FONTS`).
- "AT4: no reference-bundle names" (the existing `BUNDLE` test over `srcFiles`).
- "AT4: no default radius, shadow or blur scale" (`DEFAULT_SCALE`, `DEFAULT_BLUR`).
- "AT4/R8: durations only from tokens" (`DURATION_NUM`, `DURATION_ARB` and `MS_LITERAL` on `.ts` and `.tsx`, with the swipe-deck exception asserted present once).
- "AT4/R6: spacing only on the scale" (`offScale` over `.ts` and `.tsx`, minus the two exempt files).
- "AT4: token-only color-mix" (from T01; keep it).
- One test per row of the brand-role table: "AT5: cobalt fills only the primary button", "AT5: no other brand utility", "AT5: coral only in the mark", "AT5: no gradient utilities", "AT5: the mark lives in tide-mark.tsx", "AT5: glass only on the nav and action buttons, with reduced transparency", "AT5: shadow-button only on primary", "AT5: shadow-card only on cards and the pop-up sheet", "AT5: no other shadows", "AT5: like and pass only in the deck", "AT5: danger is never a fill", "AT5: attribution only in GoogleMapsText", "AT5: google colours only in the Google button".
- "AT5: globals.css keeps coral inside the mark".

## Done when
- [x] `npm run check` passes
- [x] `npm test` passes (every scan finds nothing)
- [x] `npm run build` passes, and the AT10 output is recorded below
- [x] One commit: `T13: Tightened design scan and brand-role scan`
- [x] `Status:` set to `done`

## Out of scope
- Any visual change beyond the leftover fixes above.
- Changing a scan to accommodate a violation. Fix the component instead, or mark the task blocked.

## Notes / blocked reason

- No leftovers found: every new scan passed on the existing components, so no component file changed. Mutation check: adding `gap-9`, `duration-200` and `shadow-md` to pick-tile.tsx made four scans fail; reverted.
- Deviations: (1) `MARK` is `/(?<![\w/-])tide-mark(?![\w-])/` (extra `/` in the lookbehind) because `import ... from "./tide-mark"` in ui.tsx otherwise matches; the import is a module path, not the utility. (2) The cobalt check looks at the matching line and the line before it, because `const primaryButton =` and its string are on two lines. (3) Added a scan that every `active:scale-N` / `group-active:scale-N` has `motion-reduce:<same prefix>:scale-100` on the same line (the press-scale lesson); no violations. (4) Test names are in plain words without spec IDs, per instruction; old names for font/bundle/default-scale tests replaced.
- AT10 command check (after `npm run build`):
  1. `grep -rlE "fonts\.(googleapis|gstatic)\.com" .next/static .next/server/app`: no output.
  2. The glob `.next/static/css/*.css` doesn't exist in this Next version; CSS is at `.next/static/chunks/*.css`. Run there, the only `@font-face` urls are `../media/4032351b19cb998e-s.19g-lkcx7iw64.woff2` and `../media/cb4b92673aedbbad-s.p.0-95eo-012xnf.woff2` (relative paths into the self-hosted `/_next/static/media/` directory; no external host).
  3. font-family values: `Figtree`, `Figtree Fallback`, `Figtree,Figtree Fallback`, `var(--font-sans)`, `var(--font-mono)`, and Tailwind preflight's default stacks (which name Arial as a fallback). No Bricolage.
