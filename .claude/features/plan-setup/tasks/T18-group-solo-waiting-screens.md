# T18: Group and solo start, done and places-waiting screens

Feature: plan-setup (PR 2)
Status: done
Model: sonnet
Depends on: T13, T16. The copy below is the spec's (*Proposed copy*, PR 2 group copy, D28).
Covers: AT68 (start, done, places waiting, solo pool wait), AT21, AT22, AT25 (UI), AT27, AT41, AT45 (UI), AT52, AT23b (pairs unchanged on these screens)

## Goal
Groups see the joined and finished (or picked) counts and group copy on the start, done and places-waiting screens. Solo goes from picks straight to "Getting your cards ready…". Pairs keep every string and prop exactly as today.

## Context to read first
- `CLAUDE.md` (*Design system*; *Next 16 gotchas*: "Navigated-away pages stay in the DOM", polling cleanup)
- `.claude/features/plan-setup/spec.md`: R13, R15, R16, R26, R33, *Proposed copy*
- `src/app/s/[code]/page.tsx`, `views/share.tsx`, `views/waiting.tsx`, `views/waiting-pool.tsx`, `views/waiting-picks.tsx`, `views/refresh-poller.tsx`
- `src/app/s/[code]/views/async-swipe-copy.test.ts` ("AT26" pins `WaitingView`'s signature and the page JSX; you update those two strings), `views/places-copy.test.ts`
- `src/lib/core/session-state.ts` (`Progress`), `src/lib/core/group.ts` (`groupKind`)

## Design (copied from plan.md)
- `src/app/s/[code]/views/group-progress.tsx` (no handlers): `GroupProgress({ progress }: { progress: Progress })` →
  `<div className="flex flex-col items-center gap-1 text-body text-ink-muted" data-progress>`, containing
  - `{progress.here < progress.size && <p>{progress.here} of {progress.size} here</p>}` and
  - `<p>{progress.count} of {progress.size} {progress.kind}</p>`.
  It shows no names and nothing else (R13).
- `page.tsx`:
  - `const full = state.participants.length >= state.session.groupSize`, `const kind = groupKind(state.session.groupSize)`.
  - **share**: `<ShareView code={code} sharedDeck={…} area={state.area} group={kind === "group"} />`.
  - **waiting**: `<WaitingView code={code} full={full} group={kind === "group"} progress={state.progress} />`.
  - **waiting_pool**: solo (`kind === "solo"`) → `<WaitingPicksView />`; otherwise `<WaitingPoolView code={code} full={full} group={kind === "group"} progress={state.progress} area={state.area} />`.
  - The summary line wrapping (T05) is unchanged.
- `ShareView` gains `group: boolean`. When it's true, the title is "Send this to the people you're deciding with.". The subtitle and everything else are unchanged. Pairs are unchanged.
- `WaitingView({ code, full, group, progress })`: `full: boolean` replaces `guestJoined` (for pairs, full ⇔ guest joined); `progress: Progress | null`.
  - Pair (`!group`): today's two branches, byte-identical, switched on `full`.
  - Group not full:
    - title "You're done. Now send this to the people you're deciding with.";
    - subtitle "Come back to this link on this browser to see the results.";
    - `{progress && <GroupProgress progress={progress} />}`;
    - `<ShareControls code={code} showStart={false} />`;
    - `<RefreshPoller />`.
  - Group full:
    - `ScreenHeader` `emoji="✅" title="You're done." subtitle="Not everyone has finished yet."` (spec);
    - `{progress && <GroupProgress …/>}`;
    - body "Come back to this link on this browser to see the results.";
    - `<NudgeButton code={code} label="Nudge them" message={NUDGE_DONE_MESSAGE} variant="primary" />`;
    - `<RefreshPoller />`.
- `WaitingPoolView({ code, full, group, progress, area })`: `full` replaces `guestJoined`.
  - Pair: today's branches, byte-identical.
  - Group not full:
    - title "Nice, you've picked. Now send this to the people you're deciding with.";
    - subtitle "Your cards appear once everyone has picked. Come back to this link on this browser.";
    - the area line;
    - `GroupProgress`;
    - `ShareControls showStart={false}`;
    - the poller.
  - Group full:
    - title "Nice, you've picked." with subtitle "Not everyone has picked yet." (spec);
    - body "Your cards appear once everyone has picked. Come back to this link on this browser.";
    - the area line;
    - `GroupProgress`;
    - `NudgeButton` "Nudge them" / `NUDGE_PICKED_MESSAGE`;
    - the poller.
- The 3 s `RefreshPoller` already meets "within 5 seconds" (R13, R33).

## Files
- Create: `src/app/s/[code]/views/group-progress.tsx`
- Modify: `src/app/s/[code]/views/waiting.tsx`, `views/waiting-pool.tsx`, `views/share.tsx`
- Modify: `src/app/s/[code]/page.tsx`
- Create: `src/app/s/[code]/views/group-copy.test.ts`. Modify: `views/async-swipe-copy.test.ts` (the "AT26" signature and JSX strings only)

## Steps
1. Update the "AT26" test in `async-swipe-copy.test.ts`:
   - the signature string becomes `export function WaitingView({ code, full, group, progress }: { code: string; full: boolean; group: boolean; progress: Progress | null })`;
   - the page string becomes `<WaitingView code={code} full={full} group={kind === "group"} progress={state.progress} />`;
   - keep the body scan `not.toMatch(/round|finishedAt|participants|swipe|count|deck/i)`. The prop is `progress`, and `GroupProgress` owns the `count` text, so `waiting.tsx` must not contain the word "count".
   - Every other copy test stays unchanged.
2. Write `group-copy.test.ts` and watch it fail. Implement. `npm test`, `npm run check`, `npm run build`.

## Tests
`group-copy.test.ts` (source scans):
- "GroupProgress copy": `group-progress.tsx` contains ` here</p>`, `{progress.kind}` and `progress.here < progress.size`, and doesn't match `/\b(name|role|participants|token)\b/`.
- "AT27/AT41: group done copy": `waiting.tsx` contains `Not everyone has finished yet.` and `<GroupProgress`, and still contains `They haven't finished yet.` exactly once (pairs).
- "AT52: group places-waiting copy": `waiting-pool.tsx` contains `Not everyone has picked yet.` and `<GroupProgress`. The pair strings from `places-copy.test.ts` are still present.
- "pairs unchanged": `share.tsx` still contains `Send this to the person you're deciding with.`.
- "AT68: group copy, exact strings": `share.tsx` contains `Send this to the people you're deciding with.`. `waiting.tsx` contains `You're done. Now send this to the people you're deciding with.` and `Come back to this link on this browser to see the results.`. `waiting-pool.tsx` contains `Nice, you've picked. Now send this to the people you're deciding with.` and `Your cards appear once everyone has picked. Come back to this link on this browser.`. Each file still contains its pair strings (`…the person you're deciding with.`, `…to see what you both liked.`, `…once they've picked too. …`).
- "AT68 (solo) / solo waits on the getting-ready screen": the page's `case "waiting_pool"` block contains `<WaitingPicksView />` under a `kind === "solo"` condition.
- "R13: counts only from the core": `page.tsx` passes `progress={state.progress}` and builds no count itself (no `.length` inside the waiting and waiting_pool cases except the `full` constant).

Manual (for the PR; three browsers plus one private window):
- **M15 (AT21, AT22, AT25, AT27):**
  1. Create an N = 4 curated session (no area key, or a failed lookup) and join with 2 more browsers. As the creator, finish your cards. Expected: "3 of 4 here", "1 of 4 finished", the share link, and no names.
  2. Join with the 4th browser, then two others finish. Expected: within 5 s the creator's open screen shows "3 of 4 finished", "Not everyone has finished yet." and Nudge them, with no share link and no "here" line.
  3. N = 3 with only 2 joined, both finished. Expected: "2 of 3 here" and the share link stay.
- **M19 (AT45, AT52):**
  1. An N = 4 places session where 3 have picked and the 4th hasn't joined. Expected: "3 of 4 here", "3 of 4 picked" and the share link. The server logs show no `places_*` search or ranking.
  2. N = 3 with all joined and 1 picked. Expected: "Not everyone has picked yet.", "1 of 3 picked" and Nudge. A second person picks → "2 of 3 picked" within 5 s.
  3. A pair places session shows today's copy with no count.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] One commit on the feature branch: `T18: group and solo waiting screens`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The swipe screen, results, join and full (T19).

## Notes / blocked reason
- Also updated `places-copy.test.ts` "AT17: depends only on…" (the `WaitingPoolView` signature string), which the task didn't list; the prop change forces it.
- Pairs: `GroupProgress` is rendered only when `group`; the page computes `full`/`kind` before the switch (guarded for `not_found`, which has no session).
