# T11: My Plans, Friends & groups and My interests screens

Feature: tide
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T03
Parallel group: D (with T07, T09, T10, T12; separate worktrees only)
Covers: R18 (back links), R22, R23, R49, D10, A9, AT26 (Friends' Edit and Delete), AT13, AT22 and AT23 (manual)

## Goal
On My Plans, Friends & groups (list, planner, load-failed) and My interests (form, load-failed), screen-level buttons sit in a bottom group. My Plans entries become flat `radius-card` cards with their buttons stacked full width. Back links are 48px tap targets. Friends' underlined Edit and Delete stay exactly as they are (D10). No copy, behaviour or role changes.

This touches nine small files, each with a class or wrapper change.

## Context to read first
- `CLAUDE.md`: *Next 16 gotchas* ("Account sign-in is read only under `/account`"; the bottom nav is per page; `accounts-separation.test.ts`).
- `.claude/features/tide/spec.md`: R18, R22, R23, R49, D10, A9, AT26.
- `src/app/s/[code]/views/ui.tsx` (`ScreenActions`).
- `src/app/account/plans/plans-view.tsx`, `plans/load-failed.tsx`, `profiles/profiles-list.tsx`, `profiles/friends-planner.tsx`, `profiles/profiles-view.tsx`, `profiles/load-failed.tsx`, `interests/interests-form.tsx`, `interests/interests-view.tsx`, `interests/load-failed.tsx`.
- Must stay green unchanged:
  - `plans-copy.test.ts`: the `liveEnd` slicing, so don't add or remove a `</>` or `return (` in `Row`;
  - `profiles-plan.test.ts`: `showPlanButton(profiles) &&`, `opened();` before `dispatch({ type: "start" })`; the slice from `if (plan.mode !== "list")` to the next `return (` must not contain "Add a friend", "Edit", "Delete", `<ProfileEditor` or `<Section`;
  - `profiles-copy.test.ts`, `interests-copy.test.ts`, `shell-pages.test.ts`, `accounts-separation.test.ts`.

## Design (copied from plan.md)
- **Back link class**, for every "Back to your account" `<Link>` in `profiles-view.tsx`, `profiles/load-failed.tsx`, `interests-view.tsx` and `interests/load-failed.tsx`: `inline-flex min-h-12 items-center justify-center text-body-sm text-ink-muted underline underline-offset-4`. The text, `href` and `prefetch` are unchanged.
- **`plans-view.tsx`**:
  - Empty state: `<ScreenActions><PrimaryLink href="/" prefetch={false}>Start a plan</PrimaryLink></ScreenActions>` (the paragraph above is unchanged).
  - Entry `<li>`: `flex flex-col gap-3 rounded-card bg-surface-raised p-6` (was `gap-2 … p-4`). Flat: no `shadow-`.
  - Every `className="flex flex-wrap justify-center gap-2"` (three of them) becomes `className="flex flex-col gap-3"`.
  - Every `<form … className="flex flex-col gap-2">` in `Row` becomes `flex flex-col gap-3`.
  - Nothing else in `Row` changes. Buttons keep their variants: "Open here" stays primary and Remove-confirm stays danger (owner decision 2: roles stay as they are).
- **`plans/load-failed.tsx`**: `<ScreenActions>` wraps the Try again `PrimaryLink`.
- **`profiles-list.tsx`**, list mode only:
  - Move the `{showPlanButton(profiles) && (…Plan for friends…)}` block from the top of the fragment to after the `notice === "failed"` alert, and wrap it as `{showPlanButton(profiles) && (<ScreenActions><PrimaryButton …unchanged…>Plan for friends</PrimaryButton></ScreenActions>)}`. The `onClick` body is byte-identical.
  - `Section`'s rows `<ul className="flex w-full flex-col gap-2 text-left">` becomes `gap-3`.
  - `textButton` stays exactly `"min-h-12 px-2 text-body-sm text-ink-muted underline underline-offset-4"` (D10). The row layout is unchanged (`flex items-center justify-between gap-2`, Edit and Delete side by side).
- **`friends-planner.tsx`**, select step:
  - root `flex w-full flex-1 flex-col gap-6 text-left` (was `flex w-full flex-col gap-4 text-left`);
  - `<ScreenActions>` wraps Next and Cancel;
  - the heading, tiles and "Up to 5 at a time." are unchanged.
- **`profiles/load-failed.tsx`** and **`interests/load-failed.tsx`**: `<ScreenActions>` wraps the Try again `PrimaryLink` and the back `Link`.
- **`interests-form.tsx`**:
  - `<form … className="flex w-full flex-1 flex-col gap-6">`;
  - `<ScreenActions>` wraps the Save `PrimaryButton`, the status `<p role="status" …>` and the `notice === "failed"` alert, in that order;
  - the tiles and hidden inputs stay above.

## Files
- Modify: `src/app/account/plans/plans-view.tsx`, `src/app/account/plans/load-failed.tsx`, `src/app/account/profiles/profiles-list.tsx`, `src/app/account/profiles/friends-planner.tsx`, `src/app/account/profiles/profiles-view.tsx`, `src/app/account/profiles/load-failed.tsx`, `src/app/account/interests/interests-form.tsx`, `src/app/account/interests/interests-view.tsx`, `src/app/account/interests/load-failed.tsx`
- Create: `src/app/account/account-lists-tide.test.ts`

## Steps
1. Write the test and watch it fail.
2. Make the changes. Import `ScreenActions` from `@/app/s/[code]/views/ui`.
3. Run `npm run check`, `npm test` and `npm run build`.
4. `npm run dev`, signed in with a local tester. Check:
   - My Plans: empty, Upcoming and Past, Invite, Open, Remove, Show matches;
   - Friends & groups: empty, list, editor, delete confirmation, planner;
   - My interests: saved, error.

   Use 320 and 390 widths, both themes. Record in the notes, including any state with two cobalt buttons. Only the two R11 exceptions are expected: the editor's "Save" while "Plan for friends" shows, and more than one "Open here" on My Plans.

## Tests
`src/app/account/account-lists-tide.test.ts` (source):
- **"AT26/D10: Friends' Edit and Delete stay underlined text buttons"**:
  - `profiles-list.tsx` contains `const textButton = "min-h-12 px-2 text-body-sm text-ink-muted underline underline-offset-4";` and `className={textButton}` exactly twice;
  - `ui.tsx`'s three Button literals contain no `underline` (a cross-check of the exception's boundary).
- **"R49/A9: My Plans entries are flat cards with stacked buttons"**:
  - `plans-view.tsx` contains `flex flex-col gap-3 rounded-card bg-surface-raised p-6`;
  - it doesn't contain `flex-wrap`, `gap-2` or `shadow-`.
- **"R23: Plan for friends sits in the bottom group, after the lists"**: in `profiles-list.tsx`:
  - `<ScreenActions>` appears once;
  - `"Plan for friends"` is after it;
  - `id="groups-heading"` (the second `<Section`) comes before `<ScreenActions>`.
- **"R23: screen actions on the other views"**:
  - `friends-planner.tsx`, `interests-form.tsx` and the three `load-failed.tsx` files each contain `<ScreenActions>` exactly once;
  - in `interests-form.tsx`, `type="submit"` and `role="status"` are both inside that block;
  - in `plans-view.tsx`, `<ScreenActions>` appears once and wraps `Start a plan`.
- **"R18: back links are 48px tall"**: each of the four back `Link`s uses `inline-flex min-h-12 items-center justify-center text-body-sm text-ink-muted underline underline-offset-4`.

Manual (PR): M1 state 13 (My Plans, Friends & groups, My interests), M7 tap targets, M10 (My Plans at rest: the capsule covers no place row), M11.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes, including the unchanged tests listed above
- [ ] `npm run build` passes
- [ ] One commit: `T11: My Plans, Friends & groups and My interests screens`
- [ ] `Status:` set to `done`

## Out of scope
- `past-matches.tsx` and `profile-editor.tsx` (already token-only; inline controls stay in place).
- My account views and `back-link.tsx` (T12).
- Changing any button's variant (R25; owner decision 2).

## Notes / blocked reason
No deviations. The single "Remove" wrapper (`flex justify-center`) in `Row` was left as is. Manual dev-server checks (step 4) were not run: the task forbade starting a dev server, so the 320/390 and both-theme review, M1 state 13, M7, M10 and M11 remain for the PR. Expected two-cobalt-button states: the Friends editor's Save beside "Plan for friends", and several "Open here" on My Plans.
