# T06: Swipe deck UI + recordSwipe + finish

Feature: core-loop
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T04, T05
Covers: AT6, AT9, AT10, AT11 (AT6/AT9/AT10 also manual), R8, R9, R10

## Goal
A participant on the `swipe` view sees their next card (emoji on a category gradient, title, category, blurb) and can like or pass it by dragging right/left, with ♥/✕ buttons, or with the arrow keys. Each swipe is saved on the server as it happens. After the last card, the participant is marked finished and the page moves on to the `waiting` view (still a placeholder until T07).

## Context to read first
- `CLAUDE.md`, especially "Next 16 gotchas": cookie path `/s/<code>`, views in their own files, pages hidden by `<Activity>`
- `.claude/features/core-loop/spec.md`: R6, R8, R9, R10, AT6, AT9, AT10, AT11
- `.claude/features/core-loop/plan.md`: "Core logic", including the **"Finished" is `finished_at` alone** paragraph; "UI"; D4
- `src/lib/core/view.ts`, `src/lib/core/deck.ts`, `src/lib/session-view.ts`, `src/lib/db/sessions.ts`, `src/lib/participant.ts`
- `src/app/s/[code]/actions.ts` (`joinSession`: Zod + `loadSessionView` gate pattern), `src/app/s/[code]/page.tsx`, `src/app/s/[code]/views/*`
- `supabase/migrations/20261112085556_core_loop_schema.sql` (swipes PK `(participant_id, activity_id)`; categories), `20261112085559_seed_activities.sql`
- Next docs on Server Functions called from Client Components and `useRouter().refresh()` (`node_modules/next/dist/docs/01-app/`)

## Design (decided; don't change)
1. **Core (`src/lib/core/swipe.ts`, pure):**
   - `checkSwipe(caller: { finishedAt: Date | null }, deck: readonly string[], activityId: string): "ok" | "finished" | "not_in_deck"` (R10, AT11). `finished` wins over `not_in_deck`.
   - `isComplete(deck, swipedIds): boolean`, which is `nextCardIndex(deck, swipedIds) === deck.length`.
2. **Input schema:** `src/lib/core/swipe-input.ts` exports `SwipeInputSchema = z.object({ code: z.string().refine(isValidCode), activityId: z.uuid(), liked: z.boolean() })`. Put it in a separate module because a `"use server"` file may only export async functions. Check the Zod 4 API in `node_modules/zod` if unsure (`z.uuid()` vs `z.string().uuid()`).
3. **DB (new file `src/lib/db/swipes.ts`, `import "server-only"`):**
   - `insertSwipe(participantId, activityId, liked)`: upsert with `onConflict: "participant_id,activity_id", ignoreDuplicates: true`. The first answer for a card wins, so retries are idempotent.
   - `markFinished(participantId)`: `update participants set finished_at = now() where id = $1 and finished_at is null`. Use `new Date().toISOString()` from the server; that's fine.
   - `getDeckActivities(ids: string[])`: select `id, title, category, emoji, blurb` where `id in ids`, returned **in the order of `ids`** (reorder in JS).
   - Reuse `getSwipedActivityIds` from `src/lib/db/sessions.ts`; don't move it.
4. **Server Actions (add to `src/app/s/[code]/actions.ts`):**
   - `recordSwipe(input: unknown): Promise<SwipeResult>`, where `type SwipeResult = { ok: true; finished: boolean } | { ok: false; reason: "invalid" | "not_allowed" | "finished" | "not_in_deck" }`. Define the type in `swipe-input.ts` too.
     1. Parse with `SwipeInputSchema`. If that fails, return `invalid`.
     2. `state = await loadSessionView(code, { skipShare: true })`. `skipShare` is true so a creator's first swipe from the share screen counts. If `state.view !== "swipe"`, return `not_allowed`. This one gate covers not a participant, expired, and already finished.
     3. `checkSwipe(state.caller, state.session.deck, activityId)`. If it isn't `ok`, return that reason.
     4. `insertSwipe`, then `getSwipedActivityIds(caller.id)`. If `isComplete`, `markFinished`. Return `{ ok: true, finished }`.
   - `finishSwiping(code: unknown): Promise<SwipeResult>`. This is the repair path from plan.md: if the view is `swipe` and the caller's swipes are already complete but `finished_at` is null, `markFinished` and return `{ ok: true, finished: true }`. Otherwise return `not_allowed`.
   - Neither action ever returns the other person's data.
5. **Swipe view** (`views/swipe.tsx`, a server component): it receives `{ code, cards, total, startIndex }`. `cards` are the remaining deck activities from `cardIndex` on (`getDeckActivities(deck.slice(cardIndex))`), loaded in `page.tsx` only in the `swipe` case. It renders `<SwipeDeck>`. If no cards remain (`cardIndex === deck.length`), render `<FinishSwiping code>`: a small client component that calls `finishSwiping` once on mount, shows "Wrapping up…", then calls `router.refresh()`.
6. **`SwipeDeck`** (`views/swipe-deck.tsx`, `"use client"`), with no gesture or animation library (D4):
   - Show the top card plus a hint of the next one underneath. Show progress as "`n` of `total`".
   - **Drag:** pointer events (`onPointerDown/Move/Up`, `setPointerCapture`, `touch-action: none` on the card). Translate X with a slight rotation. Show a "YES"/"NOPE" overlay whose opacity follows the drag. Past ±100px, or a fast flick, the card flies off (CSS transition) and the swipe is recorded. Otherwise it snaps back.
   - **Buttons:** ✕ (pass) and ♥ (like), at least 64px, with `aria-label` "Pass" and "Like". **Keyboard:** ArrowLeft = pass, ArrowRight = like.
   - **Optimistic:** advance to the next card immediately. Send swipes through a **sequential queue** (one `recordSwipe` at a time, in order), so the last call is the one that finishes. On a thrown or network error, retry with backoff (0.5 s, 1 s, 2 s). After that, show "Couldn't save your last swipe" with a **Retry** button.
   - If a result is `{ ok: false, reason: "not_allowed" | "finished" }`, call `router.refresh()`; the server shows the right view. For `invalid` / `not_in_deck` (shouldn't happen), log it and continue.
   - When the queue has drained and the last result had `finished: true`, show a brief "All done!" state and call `router.refresh()` (the page then shows `waiting`).
   - Ignore input while a card is flying off (no double swipes). Respect `prefers-reduced-motion` (skip the fly-off animation).
7. **Card** (`views/activity-card.tsx`): emoji, large, on a gradient chosen by category. Use a local map in this file: food-drink orange→pink, entertainment violet→fuchsia, active lime→emerald, outdoors sky→teal, culture indigo→sky, chill amber→rose. Show the title (bold), the category as a small pill (human label: "Food & drink", "Entertainment", "Active", "Outdoors", "Culture", "Chill") and the blurb. Use a roughly 3:4 card that fits a 390×844 phone above the buttons.
8. `page.tsx`: only the `swipe` case changes (load the cards, pass props). Keep `?swipe=1` handling as is.

## Files
- Create: `src/lib/core/swipe.ts`, `src/lib/core/swipe.test.ts`, `src/lib/core/swipe-input.ts`, `src/lib/db/swipes.ts`, `src/app/s/[code]/views/swipe-deck.tsx`, `src/app/s/[code]/views/activity-card.tsx`, `src/app/s/[code]/views/finish-swiping.tsx`
- Modify: `src/app/s/[code]/actions.ts`, `src/app/s/[code]/views/swipe.tsx`, `src/app/s/[code]/page.tsx`

## Tests
- `swipe.test.ts`:
  - `checkSwipe`: ok for an unswiped deck card; `finished` when `finishedAt` is set, even for a deck card (AT11); `not_in_deck` for an id outside the deck; `finished` wins over `not_in_deck`.
  - `isComplete`: false at 24/25; true at 25/25 in any order; ids outside the deck don't count.
  - Show at least one of these fails if the finished check is removed.
- `swipe-input.ts` (test in `swipe.test.ts` or its own file): rejects a bad code, a non-uuid activityId, a non-boolean liked, and extra types (e.g. `liked: "true"`).
- Manual, for the main session with Playwright; list them in Notes:
  - AT9: drag right, ♥ and ArrowRight record a like; the left versions record a pass.
  - AT10/AT6: reload after card 5 → card 6.
  - Finishing all 25 → waiting placeholder.
  - AT11: after finishing, a direct `recordSwipe` call is rejected.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] One commit on `feat/core-loop`: `T06: Swipe deck UI + recordSwipe + finish`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Waiting/polling, results, `computeResults`, "Swipe again", `db:cleanup` (T07). The waiting placeholder stays.
- Undo or editing swipes (spec: out of scope).
- Any migration, new dependency or env var; changes to `resolveView` or the cookie.
- Live "It's a match!" (later milestone).

## Notes / blocked reason
Implemented as designed; no deviations, no files outside the list.
- Mutation check: removing the `finished` line in `checkSwipe` fails 2 tests (AT11, finished-wins).
- Swipe card marks `data-testid="swipe-card"`; buttons are `aria-label` Pass / Like.
- Cards advance after a 220 ms fly-off (instant with prefers-reduced-motion); the save is enqueued immediately.
- Manual checks NOT run (need Playwright, for the main session): AT9 (drag/button/key, both directions record like/pass); AT10/AT6 (reload after card 5 shows card 6); finishing all 25 reaches the waiting placeholder; AT11 direct `recordSwipe` after finishing returns `finished`/`not_allowed`; retry UI on network failure; reduced-motion; 390x844 layout.
