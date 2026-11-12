# T07: Waiting (polling) + results + Swipe again + db:cleanup

Feature: core-loop
Status: done
Model: sonnet
Depends on: T05, T06
Covers: AT12, AT13, AT14 (end to end), AT15, AT16, AT17, AT18; A3 (cleanup)

## Goal
A finished participant sees a waiting screen. It shows the share link if nobody has joined yet, and turns into results within 5 s of the other person finishing, without a reload. Results list the matches, or, when there are none, unattributed near-misses plus **Swipe again**. `npm run db:cleanup` deletes expired sessions.

## Context to read first
- `CLAUDE.md`, especially "Privacy & safety principles" 2 and 3 and the "Next 16 gotchas" (Activity-hidden pages, cookie path, views in their own files)
- `.claude/features/core-loop/spec.md`: R11–R15, AT12–AT18, A3, "Proposed copy"
- `.claude/features/core-loop/plan.md`: "Core logic" (`computeResults`), "Privacy enforcement" (cleanup SQL), "UI", D3
- `src/lib/session-view.ts`, `src/app/s/[code]/page.tsx`, `src/app/s/[code]/views/*` (especially `share-controls.tsx`, `activity-card.tsx`, `ui.tsx`), `src/app/start-button.tsx`, `src/app/actions.ts`, `src/lib/db/sessions.ts`, `src/lib/db/swipes.ts`
- `node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md` (effects in hidden pages) and the `useRouter().refresh()` reference

## Design (decided; don't change)
1. **Core `src/lib/core/results.ts` (pure):**
   ```ts
   export type Results = { matches: string[]; nearMisses: string[] };
   export function computeResults(deck: readonly string[], likedA: Iterable<string>, likedB: Iterable<string>): Results
   ```
   - `matches`: deck ids liked by both, in deck order.
   - `nearMisses`: deck ids liked by exactly one person, in deck order, **only when `matches` is empty** (otherwise `[]`).
   - Ids not in the deck are ignored.
   - The output never says who liked what. It's symmetric: swapping A and B gives the identical result.
2. **DB `src/lib/db/results.ts` (`import "server-only"`):** `getLikedIds(participantIds: string[]): Promise<Map<string, string[]>>` selects `participant_id, activity_id` from `swipes` where `liked = true` and `participant_id in (...)`, grouped per participant. Call it **only** from the `results` case in `page.tsx`. Its output goes straight into `computeResults`; per-person data never reaches a component.
3. **Loader:** add `participants: ParticipantRow[]` to the non-not_found branch of `SessionView` in `src/lib/session-view.ts`. It's already loaded; just return it. It's server-side only. Never pass it to a client component.
4. **`page.tsx`:** `waiting` and `results` cases only.
   - `waiting`: `<WaitingView code={code} guestJoined={state.participants.some(p => p.role === "guest")} />`
   - `results`: `const liked = await getLikedIds(state.participants.map(p => p.id));` then `computeResults(deck, liked.get(p1.id) ?? [], liked.get(p2.id) ?? [])`. Load cards with `getDeckActivities(matches)` / `getDeckActivities(nearMisses)` (they keep the given order). Render `<ResultsView matches={…} nearMisses={…} />` with `DeckActivity[]` only.
5. **Polling `views/refresh-poller.tsx` (`"use client"`):** `RefreshPoller({ intervalMs = 3000 })` calls `router.refresh()` every `intervalMs` from a `setInterval` in `useEffect`.
   - Skip ticks while `document.visibilityState === "hidden"`, and refresh once immediately on `visibilitychange` back to visible.
   - The effect cleanup clears the interval and removes the listener. That's what stops polling when Next hides the page with `<Activity>`.
   - It renders nothing. (D3: well within R11's 5 s.)
6. **Waiting `views/waiting.tsx`** (replace the placeholder): a ⏳ emoji, "Nice. Waiting for the other person to finish…", and `<RefreshPoller />`.
   - If `!guestJoined`, also show "They haven't joined yet. Send them the link:" and `<ShareControls code={code} showStart={false} />` (AT13).
   - Add the prop `showStart?: boolean` (default `true`) to `ShareControls` to hide its **Start swiping** link; nothing else changes there.
7. **Results `views/results.tsx`** (replace the placeholder), a server component:
   - **matches.length > 0:** a 🎉 emoji, the heading "You both said yes to:", and a list of compact match rows (emoji, title, blurb), each with the category gradient. Export the gradient map or a small `CategoryBadge` from `activity-card.tsx` rather than duplicating it. Below that, a secondary-styled `<StartButton label="Start a new one" />`.
   - **matches.length === 0:** a 🤏 emoji and the heading "No perfect match this time." Then:
     - if there are near-misses: "You were close on these:" and the rows (same component, plus a subtle "one of you liked this" caption on the list, **not** per row and never saying which one);
     - if there are none: "You didn't overlap on anything this time. Fresh deck?" (AT17).
     - Then a **primary** `<StartButton label="Swipe again" />` (R14, R15).
8. **Swipe again = `createSession`** (already exists). Give `StartButton` a `label?: string` prop (default `"Start"`; pending text stays "Starting…") and a `variant?: "primary" | "secondary"` prop. It's posted from `/s/<code>`; the new cookie gets path `/s/<newCode>` and the action redirects there (R15, AT18). No changes to `createSession`.
9. **Cleanup script `scripts/db-cleanup.mjs`** plus the package.json script `"db:cleanup": "node --env-file-if-exists=.env.local scripts/db-cleanup.mjs"`.
   - It uses `@supabase/supabase-js` with `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY`. Exit 1 with a clear message if either is missing.
   - It runs `delete from sessions where expires_at < now() - 1 day` (plan.md "Privacy enforcement"; cascades to participants and swipes): `.from("sessions").delete().lt("expires_at", cutoffIso).select("id")`, where `cutoffIso = new Date(Date.now() - 24*60*60*1000).toISOString()`.
   - Print `Deleted N expired session(s).` No new dependency.
   - Update the `db:cleanup` line in `CLAUDE.md` "Commands" to say it exists (drop "arrives in T07").

## Files
- Create: `src/lib/core/results.ts`, `src/lib/core/results.test.ts`, `src/lib/db/results.ts`, `src/app/s/[code]/views/refresh-poller.tsx`, `scripts/db-cleanup.mjs`
- Modify: `src/lib/session-view.ts`, `src/app/s/[code]/page.tsx`, `src/app/s/[code]/views/waiting.tsx`, `src/app/s/[code]/views/results.tsx`, `src/app/s/[code]/views/share-controls.tsx` (`showStart` only), `src/app/s/[code]/views/activity-card.tsx` (export only), `src/app/start-button.tsx` (`label`, `variant`), `package.json` (script), `CLAUDE.md` (the `db:cleanup` line)

## Tests
Write these first in `src/lib/core/results.test.ts`, watch them fail, then implement. The deck is `d = ["a1", …, "a25"]`, written as positions.

| Test name | Input | Expected | AT |
|---|---|---|---|
| `matches are the shared likes in deck order` | A likes {1,3,5}, B likes {7,5,3} (B's given out of order) | `matches = [a3, a5]`, `nearMisses = []` | AT15 |
| `no matches: near-misses are single likes in deck order` | A likes {2,1}, B likes {3} | `matches = []`, `nearMisses = [a1, a2, a3]` | AT16 |
| `no likes at all: both lists empty` | A {}, B {} | `{ matches: [], nearMisses: [] }` | AT17 |
| `one person liked nothing: everything the other liked is a near-miss` | A {4,9}, B {} | `matches = []`, `nearMisses = [a4, a9]` | AT16 |
| `near-misses are hidden once there is any match` | A {1,2}, B {2,3} | `matches = [a2]`, `nearMisses = []` | R14 |
| `symmetric: swapping A and B gives the same result` | run the AT16 case both ways | deep-equal outputs (nothing reveals who liked what) | R14 |
| `ids outside the deck are ignored` | A {1,"zz"}, B {"zz"} | `matches = []`, `nearMisses = [a1]` | R13 |
| `everyone liked everything` | A = B = all 25 | `matches` = full deck in order | AT15 |

Show that at least the AT16 test fails if the `matches.length === 0` condition is removed.

**Manual (for the PR; the main session runs them with Playwright):**
1. AT13: create a session, Start swiping, swipe all 25 → "Waiting for the other person…" plus the share link and Copy link, with **no** Start swiping.
2. AT12: a guest joins in a second browser and swipes all 25 → the creator's waiting tab switches to results within 5 s with no reload. The guest goes straight to results.
3. AT14: while A is waiting and B is mid-deck, A's page shows the waiting screen, and its HTML contains no activity titles that are only in B's likes.
4. AT15/AT16/AT17: drive likes to produce matches; zero matches with near-misses; zero likes. Check the copy and that rows are in deck order.
5. AT18: on a zero-match result, tap **Swipe again** → a new `/s/<newCode>` share screen as its creator. The old link still shows results to both.
6. Polling stops when hidden: navigate away client-side (e.g. Start a new one → `/`). No more `/s/<code>` refresh requests in the network log after 5 s.
7. Cleanup: insert a session with `created_at = now() - interval '9 days'`, `expires_at = now() - interval '2 days'` → `npm run db:cleanup` prints `Deleted 1 expired session(s).` The row, its participants and swipes are gone, and a fresh session is untouched.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] `npm run db:cleanup` runs against the local database without error
- [ ] One commit on `feat/core-loop`: `T07: Waiting + results + Swipe again + db:cleanup`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Live "It's a match!", realtime, notifications; a scheduled cleanup job (A3: script for milestone 1).
- "Pick one for us", sharing results, or showing a near-miss list when there are matches.
- Changes to `resolveView`, the cookie, `createSession`, `recordSwipe` or the swipe deck.
- Any migration or new dependency.

## Notes / blocked reason
Done. No deviations. results.test.ts was written alongside the implementation (the first run was already green); the mutation check (removing the `matches.length > 0` early return) made 2 tests fail (AT15 shared-likes and "hidden once any match"). The "no matches" AT16 case still passed under that mutation because with zero matches the early return is a no-op; the "near-misses hidden" test is the one that guards the condition.
Near-miss caption reads "One of you liked each of these." (below the list). Manual checks 1-7 not run (cloud session, no browser); only `db:cleanup` was run (deleted 0 on an empty DB).
