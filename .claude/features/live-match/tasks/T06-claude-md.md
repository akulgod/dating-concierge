# T06: CLAUDE.md principle 3 exception and final checks

Feature: live-match
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T05
Covers: AT25, AT22 (review), AT20 (results tests unchanged)

## Goal
CLAUDE.md records the live-match exception to principle 3 and the new architecture pieces, and the feature diff is verified to add no schema, cookie, env var or results change.

## Context to read first
- `CLAUDE.md` (Privacy & safety principles, Current status, Stack & architecture)
- `.claude/features/live-match/spec.md` (R14, R17, AT22, AT25)
- `.claude/features/live-match/plan.md` (Design summary, Decisions P1–P3)

## Design (copied from plan.md / spec R17)
1. Replace principle 3 in CLAUDE.md with exactly:
   `3. **Results only after both finish.** One exception: when you like a card the other person has already liked, you're told it's a match for that card at that moment (live-match spec). Nothing else is shown before both finish, and the person who liked first sees nothing until results.`
2. *Current status*: add a paragraph: "The live match (\"It's a match!\" pop-up for whoever likes a card second, as the reply to their own swipe; no polling or storage) is built on this branch; its spec and plan are in `.claude/features/live-match/`." In *Later candidates*, remove `live "It's a match!"` and add `a celebratory results reveal (live-match D3)`.
3. *Stack & architecture*:
   - In the `src/lib/core/` list add `isLiveMatch` (match only when both saved answers are likes and the other's was saved strictly first) and the client `match-queue` reducer.
   - In the Server Actions bullet: `recordSwipe` delegates to `handleSwipe` (`src/lib/flows/record-swipe.ts`) and its reply carries `match`; in the `src/lib/flows/` bullet add `handleSwipe` and `saveWithRetry`.
4. *Next 16 gotchas* (or *Conventions*), one bullet: "**Live match reads one card of the other person.** Only `handleSwipe` may read the other participant's swipe, for the one activity in the request, only for a like and only in the `swipe` view; it never logs. Pass replies must stay identical whatever the other did (live-match R4)."
Keep the rest of CLAUDE.md unchanged.

## Files
- Modify: `CLAUDE.md`

## Steps
1. Edit CLAUDE.md as above.
2. Run the checks below, and the full gates.

## Tests
Review checks (commands; all must hold; `BASE` is the commit the feature branched from, e.g. `git merge-base HEAD origin/main`):
- AT25: `grep -F "One exception: when you like a card the other person has already liked" CLAUDE.md` prints the principle 3 line; `grep -n "live-match" CLAUDE.md` shows the *Current status* paragraph.
- AT22: `git diff --name-only $BASE...HEAD -- supabase/ .env.example src/lib/database.types.ts next.config.ts package.json package-lock.json` lists **no** files changed by T01–T06 (design-system commits, if part of the range, are not this feature's — compare against the commit before T01 instead: `git diff --name-only <T01's parent>..HEAD -- …`, which must be empty).
- AT22: `git diff <T01's parent>..HEAD -- src | grep -nE "console\.|logEvent|cookies\(\)|setParticipantCookie"` shows only the unchanged `onError: (err) => console.error(err)` line in `swipe-deck.tsx` (moved from the old retry loop) and nothing else.
- AT20: `git diff --name-only <T01's parent>..HEAD -- src/lib/core/results.ts src/lib/core/results.test.ts "src/app/s/[code]/views/results.tsx" src/lib/db/results.ts` is empty.
- Gates: `npm run check`, `npm test`, `npm run build` pass.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` and `npm run build` pass
- [ ] The review checks above hold (paste their output in Notes)
- [ ] One commit on the feature branch: `T06: CLAUDE.md principle 3 exception and final checks`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any code change. Setting the spec or plan to `shipped`/`done` (the main session does that).

## Notes / blocked reason
