# T01: Desktop tokens, breakpoint scan and width-privacy scan

Feature: desktop-shell
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: none
Covers: AT3 (source scan), AT22 (partly), AT24, AT25 (scan part)

## Goal
`globals.css` has the two new tokens (`--breakpoint-desktop`, `--size-page`), so Tailwind generates the `desktop:` variant; `design-tokens.test.ts` passes against the refreshed `tokens.json` (it is red on the branch now); the design-system scan enforces "one width breakpoint"; and a new scan proves the app never reads the width, user agent or client hints.

## Context to read first
- `CLAUDE.md` (Design system, Next 16 gotchas, Conventions: no spec/task IDs in comments or test names)
- `.claude/features/design-system/reference/tokens.json` (`size` and `breakpoint` families)
- `src/app/globals.css`
- `src/app/design-tokens.test.ts` (test "sizes, blur, durations and easings")
- `src/app/design-system-scan.test.ts` (helpers `findings`, `codeFiles`, `appFiles`)
- `src/app/analytics.tsx`

## Design (copied from plan.md)
- In `@theme static`, right after `--blur-glass: 20px;`: a one-line comment ("The one width breakpoint: `desktop:` is the desktop layout; below it every screen is the phone layout.") and `--breakpoint-desktop: 1024px;`. Do **not** add `--breakpoint-*: initial` (Tailwind's default `sm` must stay for the tile grids).
- In the plain `:root` block, after `--size-deck: 500px;`: `--size-page: 864px;`.
- Tailwind 4.3.3 turns every `--breakpoint-<name>` into a `<name>:` variant, `@media (width >= value)`, read at build time (verified in `node_modules/tailwindcss/dist/lib.js`).
- Breakpoint rule: the only width variant is `desktop:`. `sm:` is allowed only as `sm:grid-cols-3`, exactly once in each of `s/[code]/views/picks-form.tsx`, `account/interests/interests-form.tsx`, `account/profiles/profile-editor.tsx`, `f/[code]/friend-link-form.tsx` (paths relative to `src/app/`). Everything else is forbidden: `md:`, `lg:`, `xl:`, `2xl:` (any `Nxl`), `xs:`, any `max-<x>:` / `min-<x>:` including `max-desktop:`, `min-[…]:`, `max-[…]:`, container variants (`@sm:`, `@md:`, `@min-[…]:` …), and a single line containing both `sm:` and `desktop:` (mixed-unit sort risk).
- `globals.css` contains no `@media` query on width (`width`, `min-width`, `max-width`) and exactly one `--breakpoint-` definition.
- Width privacy: no non-test file under `src/` contains `user-agent` (case-insensitive), `sec-ch-` (case-insensitive), `userAgent`, `innerWidth`, `outerWidth`, `screen.width`, `devicePixelRatio`, or a `matchMedia(` call whose argument mentions `width`. `@vercel/analytics` is imported only by `src/app/analytics.tsx`, and no non-test file under `src/` contains `track(`.

## Files
- Modify: `src/app/globals.css`
- Modify: `src/app/design-tokens.test.ts`
- Modify: `src/app/design-system-scan.test.ts`
- Create: `src/app/width-privacy.test.ts`

## Steps
1. Write the tests below first; run them and see the new ones fail (the token test already fails on `toHaveLength(5)`).
2. Edit `globals.css` as in the design.
3. Run the tests until green; run `npm run check`.

## Tests
`src/app/design-tokens.test.ts`
- In "sizes, blur, durations and easings": change `expect(sizes).toHaveLength(5)` to `6` (the loop then checks `--size-page` = `864px` in `:root`).
- New test "the desktop breakpoint": `realTokens.breakpoint.tokens` has length 1, its one token is `breakpoint-desktop` = `1024px`, and `readScopes(realCss).light.get("--breakpoint-desktop")` is `"1024px"`; and the `@theme static` block text (via `findBlocks`) contains `--breakpoint-desktop: 1024px` and does not contain `--breakpoint-*: initial`.

`src/app/design-system-scan.test.ts` (new `describe("width breakpoints")`)
- Add a pure helper `breakpointFindings(files: { rel: string; text: string }[]): string[]` returning `"<rel>:<line>: <match>"` for every forbidden variant per the design. Suggested regex for variants: `/(?<![\w-])@?(?:[2-7]?xl|[23]?xs|sm|md|lg|(?:max|min)-(?:[\w]+|\[[^\]]*\])|desktop):/g`, then allow `desktop:` (not preceded by `@`), and allow `sm:grid-cols-3` only in the four files.
- Test "only the desktop breakpoint and the four tile grids" : `breakpointFindings(codeFiles)` equals `[]`; and for each of the four files, the count of `sm:grid-cols-3` is exactly 1.
- Test "breakpoint scan catches bad samples" (fixtures, `rel` = `"x.tsx"` unless stated): each of these yields exactly one finding: `md:flex`, `lg:grid-cols-2`, `xl:p-4`, `2xl:p-4`, `max-desktop:hidden`, `min-[900px]:flex`, `max-[900px]:flex`, `@md:flex`, `sm:flex` in `x.tsx`, `sm:grid-cols-3` in `x.tsx` (not an allowed file), `sm:grid-cols-3 desktop:grid-cols-4` in `s/[code]/views/picks-form.tsx` (both on one line).
- Test "breakpoint scan skips lookalikes": no finding for `desktop:block`, `desktop:mt-0`, `hidden desktop:block`, `sm:grid-cols-3` with `rel` `s/[code]/views/picks-form.tsx`, `items-center`, `min-h-12`, `max-w-(--size-column)`, `https://example.com`, `tall:pt-4`, `motion-reduce:active:scale-100`, `reduce-transparency:bg-surface-raised`, `aria-hidden="true"`.
- Test "globals.css defines one breakpoint and no width media query": `globals.css` text has exactly one match of `/--breakpoint-[\w-]+\s*:/g` and no match of `/@media[^{]*\b(?:min-|max-)?width/`.

`src/app/width-privacy.test.ts` (new; read every `.ts`/`.tsx` under `src/` except `*.test.ts`, like `list()` in the design-system scan)
- "the app never reads the user agent, client hints or the window size": no file contains, case-insensitively, `user-agent` or `sec-ch-`; none contains `userAgent`, `innerWidth`, `outerWidth`, `screen.width`, `devicePixelRatio`; no `matchMedia(` call whose same-line argument contains `width`. Assert the file list is longer than 100 so the scan can't pass vacuously.
- "analytics is the one mounted script, with no events": only `src/app/analytics.tsx` contains `@vercel/analytics`; no file contains `track(`.
- "the scan catches samples": run the same checker on fixture strings `headers().get("user-agent")`, `req.headers.get("Sec-CH-UA-Mobile")`, `navigator.userAgent`, `window.innerWidth`, `matchMedia("(min-width: 1024px)")` → each flagged; `window.matchMedia("(prefers-reduced-motion: reduce)")` → not flagged.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/app/design-tokens.test.ts src/app/design-system-scan.test.ts src/app/width-privacy.test.ts` passes
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T01: Desktop tokens, breakpoint scan and width-privacy scan`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Using `desktop:` anywhere (T03, T05, T06, T07). The built-CSS check for `(width>=1024px)` happens in T05/T06, once a class uses it.
- The glass allowlist for the top nav (T05). CLAUDE.md wording (T08).
- Editing the snapshot in `.claude/features/design-system/reference/` (already committed and approved).

## Notes / blocked reason
