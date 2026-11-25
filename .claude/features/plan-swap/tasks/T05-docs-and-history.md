# T05: Docs: CLAUDE.md, accepted risk, planner spec history

Feature: plan-swap
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T04
Covers: V1 (recorded), spec *Changes to earlier specs*; no AT (docs only)

## Goal
CLAUDE.md and the planner spec describe plan swap as built: the V1 risk is recorded with the other accepted Google terms risks, the planner's out-of-scope and R18 lines point here, and a future session can find the new modules.

## Context to read first
- `CLAUDE.md` (principle 5 *Open breaches and risks*, *Current status*, *Stack & architecture* core and component lists, Google Places bullets, Next 16 gotchas)
- `.claude/features/plan-swap/spec.md` (*Changes to earlier specs*, V1, *History*)
- `.claude/features/planner/spec.md` (lines "Editing, reordering, swapping or re-rolling blocks." under *Out of scope*, "Swapping a block's match; "pick one for us"." under *Later*, R18, *History*)
- `git log --oneline` for the T01–T04 commits

## Design (copied from plan.md)
Exact edits. Keep the existing wording style. No principle changes.

**`CLAUDE.md`**
1. Principle 5, *Open breaches and risks*: after "arranging the plan by Google opening hours and the 'Opening hours checked for …' note (unclear, §3.2.3(c), planner V3, accepted 2026-11-24)" insert "; offering per-block swap options filtered by those hours, sent to the browser as match ids only (same §3.2.3(c) risk, plan-swap V1, confirmed 2026-11-25)".
2. *Current status*, after the Planner paragraph, add: "Plan swap (tap a block of "Your plan" to swap in an "Also a match" match that fits, or Free time; per-block fit lists of match ids computed on the server with that view's hours; swaps live only in that tab's React state, never sent, stored or logged) is built on this branch; its spec is in `.claude/features/plan-swap/`. Deploy: merge."
3. *Stack & architecture*, core list, planner bullet: append "`results-plan.ts` also returns `blocks` (`lead`, `start`, `fits` ids) and `matches` (`id`, `role`); plan swap: `plan-swap.ts` (`swapOptions`, `swapReducer`, `tileLine`, `alsoMatches`, `planExplanation`; client-safe)".
4. *Design system*, Components list: add "`swappable-plan.tsx` (`SwappablePlan`, the plan section and "Also a match" on results; client, rows rendered once by `ResultsView` and moved by state)"; and in the `place-photo.tsx` mention, note "a failed row photo stays failed for the page's life, so a moved row never retries".
5. Google Places bullet that ends "The hours are used only to place blocks in that response: never stored, cached, logged or sent to the browser.": append "Only the per-block lists of fitting match ids derived from them reach the browser (plan swap)."
6. Next 16 gotchas: add "**Plan swaps are client state only.** `SwappablePlan` has no router, action, fetch, storage, title or logging, and renders today's static plan until hydration (`useSyncExternalStore`); `plan-swap-ui.test.ts` enforces it. Moving a server-rendered row remounts it; same-document image reuse means no photo request (checked in Chrome, Firefox and Safari)." Adjust the last clause to what T01 and M6 actually recorded.

**`.claude/features/planner/spec.md`**
- *Out of scope* line "Editing, reordering, swapping or re-rolling blocks." → "Editing, reordering or re-rolling blocks. (Swapping a block's match: plan-swap spec.)"
- *Later* line "Swapping a block's match; "pick one for us"." → ""pick one for us". (Swapping a block's match is the plan-swap spec.)"
- R18: append "Amended by plan-swap R15: the browser also receives each block's list of fitting match ids and each match's role; the hours themselves still never leave the server."
- *History*: add "- 2026-11-25 amended by plan-swap (GitHub #16): swapping a block's match is now that spec (out of scope and *Later* updated); R18 amended (per-block fit lists of match ids reach the browser, never hours); R11 still holds after every swap."

**`.claude/features/plan-swap/spec.md`**
- *History*: add "- <date> built (plan.md T01–T04); V2 result: <from T01 Notes and M6>; V1 recorded in CLAUDE.md." Do not change `Status:` (the user does that).

## Files
- Modify: `CLAUDE.md`
- Modify: `.claude/features/planner/spec.md`
- Modify: `.claude/features/plan-swap/spec.md`

## Steps
1. Read T01's and T04's *Notes* for the V2 and manual results.
2. Make the edits above, exactly where stated.
3. `npm run check` and `npm test` (no code change, but keep the tree green).

## Tests
- No automated test (docs only). Check by hand:
  1. `grep -n "plan-swap V1" CLAUDE.md` shows the line inside principle 5 *Open breaches and risks*.
  2. `grep -n "plan-swap" .claude/features/planner/spec.md` shows the *Out of scope*, *Later*, R18 and *History* edits.
  3. `grep -rnE "\b(R|AT|D|T|V)[0-9]+\b" src/lib/core/plan-swap.ts "src/app/s/[code]/views/swappable-plan.tsx" "src/app/s/[code]/views/plan-swap-ui.test.ts" src/lib/core/plan-swap.test.ts` finds nothing in comments (test names may keep AT labels as existing tests do; comments may not).

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T05: Docs: CLAUDE.md, accepted risk, planner spec history`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Changing any privacy principle, the spec's requirements or `Status:` lines.
- The PR itself (`/ship`).

## Notes / blocked reason
Done as designed. V2 result taken from T01 (Chromium pass); Firefox/Safari (M6) not run, so the new gotcha says so instead of "checked in Chrome, Firefox and Safari". Third hand check: the grep found nothing in the four plan-swap files.
