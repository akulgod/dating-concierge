# T20: PR 2 scans and docs

Feature: group-profiles
Status: todo
Model: sonnet
Depends on: T15, T16, T17, T19
Covers: AT29, AT33, AT34 (scan and manual), AT35 (manual); records the spec's CLAUDE.md, accounts and bottom-nav notes for PR 2

## Goal
Scans prove the new account → setup import is allowed only for the Friends screen and carries only chip ids. They also prove session code still never reads the sign-in or names profiles, and that mix-ins never reach My Plans snapshots, llm-call-log, the results' Swipe again or Google/OpenAI code except as pool people. `CLAUDE.md` and the related specs record Plan for friends.

## Context to read first
- `CLAUDE.md` (principle 1 exceptions: group-profiles (from T10) and real-places free text and query; Stack & architecture → setup UI, Schema, Places sessions; Next 16 gotchas → `accounts-separation.test.ts`; Deploy order sections; Current status)
- `src/app/accounts-separation.test.ts` (with T05 and T10's additions)
- `.claude/features/group-profiles/spec.md` (*Design*: "Rules this needs recorded"; *Privacy & safety review* item 1, the Plan for friends paragraph and the real-places clause)
- `.claude/features/accounts/spec.md` (R2, *History*), `.claude/features/bottom-nav/spec.md` (R9, *History*), `.claude/features/plan-setup/spec.md` (*History*)

## Design (copied from plan.md)
Scans to add to `src/app/accounts-separation.test.ts`:
- "group-profiles: only the Friends screen imports the setup": across `dir("src/app/account")`, `dir("src/lib/auth")`, `src/lib/core/profiles.ts`, `src/lib/core/friends-plan.ts`, `src/lib/flows/profiles.ts` and `src/lib/db/profiles.ts`, the files containing `@/app/setup`, `@/app/create-form` or `@/app/actions"` are exactly `["src/app/account/profiles/friends-planner.tsx"]`, and that file contains only the `@/app/setup/setup-flow` import of the three.
- "group-profiles: the Friends screen passes only chip-id sets": `friends-planner.tsx` contains `toMixInSets` only through `core/friends-plan` (its `<SetupFlow` is `mixIn={{ sets: state.sets, … }}`), and `src/lib/core/friends-plan.ts` builds sets with `[...p.interests]` and has no `name` in `toMixInSets`'s body.
- "group-profiles: the account area never reads the create response or a seat token": account files contain no `createSession`, `CreateState`, `newParticipantToken`, `setParticipantCookie`, `` `p_${ `` or `participantCookieName`. (The existing "never creates or sets a seat secret" scan covers most of this; extend its needles with `createSession` and `CreateState`.)
- "group-profiles: session code still never reads the sign-in or names profiles": the T10 profile scan's needles plus `core/friends-plan`, `friends-planner`, `toMixInSets`, `planReducer` over `S` give `[]`. (`src/app/actions.ts`, `src/app/setup`, `create-form.tsx`, `landing-shell.tsx`, `src/lib/places` and `src/lib/llm` are in `S`.)
- "group-profiles: mix-ins reach only the create, deck, pool and count code": across `dir("src")` minus `src/lib/database.types.ts` and test files, the files containing `mix_in` are exactly `src/lib/db/create-session.ts`, `src/lib/db/picks.ts`, `src/lib/db/pool.ts` and `src/lib/db/sessions.ts`. The files containing `mixIns` or `MIX_IN_FIELD` are within `src/lib/core/mix-in.ts`, `src/lib/flows/create-session.ts`, `src/lib/flows/build-participant-deck.ts`, `src/lib/flows/build-pool.ts`, `src/lib/db/*`, `src/app/actions.ts`, `src/app/create-form.tsx` and `src/app/setup/setup-flow.tsx`, plus `src/app/account/profiles/*` and `src/lib/core/friends-plan.ts`.
- "AT29 snapshots, results and llm-call-log never carry sets": `src/lib/flows/plan-seat.ts`, `src/lib/plan-seat.ts`, `src/lib/db/plan-snapshot.ts`, `src/lib/flows/llm-call-log.ts`, `src/lib/db/llm-calls.ts`, `src/lib/llm/*`, `src/lib/places/*` and `src/app/s/[code]/views/results.tsx` contain no `mix_in`, `mixIn` or `mixInChips`.
- "the per-person OpenAI request is unchanged": `src/lib/llm/interpret.test.ts`'s fixture test still passes. Don't touch `src/lib/llm/fixtures/`.

Docs:
- **`CLAUDE.md`:**
  - Principle 1 → "Exception (group-profiles)" gains the spec's paragraph: "Plan for friends runs the setup on that screen and posts only the chosen profiles' interest ids (≤ 5 sets, no names, no profile or account reference) to the normal create path. They're kept unnamed with the solo session (`sessions.mix_in`) until its deck or pool is decided."
  - The real-places free-text exception gains: "In a solo session from Plan for friends, the extra persons are saved interest sets: chip labels only, with no text or query."
  - Stack & architecture:
    - "The setup UI is `src/app/setup/` (`SetupLauncher`), mounted on the landing page, the dead ends and results" gains "and, in solo-only mode (`SetupFlow mixIn`), on Friends & groups";
    - the core list gains `mix-in.ts` (`MIX_IN_FIELD`, `parseMixIns`, `storedMixIns`, `mixInChips`; neutral) and `friends-plan.ts` (account side);
    - Schema gains `sessions.mix_in` (≤ 5 chip-id sets, group size 1 only, erase-only by trigger) and `set_participant_deck` (deck write that erases the sets unless a pool is pending); `decide_pool_*` also erase `mix_in`;
    - Places sessions: "a solo session's mix-in sets count as extra people (chips only)";
    - the shell bullet: `SetupShell` (alias of `LandingShell`, with `useSetupClosed`) on Friends & groups.
  - Next 16 gotchas: a new bullet: "**An account page may host the setup, never the reverse.** Only `src/app/account/profiles/friends-planner.tsx` imports `@/app/setup/setup-flow`, and it passes only chip-id sets (`toMixInSets`); `createSession` sets the seat cookie and redirects to the session page itself, so the account area never sees a token (`accounts-separation.test.ts`)."
  - A "Deploy order for group profiles (PR 2)" gotcha: `npx supabase db push` (adds `sessions.mix_in`, `set_participant_deck`, replaces `decide_pool_*`) **before** merge, because the new deck write calls `set_participant_deck`; then merge.
  - Current status: "Group profiles PR 2 (Plan for friends: a solo session with up to 5 mixed-in interest sets) is built on `feat/group-profiles-plan`, stacked on PR 1."
- **`.claude/features/accounts/spec.md`:** under R2, add the line "A solo session can also be started from Friends & groups; the session itself is the same as any other (group-profiles)." Add a *History* entry.
- **`.claude/features/bottom-nav/spec.md` *History*:** "2026-11-28 R9 extended by group-profiles: the nav is also hidden on `/account/profiles` while Plan for friends' selection or setup is open."
- **`.claude/features/plan-setup/spec.md` *History*:** "2026-11-28 group-profiles: the setup also runs in a solo-only mode (no Who step, 4 steps) on Friends & groups; `createSession` accepts up to 5 unnamed interest sets with group size 1."

No spec, plan or task ids in source or test comments.

## Files
- Modify: `src/app/accounts-separation.test.ts`, `CLAUDE.md`, `.claude/features/accounts/spec.md`, `.claude/features/bottom-nav/spec.md`, `.claude/features/plan-setup/spec.md`

## Steps
1. Add the scans; `npx vitest run src/app/accounts-separation.test.ts`. Prove each fails on a seeded violation (e.g. add `mix_in` to `results.tsx` temporarily), then revert.
2. Edit the docs.
3. Full gates: `npm run check`; `npm test`; `npm run build`; `npm run db:test`.

## Tests
- The scans above, each green and each shown failing on a seeded violation.
- Manual (for the PR):
  - M14 (AT29): finish a Plan for friends session, Save to My Plans, then Swipe again. Results show own likes; `select match_ids, match_kinds from saved_plans order by saved_at desc limit 1` holds only match ids; the setup opens with "Just me" pre-selected and five steps, with no sets (the create POST has no `mixIn`).
  - M17 (AT34): another browser on the link sees the full screen with only the occasion.
  - M18 (AT35): creates from `/` with Just me, The two of us and Double date have unchanged Who's coming? and no `mixIn` in the POST.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test`, `npm run build` and `npm run db:test` pass
- [ ] One commit on `feat/group-profiles-plan`: `T20: PR 2 scans and docs`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Spec or plan status changes (the main session does them).

## Notes / blocked reason
