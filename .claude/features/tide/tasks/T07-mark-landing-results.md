# T07: Tide mark, landing hero and the results reveal

Feature: tide
Status: done
Model: sonnet
Depends on: T03
Parallel group: D (with T09, T10, T11, T12; separate worktrees only). This task alone owns `ui.tsx`, `page.tsx` and `results.tsx` in group D.
Covers: R12, R15, R18 (swap tile), R19 (mark), R23 (landing `space-16`, results actions), R26, R31 (rows), R39, R40, R41, R50, AT7 (landing and results parts), AT26 (page and results), AT16, AT20 and AT23 (manual)

## Goal
The Tide mark exists as a CSS-only, server-safe component with three states. It leads:
- the landing hero (148px, slow morph);
- the results screen with a match (88px, the one-time reveal, with the title rising).

The still state is ready for the pop-up (T08). On results, Save and the nudge join the bottom group with the launcher button. Rows align to the top, as in the snapshot. The no-match screen keeps 🤏.

## Context to read first
- `CLAUDE.md`: *Design system*; *Next 16 gotchas* (views live in their own files; a module with `on*` props must be `"use client"`).
- `.claude/features/tide/spec.md`: R15, R23, R26, R31, R39–R41, R50, D7, D9, AT7, AT20, AT26; principle 2 (*Privacy & safety review*).
- `reference/components/ScreenHeader.md`, `LandingScreen.md`, `ResultsScreen.md` and `NoMatchScreen.md`; `brand-book.md` *Iconography* and *Motion*; the mark rules in `bundle.css` (reference only).
- `src/app/s/[code]/views/ui.tsx`, `results.tsx`; `src/app/page.tsx`; `src/app/setup/setup-flow.tsx` (`SetupLauncher` `before`, from T03); `src/app/shell/landing-shell.test.ts`; `src/app/s/[code]/views/ui-tide.test.ts` (T02).
- Must stay green unchanged:
  - `setup-summary.test.ts`: `<SetupLauncher[^>]*>\s*\{summaryEl\}`, so no `>` may appear inside the `SetupLauncher` opening tag. Pass `before={matchActions}`, a variable;
  - `save-copy.test.ts`: `<SaveButton code={code} />` exactly twice in `results.tsx`;
  - `plan-copy.test.ts`: the text after `label="Swipe again"` contains no `plan.` or `PlanSection`; `<PlaceRows items={places.matches} photos={true} />` and `<ActivityRows items={matches} />` unchanged;
  - `plan-swap-ui.test.ts`, `group-copy.test.ts`, `places-copy.test.ts`, `async-swipe-copy.test.ts`, `setup-copy.test.ts`.

## Design (copied from plan.md)
### `src/app/s/[code]/views/tide-mark.tsx` (new; no directive, no hooks, no handlers)
```ts
export type MarkKind = "landing" | "match" | "still";
const MARK: Record<MarkKind, string> = {
  landing: "tide-mark mb-2 size-37 motion-safe:animate-morph",
  match: "tide-mark size-22 motion-safe:animate-mark-in",
  still: "tide-mark size-22",
};
export function TideMark({ kind }: { kind: MarkKind }) // <div aria-hidden className={MARK[kind]} />
```
Add one comment: decorative, not a logo; CSS-only, so the reveal plays when the element mounts and not on re-renders.

### `ScreenHeader` (`ui.tsx`)
- New optional prop `mark?: MarkKind` (import the type and `TideMark` from `./tide-mark`).
- Lead: `{mark ? <TideMark kind={mark} /> : emoji && (<div aria-hidden className="text-5xl leading-none">{emoji}</div>)}`
- Heading class: `` `${size === "hero" ? "type-hero" : "text-title"}${mark === "match" ? " motion-safe:animate-rise" : ""}` ``
- Everything else stays as in T02.

### Landing (`src/app/page.tsx`)
Inside `SetupLauncher`, the hero becomes:
```tsx
<div className="w-full tall:pt-4">
  <ScreenHeader size="hero" mark="landing" title="Can't decide what to do?" subtitle="Swipe it out." />
</div>
```
`tall:` is `@media (min-height: 800px)`. 48 + 16 gives `space-16` above the hero (A3). Nothing else changes: `SCREEN_MAIN`, `SCREEN_BODY`, `LandingShell`, `MyPlansLink` and the static page.

### Results (`results.tsx`)
- **Rows:**
  - `ActivityRow`'s class becomes `flex items-start gap-4 rounded-md bg-surface-sunken p-3 text-left text-ink`;
  - `PlaceRow`'s `frame` gets the same `items-center` → `items-start` change;
  - nothing else in the rows changes. No animation, stagger or per-row mark (principle 2).
- **Matches branch:**
  - before `return`, define
    ```tsx
    const matchActions = (
      <>
        <SaveButton code={code} />
        {nudge && (<NudgeButton … unchanged props … />)}
      </>
    );
    ```
  - remove `<SaveButton>` and the nudge from the children;
  - the launcher becomes `<SetupLauncher label="Start a new one" variant="secondary" fromCode={code} prefill={prefill} before={matchActions}>`;
  - the header becomes `<ScreenHeader mark="match" title={…unchanged ternary…} />`, with no `emoji`.
- **No-match branch:**
  - the same with `const noMatchActions = (…)`, holding its own `<SaveButton code={code} />` and nudge, and `before={noMatchActions}` on the "Swipe again" launcher;
  - the header keeps `emoji="🤏"` and its title and subtitle; no `mark`.
- The order of summary, header, area line, plan or rows, near-miss rows and the unattributed line is unchanged.

### "Your plan" tap target (`swappable-plan.tsx`, R18, R47)
The swap tile `<button>` class becomes `flex min-h-12 w-full items-center justify-between gap-3 text-left text-body-sm text-ink`, adding `min-h-12` so it's at least 48px tall. Nothing else in the file changes. `plan-swap-ui.test.ts` must stay green unchanged.

## Files
- Create: `src/app/s/[code]/views/tide-mark.tsx`, `src/app/s/[code]/views/results-header.test.ts`
- Modify: `src/app/s/[code]/views/ui.tsx`, `src/app/page.tsx`, `src/app/s/[code]/views/results.tsx`, `src/app/s/[code]/views/swappable-plan.tsx` (one class), `src/app/shell/landing-shell.test.ts`, `src/app/s/[code]/views/ui-tide.test.ts`

## Steps
1. Write and amend the tests (below) and watch them fail.
2. Create `tide-mark.tsx`, add `mark` to `ScreenHeader`, then change `page.tsx` and `results.tsx`.
3. Run `npm run check`, `npm test` and `npm run build`. Confirm in the built CSS that:
   - `.tide-mark` and `.motion-safe\:animate-morph` exist;
   - `.motion-safe\:animate-mark-in` and `.motion-safe\:animate-rise` exist;
   - `.tall\:pt-4` sits inside `@media (min-height: 800px)`;
   - `@keyframes tide-morph`, `@keyframes tide-mark-in` and `@keyframes tide-rise` all exist. They're first used here; if any is missing, move it out of `@theme` into a top-level `@keyframes` in `globals.css`, note it, and update `design-tokens.test.ts` only if a pin breaks.

   `/` must still be a static route in the build output.
4. `npm run dev`. Check the landing mark morphing, and a results reveal (pair with a match), with motion on and with reduced motion. Record what you saw in the notes.

## Tests
`src/app/s/[code]/views/ui-tide.test.ts` (extend):
- **"R15: three mark states"**:
  - `tide-mark.tsx` contains `aria-hidden`, `export type MarkKind = "landing" | "match" | "still";`, `"tide-mark mb-2 size-37 motion-safe:animate-morph"`, `"tide-mark size-22 motion-safe:animate-mark-in"` and `"tide-mark size-22"`;
  - it has no `"use client"`, no `/\buse[A-Z]/` and no `/\son[A-Z]\w*=\{/`;
  - the still entry (`still: "…"`) contains no `animate-`.
- **"R26/R40: only the match header reveals"**: `ui.tsx` contains `<TideMark kind={mark} />` and `mark === "match" ? " motion-safe:animate-rise" : ""`, and `animate-` appears in `ui.tsx` only in that expression (count of `animate-` is 1).

`src/app/s/[code]/views/results-header.test.ts` (new; AT7, AT26, principle 2). Let `matchesBranch = src.slice(0, src.indexOf('label="Swipe again"'))` and `noMatchBranch = src.slice(src.indexOf('label="Swipe again"'))`. Use the last `<ScreenHeader` before the split for the matches header.
- **"AT7: the match mark leads results with a match"**:
  - `matchesBranch` contains `<ScreenHeader mark="match"` and no `emoji=`;
  - `noMatchBranch` contains `emoji="🤏"` and no `mark=`.
- **"AT7: headings unchanged"**:
  - `src` contains `"Your picks"`, `"Your group said yes to:"`, `"You both said yes to:"`, `"Nothing grabbed you this time."`, `"No perfect match this time."`, `"You were close on these:"` and `"You didn't overlap on anything this time. Fresh deck?"`;
  - each of `"One of you liked each of these."` and `"Some of you liked each of these."` appears once.
- **"R40/R41: no primary on match results; Swipe again is the one primary"**: `src` contains `label="Start a new one" variant="secondary"`, `label="Swipe again" variant="primary"`, `before={matchActions}` and `before={noMatchActions}`, and doesn't contain `PrimaryButton`.
- **"Principle 2: rows never animate or carry marks"**:
  - `src` doesn't match `/animate-|transition|delay-|stagger|motion-safe/`;
  - the `ActivityRow` and `PlaceRow` frame classes are identical strings (`flex items-start gap-4 rounded-md bg-surface-sunken p-3 text-left text-ink`).
- **"R18: the swap tile is a full tap target"**: `swappable-plan.tsx` contains `flex min-h-12 w-full items-center justify-between gap-3 text-left text-body-sm text-ink`.
- **"AT26: the landing page has no emoji lead"**: `src/app/page.tsx` contains `mark="landing"` and `tall:pt-4`, and no `emoji=`.

`src/app/shell/landing-shell.test.ts` (amend "landing renders the nav and keeps the hero"): replace `'emoji="🎲"'` with `'mark="landing"'`, and add `expect(page).not.toContain("emoji=")`. Every other pin stays.

Manual (PR):
- M4 (AT16): landing still with reduced motion; results with no reveal.
- M8 (AT20): reveal once; reload replays; swap and polling don't; no-match has no mark; group rows identical.
- M11 (AT23): `space-16` above the hero at 390 × 844; Start at the bottom.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes, including the unchanged tests listed above
- [ ] `npm run build` passes; `/` still static; CSS checks recorded
- [ ] One commit: `T07: Tide mark, landing hero and the results reveal`
- [ ] `Status:` set to `done`

## Out of scope
- The pop-up (T08 uses `mark="still"`).
- Any other change to `SwappablePlan`. Its type classes already follow R47.
- Any other screen's emoji (D9).

## Notes / blocked reason
- Built CSS checked: `.tide-mark`, `animate-morph`, `animate-mark-in`, `animate-rise`, `tall:pt-4` (inside the `min-height:800px` media query) and the three keyframes (`tide-morph`, `tide-mark-in`, `tide-rise`) are all present; no keyframes had to move. `/` is still static (`○`).
- Step 4 (dev server visual check of the morph and reveal, with and without reduced motion) was not run: no dev server in this session. Left to the PR's manual checks M4, M8 and M11.
- No files outside the list were touched.
