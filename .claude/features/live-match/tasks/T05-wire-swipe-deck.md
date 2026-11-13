# T05: Wire pop-ups into SwipeDeck

Feature: live-match
Status: done <!-- todo → in-progress → done | blocked -->
Model: opus
Depends on: T02, T03, T04
Covers: AT1, AT2, AT4, AT12, AT13, AT14, AT15, AT16, AT17, AT19, AT20, AT21, AT23, AT24 (manual parts); AT12, AT23 (automated source check)

**Why opus:** the deck's async save queue, the 220 ms fly-away timer, the modal and the deferred finish/refresh interact, and most of it can only be checked by hand (cloud sessions can't show the UI). A slip could record one card twice, skip one, or lose the finish step of the core loop. The rules are decided below and in T03's reducer; the judgment left is getting the ref/effect ordering right.

## Goal
When a save reply says `match: true`, the swiper sees the `MatchPopup` for that card once, one at a time in deck order, with the deck blocked behind it; if the deck finished, the move to waiting/results happens only after the last pop-up closes. Everything else about the deck is unchanged.

## Context to read first
- `CLAUDE.md` (Next 16 gotchas: refs not state for rapid input, `<Activity>` hidden pages, views in their own files; Design system)
- `.claude/features/live-match/spec.md` (R3, R5, R8–R12, R16)
- `src/app/s/[code]/views/swipe-deck.tsx` (the file you change), `src/app/s/[code]/views/swipe.tsx`, `src/app/s/[code]/page.tsx` (swipe case)
- `src/app/s/[code]/views/match-popup.tsx` (T04)
- `src/lib/core/match-queue.ts`, `src/lib/flows/save-swipe.ts` (T03)
- `src/lib/core/swipe-input.ts` (`SwipeResult.match`)
- `src/app/s/[code]/views/action-button.tsx` (`ActionButton` spreads its props onto the `<button>`, so a `ref` prop reaches it under React 19)
- `src/app/s/[code]/views/swipe-deck-constants.test.ts`: existing regression guard on this file. It must pass **unchanged**. Note that it forbids the string `tabIndex` anywhere in `swipe-deck.tsx`, comments included, and pins `if (!card || busy.current) return;` and `const BACKOFF_MS = [500, 1000, 2000];` verbatim.

**Precondition:** T02–T04 are `done`. If not: `blocked`.

## Design (copied from plan.md)
In `src/app/s/[code]/views/swipe-deck.tsx`:
- Replace the inline retry loop in `drain` with `const result = await saveWithRetry(() => recordSwipe({ code, ...item }), { backoffMs: BACKOFF_MS, sleep, onError: (err) => console.error(err) });` — behaviour unchanged (`null` → `running.current = false; setSaveFailed(true); return;` as today).
- New refs/state: `matchQ = useRef<MatchQueue>(EMPTY_MATCH_QUEUE)`; `const [popupId, setPopupId] = useState<string | null>(null)`; `likeRef = useRef<HTMLButtonElement>(null)`; `hadPopup = useRef(false)`.
- After each saved item (`result` non-null, right after `queue.current.shift()`): `matchQ.current = addMatch(matchQ.current, item.activityId, result)`; `const cur = currentMatch(matchQ.current)`; `setPopupId(cur)`; `if (cur !== null) hadPopup.current = true`.
- **Popup-open guard** (ref, not state): `const popupOpen = () => currentMatch(matchQ.current) !== null`. `commit()` returns early when `popupOpen()`: add it as its own line `if (popupOpen()) return;` right before the existing `if (!card || busy.current) return;`, which must stay verbatim (the constants test pins it); `onPointerDown` returns early when `popupOpen()`. The window arrow-key handler calls `commit`, so it does nothing while open. The drain loop keeps running while open (R9).
- **Deferred finish (R12):** at the end of `drain` (after `running.current = false; if (unmounted.current) return;`), replace the two existing branches:
  - `if (lastFinished.current)` → `settle("done")`
  - `else if (indexRef.current >= cards.length)` → `settle("refresh")`
  where `settle(next) = { const { q, runNow } = deckSettled(matchQ.current, next); matchQ.current = q; runAfter(runNow); }` and `runAfter("done") = setDone(true); router.refresh()`, `runAfter("refresh") = router.refresh()`, `runAfter("none")` = nothing. Keep `runAfter`/`settle` stable for `useCallback` deps (define with `useCallback` or inline inside `drain`/`dismiss`; `router` is stable).
  - The `not_allowed`/`finished` early-return branch is unchanged (clear queue, refresh immediately).
- `dismiss = useCallback(() => { const { q, runNow } = dismissMatch(matchQ.current); matchQ.current = q; setPopupId(currentMatch(q)); runAfter(runNow); }, […])`.
- **Focus return (R9):** `useEffect(() => { if (popupId === null && hadPopup.current) { hadPopup.current = false; likeRef.current?.focus(); } }, [popupId]);` and the Like button becomes `<ActionButton kind="like" ref={likeRef} onClick={() => commit(true)} disabled={!card} />`. Don't edit `action-button.tsx`, and don't add `tabIndex` anywhere (the constants test forbids it, design-system D12). If the Like button is disabled because no card is left (the last-card case), `focus()` does nothing, and the deferred finish/refresh moves the page on. (The dialog's unmount cleanup closes it before this effect runs, so the deck is no longer inert.)
- **Render:** `const popupCard = popupId ? (cards.find((c) => c.id === popupId) ?? null) : null;` and as the first child of the outer deck div: `{popupCard && <MatchPopup key={popupCard.id} activity={popupCard} isLast={popupCard.id === cards[cards.length - 1]?.id} onDismiss={dismiss} />}`. The `done` branch can't have an open pop-up (done only runs after the last dismiss).
- Unchanged: counter, stamps, `ActionButton`s, "Saving…", the save-failed alert and Retry, the `done` text, `FLY_MS`, thresholds, `SwipeView`, `page.tsx`. No timers, polling or new requests.
- Update the file's "Sequential save queue" comment: the reply may carry `match` (live-match R1); pop-ups are queued in `matchQ` and a pending finish waits for the last one (R8, R12).

## Files
- Modify: `src/app/s/[code]/views/swipe-deck.tsx`
- Create: `src/app/s/[code]/views/swipe-privacy.test.ts`

## Steps
1. Write `swipe-privacy.test.ts`; run it (the `MatchPopup` and `saveWithRetry` assertions fail).
2. Change `swipe-deck.tsx` as above.
3. `npm run check`, `npm test`, `npm run build`.
4. If a local or cloud dev server with Supabase is available (`scripts/cloud-supabase.sh`), run the manual checks below that you can; otherwise list them in the PR for the user. Record which you ran in Notes.

## Tests
Automated, `src/app/s/[code]/views/swipe-privacy.test.ts` (source-text, `readFileSync` like `picks-copy.test.ts`; read `swipe-deck.tsx`, `swipe.tsx`, `match-popup.tsx`, `../page.tsx`):
- "AT12: the swipe screen gets only the caller's own cards": `page.tsx` contains `<SwipeView code={code} cards={cards} total={deck.length} startIndex={startIndex} />` exactly.
- "AT12/R5: nothing about the other person on the swipe screen": none of `swipe-deck.tsx`, `swipe.tsx`, `match-popup.tsx` matches `/participants|otherId|finishedAt|guestJoined|matches so far|they're done|they are done/i`.
- "AT23/R16: no polling or Supabase on the swipe screen": none of the three files matches `/setInterval|RefreshPoller|@supabase|supabase\./`.
- "R8: pop-ups go through the queue": `swipe-deck.tsx` contains `addMatch(`, `dismissMatch(`, `deckSettled(`, `saveWithRetry(` and `<MatchPopup`, and `key={popupCard.id}`.
- "R9: the pop-up blocks swiping": `swipe-deck.tsx` matches `/popupOpen\(\)/` at least twice (commit and pointer-down guards).
- "R9: focus returns to the Like button": `swipe-deck.tsx` contains `ref={likeRef}` and `likeRef.current?.focus()`.
- Existing `swipe-deck-constants.test.ts` still passes, unedited.

**Manual checks** (two browsers, e.g. a normal and a private window; local Supabase; list each in the PR as manual). Set up: open `/`, start a session as A, copy the link, open it in browser B, both submit picks so the 5-card deck builds. "Card n" = the n-th card in the deck (both see the same order).
- **M1 (AT1):** A likes card 2. B likes card 2. Expected: B immediately sees a sheet with 🎉, "It's a match!" in large type, card 2's emoji on its category art tile, "You both said yes to {card 2 title}.", "They'll see it when you're both done." and a "Keep swiping" button.
- **M2 (AT2):** A is on card 4 having liked card 2; open A's network panel (filter Fetch/XHR). B likes card 2 and sees the pop-up. Expected: A's screen doesn't change; A's network panel shows no new request until A swipes.
- **M3 (AT4):** B likes card 5 before A gets there: no pop-up for B. A then likes card 5: A gets the pop-up; B's screen doesn't change.
- **M4 (AT12):** On B's swipe screen mid-deck: only "n of 5", the current card, the next card underneath, and Pass/Like. No count of A's swipes, no "they're done", no match count.
- **M5 (AT13):** A likes cards 1 and 2. B likes 1 and 2 quickly (two arrow-right presses as fast as possible). Expected: card 1's pop-up, then after "Keep swiping" card 2's; never two at once. Reload B: neither shows again.
- **M6 (AT14, AT17):** A likes card 3. In B's DevTools set Network to Offline, B likes card 3. Expected: after the retries (~3.5 s) "Couldn't save your last swipe" + Retry, and no pop-up. Go Online, press Retry: the pop-up for card 3 shows once.
- **M7 (AT15):** With a pop-up open: focus is on "Keep swiping" (Tab stays inside the sheet); VoiceOver/NVDA announces "It's a match! You both said yes to {title}."; ←/→, dragging the card and clicking Pass/Like do nothing; Escape closes it; after closing, focus is on the deck's Like button (♥) and → likes the next card.
- **M8 (AT16):** With OS reduced motion on, the pop-up appears and disappears instantly. With it off, it fades/scales in within 200 ms (DevTools Animations panel) and closes instantly. No confetti, sound or vibration.
- **M9 (AT19):** A likes card 5 (last). B swipes 1–4, likes 5. Expected: the pop-up says "Keep going"; tapping it shows waiting if A hasn't finished, results if A has.
- **M10 (AT20):** A and B both like cards 1 and 3; B reloads before card 1's reply returns (or B is the first liker on card 1). Both finish. Expected: results list cards 1 and 3 in deck order; near-misses and "Swipe again" unchanged for a zero-match session.
- **M11 (AT21, best effort):** A and B press → on card 2 at the same moment. Expected: each sees at most one pop-up for card 2 (one, both or neither); results include card 2.
- **M12 (AT23):** B's network panel during swiping: only `POST /s/<code>` Server Action requests on each swipe; no timer-driven requests; no request to a `supabase.co` or `127.0.0.1:55321` domain. On the waiting screen, results still appear within 5 s of the other finishing.
- **M13 (AT24):** Check the pop-up in light and dark system themes: text is `ink` / `ink-muted` on `surface-raised`, the button label on the gradient is readable, the backdrop is the page `surface`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run "src/app/s/[code]/views/swipe-privacy.test.ts" "src/app/s/[code]/views/swipe-deck-constants.test.ts" src/app/design-system-scan.test.ts` passes; `npm test` passes
- [ ] `npm run build` passes
- [ ] Manual checks M1–M13 either run (results in Notes) or listed for the PR
- [ ] One commit on the feature branch: `T05: Wire pop-ups into SwipeDeck`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Changing `match-popup.tsx`, `match-queue.ts`, `save-swipe.ts` or the server (go back to T02–T04 if they're wrong: set `blocked` with the reason).
- Results, waiting, polling, `FinishSwiping`, `page.tsx`.
- CLAUDE.md (T06).

## Notes / blocked reason
- Built as designed; only `swipe-deck.tsx` modified and `swipe-privacy.test.ts` created. `swipe-deck-constants.test.ts` passes unedited.
- Small deviations: `sleep` now returns `Promise<void>` (needed to match `saveWithRetry`'s `sleep` type); the unused `SwipeResult` import was dropped. `popupOpen` is a `useCallback` (empty deps) so `commit` can list it as a dependency; the pointer-down guard is `if (busy.current || popupOpen()) return;`. `runAfter` is a `useCallback` on `[router]`; `settle` is inlined in `drain`.
- Verified the new test fails before the change (3 of 6: R8 queue, R9 guard, R9 focus) and passes after.
- `npm run check` (only the 2 pre-existing warnings in `.claude/features/design-system/reference/components/bundle.js`), `npm test` (306 passed), targeted vitest run and `npm run build` all green.
- Manual checks M1–M13 not run (cloud session, no UI): list them in the PR as manual.
