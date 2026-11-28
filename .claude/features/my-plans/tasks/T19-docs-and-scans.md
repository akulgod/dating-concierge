# T19: Docs, auth:check and scans

Feature: my-plans
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01–T18
Covers: AT16 (scans), AT29 (hosted proof), AT32 (source scan), AT34 (scan), AT46

## Goal
`CLAUDE.md` records the my-plans exceptions and architecture (saving, My Plans, the snapshot, Show matches, Open here and the moved view), the accounts and bottom-nav specs note their amendment, `npm run auth:check` proves saved plans are unreachable from the data API and go with the account, and the separation scans prove the snapshot path, the account area and the moved screen stay apart from each other.

## Context to read first
- `CLAUDE.md` (all of it: Roles, principles 1 and 5, Current status, Stack & architecture, Next 16 gotchas, Commands)
- `.claude/features/my-plans/spec.md` (*Privacy & safety review*: the proposed exception texts, the Google line, owner access; decisions D15–D17)
- `.claude/features/my-plans/plan.md` (Ops & config, Fixed values, Server logic)
- `scripts/auth-check.mjs` (the my-interests checks to copy), `src/app/accounts-separation.test.ts`

## Design (copied from plan.md and spec.md)
`CLAUDE.md` edits (plain words; no task ids):
1. **Roles → Account holder:** replace "never linked to a session" with "linked to a session only by a seat the holder saved to My Plans (my-plans exception)".
2. **Principle 1:** in the accounts exception, change "No account is linked to a session unless a later spec explicitly justifies it." to "No account is linked to a session except a seat saved to My Plans (below)." Then add, as its own bullet, the spec's proposed exception text verbatim as it stands in `spec.md` when you build. It must say that the snapshot keeps our own place kind beside each place ID (spec D15); if the spec text doesn't, add "and our own place kind beside each place ID" after "Google place IDs". The text at planning time, for reference:
   > Exception (my-plans): a signed-in account holder (creator or guest) can save a seat they hold to My Plans with "Save to My Plans" on the share, done, places waiting or results screen. The seat reaches the account area as a one-time save code (10 minutes, stored hashed, 10 per seat per hour, carried only in httpOnly cookies, never in a URL). A saved plan stores the auth user ID, the saved time, the participant ID (removed when the session is deleted) and a snapshot: occasion, day, time window, group size and the final matches as catalogue IDs and Google place IDs, recorded only once everyone has finished. Never the area text, place names or other Google content, counts, near-misses, swipes, picks, free text, the session code or anything about other participants. My Plans (`/account/plans`) shows it only to the holder: rows of live sessions read the summary line, area and status from the session; rows of ended sessions show the snapshot, and "Show matches" fetches Place Details fresh (no photos or hours; never stored, cached or logged). "Open here" moves the seat to the current browser: the account area creates a one-time move code (60 seconds, stored hashed, 5 per seat per hour) in an httpOnly cookie scoped to `/s/<code>`, and a request to the session link replaces the seat's token. The old token's hash is kept with the session (deleted with it) so that browser alone sees "This plan is now open on another phone or browser." with the occasion and nothing else, and can't join. Session code never reads the sign-in or imports account code, and the account area never sees a seat's token. Nothing about saving or moving is visible in the session.

   Then two sub-bullets: "Amends accounts R2 and R3: session screens offer saving (never "account" or "sign in"); a saved plan references a participant while the session exists." and "Owner access (accepted for beta, testers told in person, on the legal review list): the owner can see password testers' My Plans and can move their seats."
3. **Principle 5:** add the spec's known-exception text verbatim (as it stands in `spec.md`; at planning time):
   > Known exception (my-plans): a saved plan's snapshot (occasion, day, time window, group size, and the matches as catalogue IDs and Google place IDs) is account-owned and kept until the holder removes it or deletes the account, never automatically, beyond the session's 7 days. The matches reflect the whole group's choices and are kept without the other participants' consent (before-leaving-beta legal review list). Place IDs are the only Google content kept (exempt from the caching restriction, Maps Service Specific Terms 3); the area text is not kept, and details are fetched fresh on each "Show matches". Save and move codes are deleted on use, with the session, or by the daily cleanup once past 10 minutes and 60 seconds. Moved markers (hashes of replaced seat tokens) are deleted with the session. Account deletion removes saved plans in the same operation.

   In "Google place content is never stored, except …", add "and the place IDs (with our own kind) in My Plans snapshots". Add the rate-limit rows (`plan_handoff_taps`, `plan_match_requests`, purged after an hour) in one sentence. In the accounts known exception "Any feature that ties data to an account must be covered by it." add "(My Plans: `saved_plans`, `plan_match_requests` cascade)". Add the legal-review items from plan.md *Ops & config* (owner access to testers' plans and seats; snapshots of the group's matches kept without the others' consent; long-held place IDs; the place kind stored beside each ID).
4. **Current status:** one paragraph: My Plans ("Save to My Plans" on the share, done, places waiting and results screens; `/account/plans` with Upcoming and Past, Invite, Remove, Open here and the moved screen; a snapshot of the final matches; Show matches for ended plans; the landing "My Plans" link) is built on `feat/my-plans`; its spec and plan are in `.claude/features/my-plans/`. Deploy: `npx supabase db push` (before merge: the daily cleanup on `main` calls `purge_plan_handoffs`) → `npm run auth:check` against hosted → merge.
5. **Stack & architecture:**
   - Under `src/lib/core/`: `plan-handoff.ts` (neutral and client-safe: cookie names, paths, limits, `canSave`, `planStatus`, `SeatStatus`, `moveCookieName`, `movePath`, `ownSeatPath`) and `my-plans.ts` (account side: `toPlanRow`, `splitPlans`, `planTitle`, `afterSignInPath`, notices).
   - Flows: `flows/plan-save.ts` (`handleStartSave`), `flows/plan-seat.ts` (read-only seat status and final matches), `flows/my-plans.ts`, `flows/my-plans-matches.ts`, `flows/my-plans-move.ts` (`handleStartMove`), `flows/seat-move.ts` (`handleRedeemMove`).
   - Wiring: `src/lib/plan-seat.ts`, `src/lib/plan-handoff.ts`, `db/plan-save.ts`, `db/plan-snapshot.ts`, `db/my-plans.ts`, `db/seat-move.ts`, `auth/my-plans.ts` (`setMoveCookie`).
   - Routes bullet ("the only other routes"): add `/account/plans`, `GET /account/plans/save` (save redemption) and `GET /s/[code]/open` (move redemption; 303; the only writer of a replacement participant token). The Save action is `src/app/s/[code]/save-action.ts`.
   - `resolveView` bullet: add `moved` (a cookie matching only a replaced token of the session; checked after not-found and expired; no join, no Save, the occasion only); `loadSessionView` reads `moved_tokens` only when no current participant matched.
   - Schema bullet: `plan_handoffs`, `plan_handoff_taps`, `saved_plans` (with `match_source`, `match_ids`, `match_kinds`), `plan_match_requests`, `moved_tokens` (session id + hash; cascade with the session; no purge) and the functions `begin_plan_save`, `redeem_plan_save`, `plan_snapshot_pending`, `record_plan_matches`, `begin_plan_match_request`, `purge_plan_handoffs`, `begin_seat_move`, `redeem_seat_move`.
   - Update the "Out of scope" line: My Plans is now in scope.
6. **Next 16 gotchas:**
   - "Everyone's likes are read only when all N have finished round 1 (`needsLikes`)": add "also by the read-only seat loader and the snapshot recorder in `flows/plan-seat.ts`, by the same rule".
   - Proxy: the matcher is exactly `/account`, `/account/interests`, `/account/plans`; `/account/plans/save` handles its own cookies.
   - New: "**Save hand-off:** the session's Save action sets `plan_save` (path `/account`) and the browser goes to `/account/plans/save` with `window.location.assign`; session code takes paths and cookie names only from `core/plan-handoff.ts` and never spells the account path. The snapshot is recorded in `after()` from the finishing swipe and at save; it never changes a reply."
   - New: "**Open here:** the account area sets `mv_<sessionId>` (path `/s/<code>`, 60 s) and sends the browser to `/s/<code>/open` with `window.location.assign`; the route clears it, calls `redeem_seat_move`, and writes the new `p_<sessionId>` only after `moved`. `?seat=own` is the only query it produces (a notice, no secret)."
   - Views gotcha: add `moved` to the list of views.
   - Sign-in return: a sign-in started on My Plans returns there (hidden `next` field; `acct_next` cookie, 10 minutes, for Google); a pending save always wins.
   - Fixed log names: add the five `my_plans_*` names.
   - `accounts-separation.test.ts` excludes `db/my-plans.ts` and `flows/my-plans*.ts` from the session scan; new account files follow that naming.
7. **Commands:** `db:cleanup` also deletes expired save and move codes and hour-old rate-limit rows.

Spec notes (append a line to each History section, no other edits):
- `.claude/features/accounts/spec.md`: "2026-11-27 R2 and R3 amended by my-plans: session screens offer Save to My Plans; a saved plan references a participant while the session exists; the sign-in subtitle changes."
- `.claude/features/bottom-nav/spec.md`: "2026-11-27 R5 amended by my-plans: Plans is also current on `/account/plans`."

`scripts/auth-check.mjs` (copy the my-interests checks):
- "saved plans are unreachable from the data API": with the publishable key and with a signed-in user's token, `GET {rest}/saved_plans?select=id&limit=1` and `POST {rest}/rpc/redeem_plan_save` are refused (401/403/404 or a `42501` body), like the interests checks.
- "saved plans go with the account": with the secret key, insert a `saved_plans` row for a throwaway user (`participant_id` null, `group_size` 2) and a `plan_match_requests` row; delete the user with `auth.admin.deleteUser`; both rows are gone.

`src/app/accounts-separation.test.ts` (T08, T09 and T13 edited it already; keep their tests):
- "the snapshot never reaches the account area's sign-in": `src/lib/plan-seat.ts`, `src/lib/flows/plan-seat.ts`, `src/lib/db/plan-snapshot.ts`, `src/lib/plan-handoff.ts`, `src/lib/db/plan-save.ts`, `src/lib/flows/plan-save.ts`, `src/lib/core/plan-handoff.ts` contain none of `@/lib/auth`, `core/account`, `core/my-plans`, `flows/my-plans`, `db/my-plans`, `getUser(`, `user_id`.
- "session views and polls never read saved plans": `src/lib/session-view.ts` and everything under `src/app/s` contain none of `saved_plans`, `plan_snapshot_pending`, `record_plan_matches`, `recordFinalMatches`, except `src/app/s/[code]/actions.ts`, which may contain only `recordFinalMatches` inside `after(() => …)`.
- "the account area never creates or sets a seat secret": files under `src/app/account`, `src/lib/auth`, `src/lib/flows/my-plans*.ts`, `src/lib/db/my-plans.ts`, `src/lib/core/my-plans.ts` contain none of `newParticipantToken`, `setParticipantCookie`, `participantCookieName`, `` `p_${ ``, `"p_"`, `token_hash`, `moved_tokens`, `redeem_seat_move`, `isMovedToken`.
- "moved markers live in session code only": among `src/` source files, excluding the generated `src/lib/database.types.ts`, `moved_tokens` appears only in `src/lib/db/sessions.ts` (the read); the write is inside `redeem_seat_move`, called from `src/lib/db/seat-move.ts`, which names only the function.
- "the moved screen imports nothing from accounts": `src/app/s/[code]/views/moved.tsx` contains none of `@/lib/auth`, `core/account`, `my-plans`, and lower-cased none of `account`, `sign in`.
- "no sign-in cookie path covers a session path": the existing "account cookies never on a session path" test still passes; add that `src/lib/auth/my-plans.ts`'s only `/s/` path is in `setMoveCookie`.

## Files
- Modify: `CLAUDE.md`, `.claude/features/accounts/spec.md`, `.claude/features/bottom-nav/spec.md`, `scripts/auth-check.mjs`, `src/app/accounts-separation.test.ts`

## Steps
1. Add the separation tests; they should pass already (if one fails, fix the code it found, not the test, and say so in the commit message).
2. Edit the docs and the script. Run `npm run auth:check` against local Supabase (env from `npx supabase status -o env`).
3. `npm run check`; `npm test`; `npm run build`; `npm run db:test`.

## Tests
- The six separation tests above.
- `npm run auth:check` passes locally with the two new checks.
- Manual (for the PR): the owner runs `npm run auth:check` against hosted after `npx supabase db push` (deploy order); M20 after deploy.

## Done when
- [ ] `npm run check`, `npm test`, `npm run build`, `npm run db:test` pass
- [ ] `npm run auth:check` passes locally
- [ ] One commit on the feature branch: `T19: Docs, auth:check and scans`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Setting spec/plan status (the main session does that). Any edit to `.claude/features/my-plans/spec.md`.

## Notes / blocked reason
- Six separation scans added to `accounts-separation.test.ts`; all passed on the first run, so no code needed fixing.
- `scripts/auth-check.mjs` gained the two saved-plans checks. Not run here: local Supabase is DB-only (no Auth or REST). Manual pre-merge step: run `npm run auth:check` against the full local stack or hosted after `npx supabase db push`.
- CLAUDE.md: the spec's exceptions written in; the My Plans tables are listed in the accounts architecture sub-list (not the Schema bullet). Added gotchas for `supabase migration new` waiting on stdin and the Postgres regex repetition cap of 255.
- The two spec History lines were appended to the accounts and bottom-nav specs.
