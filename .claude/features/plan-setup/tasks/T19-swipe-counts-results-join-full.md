# T19: Swipe-screen counts; group and solo results, join and full

Feature: plan-setup (PR 2)
Status: done
Model: sonnet
Depends on: T14, T18. The copy below is the spec's (*Proposed copy*, D28).
Covers: AT68 (near-miss footnote, full screen), AT17 (UI), AT18 (UI), AT23 (UI), AT23a, AT26 (UI), AT33–AT36 (UI)

## Goal
- The group swipe screen shows "x of N here" / "y of N finished", refreshed on load and from each swipe reply, with no polling.
- Results use the group heading, footnote and nudge label, or the solo heading and empty copy.
- The join screen uses the group line.
- The full screen for N ≠ 2 says "This session is full.".
- Pairs are unchanged.

## Context to read first
- `CLAUDE.md` (*Next 16 gotchas*: guard rapid input with refs; `SwipeDeck`'s sequential save queue; live-match R16, so no polling on the swipe screen)
- `.claude/features/plan-setup/spec.md`: R12, R13, R15, R19–R23, D21, D24, *Proposed copy*
- `src/app/s/[code]/views/swipe.tsx`, `views/swipe-deck.tsx` (the reply handling around `saveWithRetry(() => recordSwipe(...))`), `views/results.tsx`, `views/join.tsx`, `views/dead-end.tsx`, `page.tsx`
- `views/group-progress.tsx` (T18), `src/lib/core/swipe-input.ts` (`SwipeResult.progress`, T14), `src/lib/core/group.ts` (`groupKind`)
- `views/async-swipe-copy.test.ts` ("AT31" pins `nudge={state.finishedLast}` and `label="Tell them the results are in"`), `views/swipe-privacy.test.ts`, `views/match-popup-copy.test.ts`

## Design (copied from plan.md)
- **Swipe:**
  - `SwipeView` gains `progress?: Progress`, which it passes to `SwipeDeck` as `initialProgress`.
  - `SwipeDeck` keeps `const [progress, setProgress] = useState(initialProgress)`. After each reply with `result.ok && result.progress`, it calls `setProgress(result.progress)`.
  - It renders `{progress && <GroupProgress progress={progress} />}` above the card.
  - There's no interval, no `RefreshPoller` and no extra request (D24).
  - `page.tsx` passes `progress={state.progress ?? undefined}` in both swipe branches. It's null for pairs and solo, so nothing changes for them.
- **Results:** `ResultsView` gains `kind: GroupKind` (`page.tsx` passes `groupKind(state.session.groupSize)`).
  - Matches heading: pair "You both said yes to:" (unchanged); group "Your group said yes to:" (spec); solo "Your picks" (spec).
  - No matches and no near-misses: pair and group keep today's header and subtitle ("No perfect match this time." / "You didn't overlap on anything this time. Fresh deck?"). Solo shows the title "Nothing grabbed you this time." with no subtitle (spec).
  - Near-miss footnote: pair "One of you liked each of these." (unchanged); group "Some of you liked each of these." (D28). Solo never has near-misses.
  - Nudge label: pair "Tell them the results are in" (unchanged); group "Tell everyone the results are in" (spec). Solo never has a nudge (`finishedLast` is false, T12). The message stays `NUDGE_RESULTS_MESSAGE`.
  - The Swipe again / Start a new one launchers (T06) are unchanged.
- **Join:**
  - `JoinView({ code, occasion, group })`, where `page.tsx` passes `group={state.session.groupSize >= 3}`.
  - Group subtitle: "Pick what you&apos;re into, swipe a few ideas; you&apos;ll only see what most of you like." (spec). The pair subtitle is unchanged.
  - Solo never reaches join (full at create).
- **Full:**
  - `FullView({ pair })`, where `page.tsx` passes `pair={state.session.groupSize === 2}` and nothing else.
  - Pair: today's "This session already has two people." Otherwise: "This session is full." (R10). The subtitle is unchanged.
  - No occasion in either case (AT17).

## Files
- Modify: `src/app/s/[code]/views/swipe.tsx`, `views/swipe-deck.tsx`
- Modify: `src/app/s/[code]/views/results.tsx`, `views/join.tsx`, `views/dead-end.tsx`
- Modify: `src/app/s/[code]/page.tsx`
- Modify: `src/app/s/[code]/views/group-copy.test.ts`

## Steps
1. Write the tests and watch them fail. Implement. `npm test`, `npm run check`, `npm run build`.
2. Keep all existing copy tests green. Pair strings are unchanged by design.

## Tests
`group-copy.test.ts` (add):
- "AT23: the swipe deck takes counts from the reply": `swipe-deck.tsx` contains `setProgress(` and `result.progress` and `<GroupProgress`.
- "AT23a: no polling on the swipe screen": `swipe.tsx` and `swipe-deck.tsx` contain no `RefreshPoller`, `setInterval(` or `router.refresh()` that wasn't already there. Assert the count of `router.refresh()` in `swipe-deck.tsx` equals today's count, which you record in the test with a comment.
- "AT34: group heading": `results.tsx` contains `Your group said yes to:` and still `You both said yes to:`. It contains no `unanimous`, `everyone liked` or `all of you`.
- "AT35: solo copy": `results.tsx` contains `Your picks` and `Nothing grabbed you this time.`.
- "AT33: nobody liked anything": `results.tsx` still contains `You didn't overlap on anything this time. Fresh deck?`.
- "AT36: group nudge label": `results.tsx` contains `Tell everyone the results are in` and still `Tell them the results are in`. `page.tsx` still contains `nudge={state.finishedLast}`.
- "R20: no counts on results": `results.tsx` doesn't match `/\d+ of \d+|liked by|count/i`.
- "AT18: group join line": `join.tsx` contains `you&apos;ll only see what most of you like.` and still `what you <em>both</em> like.`.
- "R12: join and full receive no session data": the page's `case "join"` block passes only `code`, `occasion` and `group`. The `case "full"` block is exactly `<FullView pair={state.session.groupSize === 2} />`.
- "AT68: near-miss footnote": `results.tsx` contains `Some of you liked each of these.` and still `One of you liked each of these.`.
- "AT17/AT68: full screen copy": `dead-end.tsx` contains `This session is full.` and still `This session already has two people.`. `FullView` takes only `pair`.

Manual (for the PR):
- **M16 (AT23, AT23a):**
  1. An N = 5 session with 4 joined and 1 finished. Open the swipe screen as another participant. Expected: "4 of 5 here" and "1 of 5 finished".
  2. Have a 2nd person finish, then swipe one card. Expected: "2 of 5 finished".
  3. Leave the screen idle while a 3rd finishes. Expected: the Network tab shows no request and the text doesn't change. Reload → "3 of 5 finished".
  4. A pair swipe screen shows no count.
- **M17 (AT26, AT46):**
  1. Just me, then a time, then Pune. Expected: straight to picks, with no share screen. Then "Getting your cards ready…", then card 1 of 8.
  2. Swipe all 8, liking 3. Expected: "Your picks" with those 3 in order. No share link, nudge, count, round 2 or "It's a match!" pop-up appears at any point.
  3. Repeat liking none. Expected: "Nothing grabbed you this time." and Swipe again.
  4. Open the solo link in another browser. Expected: "This session is full." with no occasion.
- **M14 (AT18):** an N = 6 Birthday session with 1 joined; a visitor opens it. Expected: "🎂 Birthday", today's heading and the group line. No time, area, size or count. The page `<title>` is "Swipe it out".
- **M18 (AT44):** in a pair, the second person to like a card sees today's "It's a match!" pop-up.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] One commit on the feature branch: `T19: swipe counts, group and solo results, join and full`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Celebratory reveal, removal of people, closing a group early (spec *Later*).

## Notes / blocked reason
Done. Touched outside the list: `async-swipe-copy.test.ts` (AT31 now pins the pair label inside the kind ternary), `place-card-privacy.test.ts` and `swipe-privacy.test.ts` (the pinned `<SwipeView …>` line now includes `progress={state.progress ?? undefined}`). `router.refresh()` count in `swipe-deck.tsx` is 3 (unchanged). Manual checks M14, M16, M17, M18 are for the PR.
