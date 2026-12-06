# T09: Session views: thumb-first actions

Feature: tide
Status: done
Model: sonnet
Depends on: T03 (`ScreenActions` usage pattern, the column)
Parallel group: D (with T07, T10, T11, T12; separate worktrees only)
Covers: R23, R45, R48 (no change needed, pinned), D9, AT26 (lead emoji in session views), AT13 and AT23 (manual)

## Goal
On join, share, picks, waiting (all variants), waiting for the pool (all variants) and moved, the trailing buttons sit in one bottom `ScreenActions` group. Content starts at the top. Every lead emoji stays (D9). It's wrapper-only: seven small files, no copy, `data-*`, prop or behaviour change.

## Context to read first
- `CLAUDE.md`: *Next 16 gotchas* ("Views live in their own files"; the participant cookie path; `"use client"` for `on*`).
- `.claude/features/tide/spec.md`: R23, R45, R48, D9, AT26.
- `src/app/s/[code]/views/ui.tsx` (`ScreenActions`: `mt-auto flex w-full flex-col gap-3 pt-2`).
- The views: `join.tsx`, `share.tsx`, `picks.tsx`, `picks-form.tsx`, `waiting.tsx`, `waiting-pool.tsx`, `moved.tsx`.
- Must stay green unchanged:
  - `save-copy.test.ts`: `<SaveButton code={code} />` counts share 1, waiting 3, waiting-pool 3; no `<SaveButton` with other props;
  - `async-swipe-copy.test.ts` and `places-copy.test.ts` (exact `WaitingView` and `WaitingPoolView` signatures);
  - `group-copy.test.ts`, `picks-copy.test.ts`, `moved-copy.test.ts`, `setup-summary.test.ts`.

## Design (copied from plan.md)
`ScreenActions` gets the trailing buttons, in today's order. A root `div` or `form` that contains a `ScreenActions` gets `flex-1` added to its class.

| File | Into `<ScreenActions>`, in order | Root class change |
|---|---|---|
| `join.tsx` | `<form action={joinSession.bind(null, code)} className="w-full"><PrimaryButton type="submit">Join</PrimaryButton></form>` | none (fragment) |
| `moved.tsx` (`MovedView`) | the "Start a plan" `PrimaryLink` | none (fragment) |
| `share.tsx` | `<ShareControls … />`, `<SaveButton code={code} />` | root div: `flex w-full flex-1 flex-col items-center gap-6` |
| `picks.tsx` | none | root div: `flex w-full flex-1 flex-col items-center gap-6` |
| `picks-form.tsx` | the Continue `<PrimaryButton type="submit" …>` and then `{state.error && <p role="alert" …>}` | `<form … className="flex w-full flex-1 flex-col gap-6">` |
| `waiting.tsx`, each of 3 returns | not full: `<ShareControls code={code} showStart={false} />`, `<SaveButton code={code} />`. Full group and full pair: `<NudgeButton … />`, `<SaveButton code={code} />` | each root div gets `flex-1` |
| `waiting-pool.tsx`, each of 3 returns | not full: `ShareControls`, `SaveButton`. Full group: `{!allPicked && <NudgeButton … />}`, `SaveButton`. Full pair: `NudgeButton`, `SaveButton` | each root div gets `flex-1` |

- `<RefreshPoller />` stays where it is, after the group (it renders nothing).
- `GroupProgress`, area lines, status paragraphs, headers and the `data-view` attributes stay in place, unchanged.
- `ShareControls` keeps its internal order: link well, Copy link, copy-failed status, Share, Start. Copy link and Share are secondary. The screen's one primary, Start (share only), is last in its group, followed by Save.
- `group-progress.tsx` and `summary-line.tsx` already match R48 (`text-body text-ink-muted`; `rounded-pill bg-surface-sunken px-3 py-1 text-body-sm text-ink`). Don't change them.
- `waiting-picks.tsx`, `swipe.tsx`, `finish-swiping.tsx` and `dead-end.tsx` don't change. Dead ends get their bottom group through `SetupLauncher` (T03).

## Files
- Modify: `src/app/s/[code]/views/join.tsx`, `moved.tsx`, `share.tsx`, `picks.tsx`, `picks-form.tsx`, `waiting.tsx`, `waiting-pool.tsx`
- Create: `src/app/s/[code]/views/screens-tide.test.ts`

## Steps
1. Write `screens-tide.test.ts` and watch it fail.
2. Wrap and add `flex-1` as in the table. Import `ScreenActions` from `./ui`.
3. Run `npm run check`, `npm test` and `npm run build`.
4. `npm run dev` at 390 × 844 and 320 × 568, and look at join, share, picks, waiting (pair and group) and waiting for the pool. Buttons sit at the bottom, and content starts at the top. Record in the notes.

## Tests
`src/app/s/[code]/views/screens-tide.test.ts` (source):
- **"AT26/D9: session views keep their lead emoji"**:
  - `join.tsx` contains `emoji="🎲"`, `share.tsx` `emoji="💌"`, `picks.tsx` `emoji="✨"`, `waiting-picks.tsx` `emoji="⏳"`;
  - `waiting.tsx` and `waiting-pool.tsx` contain `emoji="✅"` 3 times each;
  - `dead-end.tsx` contains `emoji="🔍"`, `emoji="⌛"` and `emoji="👯"`;
  - none of these files contains `mark=`.
- **"R23: trailing buttons sit in the bottom group"**:
  - `join.tsx`, `moved.tsx`, `share.tsx` and `picks-form.tsx` each contain `<ScreenActions>` exactly once;
  - `waiting.tsx` and `waiting-pool.tsx` each contain it exactly 3 times;
  - in each file, every `<SaveButton code={code} />` appears after a `<ScreenActions>` and before the next `</ScreenActions>`. Check by slicing each `<ScreenActions>…</ScreenActions>` block and counting.
- **"R23: share's Start is in the group"**: in `share.tsx`, `<ShareControls` appears between `<ScreenActions>` and `</ScreenActions>`.
- **"R23: the picks error follows Continue in the group"**: in `picks-form.tsx`, within the `<ScreenActions>` block, `type="submit"` comes before `role="alert"`.
- **"R23: roots fill the column"**: `share.tsx`, `picks.tsx`, `waiting.tsx` and `waiting-pool.tsx` contain `flex w-full flex-1 flex-col items-center gap-6` (waiting and waiting-pool 3 times each), and `picks-form.tsx` contains `flex w-full flex-1 flex-col gap-6`.

Manual (PR): M1 states 3–6, 10 and 12 (moved), and M11 thumb-first.

## Done when
- [x] `npm run check` passes
- [x] `npm test` passes, including the unchanged tests listed above
- [x] `npm run build` passes
- [x] One commit: `T09: Session views: thumb-first actions`
- [x] `Status:` set to `done`

## Out of scope
- `results.tsx` (T07), `match-popup.tsx` (T08), `swipe-deck.tsx` (T05), `share-controls.tsx` and `nudge-button.tsx` classes (T04).

## Notes / blocked reason
Wrapper-only change, no deviations. Step 4 (browser check at 390x844 and 320x568) not run: no dev server per instructions; left for the PR's manual checks (M1, M11).
