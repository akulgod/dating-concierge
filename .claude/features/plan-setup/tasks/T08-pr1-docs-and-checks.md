# T08: PR 1 docs: CLAUDE.md, earlier-spec history, manual checks

Feature: plan-setup (PR 1)
Status: done
Model: sonnet
Depends on: T01, T02, T03, T04, T05, T06, T07
Covers: AT54 and AT55 (manual regression), AT61 (review), AT66 (PR 1 part)

## Goal
Document what PR 1 ships (R43), add the history lines for the earlier-spec rules PR 1 changes, and collect the manual checks for the PR description.

## Context to read first
- `CLAUDE.md` (whole file; *Current status*, *Stack & architecture*, *Next 16 gotchas*)
- `.claude/features/plan-setup/spec.md`: R43, R44, *Changes to earlier specs*
- `.claude/features/plan-setup/plan.md` (Ops & config; the decisions)
- The `## History` sections of `.claude/features/core-loop/spec.md` and `.claude/features/real-places/spec.md`

## Design (copied from plan.md)
CLAUDE.md edits (PR 1 only; principles 2–4 and *Roles* change in PR 2, T20):
- *Current status*: add a line saying that plan setup, PR 1 (occasion and time before Where, the summary line, the occasion on the join screen, and Swipe again opening the pre-filled setup; every session still a pair) is built on this branch. Its spec and plan are in `.claude/features/plan-setup/`. PR 2 (groups of 1 to 6) follows.
- *Stack & architecture*:
  - under `src/lib/core/`, add `setup.ts` (fixed lists, time window, `summaryLine`, `parseSetup`, `prefillFrom`) and `setup-flow.ts` (setup step reducer);
  - under Schema, add `sessions.occasion`, `time_block`, `time_start` and `time_end` (minutes since local midnight; null occasion = pre-deploy; immutable by trigger `sessions_setup_immutable`);
  - note that the setup UI is `src/app/setup/` (`SetupLauncher`), mounted on the landing page, the dead ends and results;
  - note that `create-form.tsx` is the Where step.
- *Next 16 gotchas*, new bullet: "**Setup answers never go in a URL.** The setup lives in React state inside `SetupLauncher` (no router, history, search params, storage or title changes); Swipe again's pre-fill is rendered by the server into results for that participant only. `createSession` rejects invalid answers with `parseSetup` before any Google call and logs nothing for them."
- *Commands*/*Workflow*: none.
- Principle 1 stays: the answers are fixed values, with no personal data.

History lines (dated 2026-11-2x, the day of the commit), appended to each spec's `## History`:
- `core-loop/spec.md`: "plan-setup: Start opens the setup questions (occasion, time) before Where; the join screen shows the occasion for sessions that have one (R4); Swipe again (R15) opens the pre-filled setup instead of creating a session at once."
- `real-places/spec.md`: "plan-setup: Swipe again (R32) opens the pre-filled setup; the stored area is reused only when its text is left unchanged, otherwise it's resolved again (R3)."

PR description checklist (the main session pastes it in):
- Manual checks:
  - M1, M5, M6 (T04);
  - M2, M3, M4 (T03);
  - M8, M9a (T05);
  - M9 (T06);
  - M7 and M20/M21 below.
- AT61 review: `git diff main --stat -- package.json package-lock.json .env.example` is empty, there are no new `logEvent` names in `src/lib/core/log-event.ts`, and the setup has no new text input.
- Ops: run `npx supabase db push` (migration `plan_setup`) on the hosted project **before merging**.

## Files
- Modify: `CLAUDE.md`
- Modify: `.claude/features/core-loop/spec.md`
- Modify: `.claude/features/real-places/spec.md`

## Steps
1. Make the edits above. Keep CLAUDE.md's existing style (terse bullets).
2. Run `npm run check` and `npm test` (unchanged code, but CI runs them).

## Tests
Manual (for the PR):
- **M7 (AT10):**
  1. On the production or preview deployment, open DevTools → Network and filter `/_vercel/insights`.
  2. Tap through every setup screen and create a session.
  3. Expected: at most one page-view event, for `/`, then one for `/s/[code]` (masked). No payload, URL or `<title>` contains an occasion, a time or a group size.
- **M20 (AT54):** open a session created before deploy, as creator, guest and visitor, at each stage (share, picks, swipe, done, results). Expected: every screen and string is exactly as before, with no summary line and no error.
- **M21 (AT55):** run a new pair session end to end: picks, swipes, a live match, round 2 (no match) and results. Expected: every screen equals today's apart from the summary line and the occasion on the join screen.
- **AT66 (PR 1):** CLAUDE.md and the two specs mention what PR 1 shipped.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T08: plan-setup PR 1 docs`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Principles 2–4, *Roles* and the group history lines (T20).
- Setting the spec's `Status` (the main session does it).

## Notes / blocked reason
Docs only. Dated 2026-11-21. Manual checks M7, M20 (AT54), M21 (AT55) and the AT61 review are for the PR description.
