# T05: Landing + createSession + share screen

Feature: core-loop
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T04
Covers: AT1, AT2 (manual), R1, R2, R7 (deck snapshot at creation)

## Goal
A visitor taps **Start** on `/`, becomes the creator of a new session, and lands on `/s/<code>`, which shows the share screen: the link, **Copy link**, **Share** (where the native share sheet exists) and **Start swiping**.

## Context to read first
- `CLAUDE.md` (especially "Next 16 gotchas" and "Privacy & safety principles")
- `.claude/features/core-loop/spec.md`: R1, R2, R7, AT1, AT2, "Proposed copy"
- `.claude/features/core-loop/plan.md`: "Server logic" and "UI"
- `src/lib/core/view.ts` + `view.test.ts` (you add one input), `src/lib/core/code.ts` (`generateCode`)
- `src/lib/session-view.ts`, `src/lib/participant.ts`, `src/lib/db/client.ts`, `src/lib/db/sessions.ts`
- `src/app/s/[code]/actions.ts` (`joinSession`: copy its cookie/redirect pattern), `src/app/s/[code]/page.tsx`, `src/app/s/[code]/views/*`
- `supabase/migrations/20261112085556_core_loop_schema.sql` (constraint names: `sessions_code_key`, `participants_session_id_role_key`)
- Next docs as needed: `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/` (`cookies`, `redirect`), the `useActionState`/forms guide under `01-getting-started`, and the `searchParams` page prop

## Design (decided; don't change)
1. **Deck rule (core):** `src/lib/core/deck.ts` gets `buildDeck(activities: readonly { id: string; position: number; active: boolean }[]): string[]`, which returns the ids of the active activities sorted by `position` ascending. Pure, no DB. (R7, A1)
2. **DB (new file, to avoid conflicts with T06):** `src/lib/db/create-session.ts` (`import "server-only"`):
   - `listActivitiesForDeck()` selects `id, position, active` from `activities`.
   - `insertSession(code, deck): Promise<{ id: string } | "code_taken">` returns `"code_taken"` only on a 23505 whose message mentions `sessions_code_key`, and throws on any other error.
   - `insertCreator(sessionId, tokenHash): Promise<void>`
   - `deleteSession(sessionId)` is a best-effort cleanup if `insertCreator` fails.
3. **Server Action `createSession`** in `src/app/actions.ts` (`"use server"`). It has no user input, so there's nothing for Zod to validate: say so in a comment. It's used via `useActionState`, so its signature is `(prev: CreateState, formData: FormData) => Promise<CreateState>` with `type CreateState = { error: string | null }`; ignore the arguments.
   1. `deck = buildDeck(await listActivitiesForDeck())`. If it's empty, return `{ error }`.
   2. Up to 3 attempts: `insertSession(generateCode(), deck)`. Retry only on `"code_taken"`.
   3. `{ token, tokenHash } = newParticipantToken()`, then `insertCreator(session.id, tokenHash)`. If that throws, `deleteSession` and return `{ error }`.
   4. `setParticipantCookie(session.id, token)`, then `redirect("/s/" + code)`. Call `redirect` outside any try/catch.
   5. On any DB error, return `{ error: "Something went wrong. Try again?" }` (log the error server-side with `console.error`; it contains no personal data).
4. **Leaving the share screen ("Start swiping"):** `resolveView` gets a new input `skipShare: boolean`. The rule becomes: creator, no guest, 0 swipes **and `!skipShare`** → `share`, otherwise as before. The page sets `skipShare` from the search param `?swipe=1` (pass it through `loadSessionView(code, { skipShare })`; `joinSession` passes `false`). It only ever turns `share` into `swipe`, for that creator: it has no effect on visitors, guests, expired or not-found. Read `searchParams` inside the existing `<Suspense>` component, like `params`. Reopening the plain link with 0 swipes shows `share` again, which is intended.
5. **Landing `/`** (`src/app/page.tsx`, plus a client component for the form, e.g. `src/app/start-button.tsx`): heading "Can't decide what to do?", subline "Swipe it out.", and a **Start** button (`<form action={formAction}>`, `useActionState(createSession, { error: null })`). Show the pending state on the button (e.g. "Starting…", disabled) and the error text under it if there is one. Reuse `PrimaryButton` from `src/app/s/[code]/views/ui.tsx` (move nothing; import it).
6. **Share view** (`src/app/s/[code]/views/share.tsx`, replacing the placeholder, plus a client component `share-controls.tsx` in the same folder):
   - Copy: "Send this to the person you're deciding with."
   - The link is built **in the browser** from `window.location.origin + "/s/" + code`, so it's right on localhost, previews and production with no env var. Render it after mount (avoid a hydration mismatch, e.g. `useSyncExternalStore` or a mounted flag), in a readable, selectable box.
   - **Copy link**: `navigator.clipboard.writeText(url)`, then show "Copied!" for about 2 s. If the clipboard API fails, leave the text selectable and show "Couldn't copy; select the link instead."
   - **Share**: render only when `navigator.share` exists (check after mount): `navigator.share({ title: "Swipe it out", text: "Help me decide what we should do", url })`. Ignore an `AbortError` (the user closed the sheet).
   - **Start swiping**: a link to `/s/<code>?swipe=1` (a primary-styled `next/link`; `PrimaryLink` is fine).
   - `ShareView` takes `{ code }`; `page.tsx` passes it. Touch `page.tsx` only for that and for `skipShare`.
7. Playful, mobile-first, consistent with the existing screens (emoji, gradient primary button, `max-w-sm` column). No new dependencies.

## Files
- Create: `src/lib/db/create-session.ts`, `src/app/actions.ts`, `src/app/start-button.tsx` (or similar), `src/app/s/[code]/views/share-controls.tsx`
- Modify: `src/lib/core/deck.ts`, `src/lib/core/deck.test.ts`, `src/lib/core/view.ts`, `src/lib/core/view.test.ts`, `src/lib/session-view.ts`, `src/app/s/[code]/actions.ts` (pass `skipShare: false`), `src/app/s/[code]/page.tsx`, `src/app/s/[code]/views/share.tsx`, `src/app/page.tsx`

## Tests
- `deck.test.ts`: `buildDeck` drops inactive rows, sorts by position whatever the input order, and returns ids only (R7).
- `view.test.ts`:
  - creator, no guest, 0 swipes, `skipShare: true` → `swipe`;
  - `skipShare: true` changes nothing for a visitor (join/full), a guest, a finished creator (waiting), expired or not_found;
  - the existing share test still passes with `skipShare: false`.
  - Update every existing call to pass `skipShare: false` through the `view()` helper default.
- Manual (list in Notes; the main session runs them with Playwright):
  - AT1: Start → share screen with a link and "Start swiping", no sign-up;
  - AT2: Copy shows "Copied!";
  - Start swiping → the swipe placeholder;
  - a second browser opening the link sees Join.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] One commit on `feat/core-loop`: `T05: Landing + createSession + share screen`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The swipe deck and `recordSwipe` (T06); waiting, results, "Swipe again" and `db:cleanup` (T07).
- Any database migration or RPC: the two inserts plus a best-effort delete are enough for milestone 1.
- `NEXT_PUBLIC_SITE_URL`: don't use it for the share link.
- Changing cookie options, `resolveView` rules other than `skipShare`, or the dead-end/join screens.

## Notes / blocked reason
- Deviations: none from the design. `createSession` wraps the DB work in one try/catch (redirect is outside it) and ignores its args via `void`.
- Only listed files touched.
- Manual checks NOT run (need a browser; for the main session with Playwright): AT1 (Start -> share screen with link + "Start swiping", no sign-up); AT2 (Copy link shows "Copied!" ~2 s; clipboard failure message); Start swiping -> swipe placeholder; second browser opening the link sees Join; Share button appears only where navigator.share exists; no hydration warning on the share screen.
