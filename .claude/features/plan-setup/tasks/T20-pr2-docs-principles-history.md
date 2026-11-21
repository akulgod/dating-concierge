# T20: PR 2 docs: principles 2–4, Roles, architecture, history

Feature: plan-setup (PR 2)
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T09, T10, T11, T12, T13, T14, T15, T16, T17, T18, T19
Covers: AT54, AT55, AT61, AT63 (manual), AT66 (PR 2 part)

## Goal
CLAUDE.md states the new principles 2, 3 and 4 and the new *Roles*, with the spec's wording, and documents the N-person architecture. The earlier specs get dated history lines. The PR description has the full manual-check list.

## Context to read first
- `CLAUDE.md` (whole)
- `.claude/features/plan-setup/spec.md`: R43, *Proposed copy* (principles 2–4 and Roles, verbatim), *Changes to earlier specs*
- `.claude/features/plan-setup/plan.md` (Data model, Core rules, Ops & config)
- The `## History` sections of `core-loop/spec.md`, `async-swipe/spec.md`, `live-match/spec.md` and `real-places/spec.md`

## Design (copied from plan.md)
- CLAUDE.md:
  - Replace principles 2, 3 and 4, and the *Roles* bullets, with the spec's *Proposed copy* text **verbatim**.
  - In principle 4, keep the existing sentence about unguessable links if the proposed text drops it (it doesn't).
  - The intro line "for **any two people**" becomes "for **1 to 6 people**".
  - *Roles*: "There are no accounts…" stays.
  - *Current status*: plan setup PR 2 (sessions of 1 to 6, the 70% rule, counts) is built on its branch.
  - *Stack & architecture*:
    - `src/lib/core/` gains `group.ts` (`MATCH_SHARE`, `matchThreshold`, `groupKind`), plus the N-person `computeGroupResults`, `round2CardsFor`, `hasRound1MatchIn`, `unionAll`, `isLastFinisherAmong`, `groupProgress` / `Progress`, `planGroupSearches`, `fairTarget` and `labelOrder`;
    - `resolveView`: join/full by count against `groupSize`, everyone finished, per-participant `round2Empty`, `callerId`;
    - Schema: replace "`participants` (`unique(session_id, role)`)" with "`participants` (one creator by partial unique index; at most `sessions.group_size` rows by the `participants_capacity` trigger, which locks the session row)", and add `sessions.group_size` (1–6, default 2, immutable);
    - the pool build: all N picks, ≤ 3 searches, persons 1…N.
  - *Next 16 gotchas*:
    - "Live match reads one card of the other person" gains "pairs only; with N ≠ 2 `handleSwipe` reads nothing";
    - "The other person's likes are read only when both have finished round 1" becomes "everyone's likes are read only when all N have finished round 1";
    - new bullet: "Counts (`progress`) are for groups (N ≥ 3) only, come only from `groupProgress`, and the swipe reply carries them only for groups; pair replies have no `progress` key."
  - *Out of scope*: ">2 people" becomes ">6 people".
- History lines (dated the day of the commit), each naming the changed requirements:
  - `core-loop/spec.md`: "plan-setup: up to N − 1 guests and full at N (R4, R5); match = like count ≥ ⌈0.7 × N⌉ and near-misses = the top like count below it (R12–R14); pairs unchanged."
  - `async-swipe/spec.md`: "plan-setup: round 2 = the union of everyone else's unseen cards (R8–R10); done screen, nudges and finished-last for N people, with joined and finished counts in groups (R11–R17); R24 for N people."
  - `live-match/spec.md`: "plan-setup: R15 applies to pairs only; groups of 3 or more and solo sessions have no live match."
  - `real-places/spec.md`: "plan-setup: places waiting and pool build for N people (R13, R15, R17, R19, R21, R24); Swipe again (R32) as recorded in PR 1."
- PR description:
  - manual checks M10, M11, M13–M19, then M20, M21 and M22 below;
  - the AT61 review;
  - ops: `npx supabase db push` (`plan_setup_groups`) immediately before merge (plan *Ops & config*).

## Files
- Modify: `CLAUDE.md`
- Modify: `.claude/features/core-loop/spec.md`, `.claude/features/async-swipe/spec.md`, `.claude/features/live-match/spec.md`, `.claude/features/real-places/spec.md`

## Steps
1. Make the edits. Use the spec's principle text verbatim; don't paraphrase.
2. `npm run check`, `npm test`.

## Tests
Manual (for the PR):
- **M20 (AT54):** a pre-deploy session, at every stage, as creator, guest and visitor. Every screen and string is as before. The full screen says "This session already has two people.".
- **M21 (AT55):** a new pair end to end (picks, live match, round 2, results). It's identical to PR 1's behaviour.
- **M22 (AT63):** an N = 6 places session run end to end with no reloads. The server logs and the OpenAI and Google consoles show 6 free-text calls, 1 area lookup, ≤ 3 Text Searches and 1 ranking call.
- **AT61:** `git diff main --stat -- package.json package-lock.json .env.example` is empty. There are no new `logEvent` names, no new cookies and no new analytics calls.
- **AT66:** principles 2–4 and *Roles* match the spec's *Proposed copy* character for character, and each of the four specs has its history line.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T20: plan-setup PR 2 docs`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Setting the spec's `Status` (main session).

## Notes / blocked reason
