# T14: Docs, auth:check and scans (PR 1)

Feature: my-plans
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01–T13
Covers: AT16 (scan), AT29 (hosted proof), AT32 (source scan), AT34 (scan)

## Goal
`CLAUDE.md` records the my-plans exceptions and architecture for PR 1, the accounts and bottom-nav specs note their amendment, `npm run auth:check` proves saved plans are unreachable from the data API and go with the account, and the separation scans cover the snapshot path.

## Context to read first
- `CLAUDE.md` (all of it: Roles, principles 1 and 5, Current status, Stack & architecture, Next 16 gotchas, Commands)
- `.claude/features/my-plans/spec.md` (*Privacy & safety review*: the two proposed exception texts, the Google line, owner access)
- `.claude/features/my-plans/plan.md` (Ops & config, Fixed values)
- `scripts/auth-check.mjs` (the my-interests checks to copy), `src/app/accounts-separation.test.ts`

## Design (copied from plan.md and spec.md)
`CLAUDE.md` edits (plain words; no task ids):
1. **Roles → Account holder:** replace "never linked to a session" with "linked to a session only by a seat the holder saved to My Plans (my-plans exception)".
2. **Principle 1:** in the accounts exception, change "No account is linked to a session unless a later spec explicitly justifies it." to "No account is linked to a session except a seat saved to My Plans (below)." Then add, as its own bullet, the spec's proposed text verbatim:
   > Exception (my-plans): a signed-in account holder (creator or guest) can save a seat they hold to My Plans with "Save to My Plans" on the share, done, places waiting or results screen. The seat reaches the account area as a one-time save code (10 minutes, stored hashed, 10 per seat per hour, carried only in httpOnly cookies, never in a URL). A saved plan stores the auth user ID, the saved time, the participant ID (removed when the session is deleted) and a snapshot: occasion, day, time window, group size and the final matches as catalogue IDs and Google place IDs, recorded only once everyone has finished. Never the area text, place names or other Google content, counts, near-misses, swipes, picks, free text, the session code or anything about other participants. My Plans (`/account/plans`) shows it only to the holder: rows of live sessions read the summary line, area and status from the session; rows of ended sessions show the snapshot, and "Show matches" fetches Place Details fresh (no photos or hours; never stored, cached or logged). "Open here" moves the seat to the current browser: the account area creates a one-time move code (60 seconds, stored hashed, 5 per seat per hour) in an httpOnly cookie scoped to `/s/<code>`, and a request to the session link replaces the seat's token. The old token's hash is kept with the session (deleted with it) so that browser alone sees "This plan is now open on another phone or browser." with the occasion and nothing else, and can't join. Session code never reads the sign-in or imports account code, and the account area never sees a seat's token. Nothing about saving or moving is visible in the session.

   Then two sub-bullets: "Amends accounts R2 and R3: session screens offer saving (never "account" or "sign in"); a saved plan references a participant while the session exists." and "Owner access (accepted for beta, testers told in person, on the legal review list): the owner can see password testers' My Plans and can move their seats." If the user chose to store place kinds (plan Q2), append to the exception: "and our own place kind beside each place ID".
   Mark the "Open here" sentences "(PR 2)" until T20 removes the mark.
3. **Principle 5:** add the spec's known-exception text verbatim:
   > Known exception (my-plans): a saved plan's snapshot (occasion, day, time window, group size, and the matches as catalogue IDs and Google place IDs) is account-owned and kept until the holder removes it or deletes the account, never automatically, beyond the session's 7 days. The matches reflect the whole group's choices and are kept without the other participants' consent (before-leaving-beta legal review list). Place IDs are the only Google content kept (exempt from the caching restriction, Maps Service Specific Terms 3); the area text is not kept, and details are fetched fresh on each "Show matches". Save and move codes are deleted on use, with the session, or by the daily cleanup once past 10 minutes and 60 seconds. Moved markers (hashes of replaced seat tokens) are deleted with the session. Account deletion removes saved plans in the same operation.

   In "Google place content is never stored, except …", add "and the place IDs in My Plans snapshots". Add the rate-limit rows (`plan_handoff_taps`, `plan_match_requests`, purged after an hour) in one sentence. In the accounts known exception "Any feature that ties data to an account must be covered by it." add "(My Plans: `saved_plans`, `plan_match_requests` cascade)". Add the legal-review items from plan.md *Ops & config*.
4. **Current status:** a paragraph: My Plans PR 1 (save, list, Invite, Remove, snapshot, Show matches, landing link) built on `feat/my-plans`; spec and plan in `.claude/features/my-plans/`; PR 2 (Open here, moved screen) on `feat/my-plans-move`. Deploy: `npx supabase db push` → `npm run auth:check` against hosted → merge.
5. **Stack & architecture:** list `core/plan-handoff.ts` (neutral: cookie names, paths, limits, `canSave`, `planStatus`, `SeatStatus`) and `core/my-plans.ts` (account side) under `src/lib/core/`; `flows/plan-save.ts`, `flows/plan-seat.ts` (read-only seat status and final matches), `flows/my-plans.ts`, `flows/my-plans-matches.ts`; `src/lib/plan-seat.ts`, `src/lib/plan-handoff.ts`, `db/plan-save.ts`, `db/plan-snapshot.ts`, `db/my-plans.ts`, `auth/my-plans.ts`; routes `/account/plans`, `GET /account/plans/save`; the Save action `src/app/s/[code]/save-action.ts`; the schema (`plan_handoffs`, `plan_handoff_taps`, `saved_plans`, `plan_match_requests` and their functions); `db:cleanup` purges hand-offs. Update the Routes bullet ("the only other routes") and the "Out of scope" line (My Plans is now in scope).
6. **Next 16 gotchas:**
   - "Everyone's likes are read only when all N have finished round 1 (`needsLikes`)": add "also by the read-only seat loader and the snapshot recorder in `flows/plan-seat.ts`, by the same rule".
   - Proxy: matcher is exactly `/account`, `/account/interests`, `/account/plans`; `/account/plans/save` handles its own cookies.
   - New: "**Save hand-off:** the session's Save action sets `plan_save` (path `/account`) and the browser goes to `/account/plans/save` with `window.location.assign`; session code takes paths and cookie names only from `core/plan-handoff.ts` and never spells the account path. The snapshot is recorded in `after()` from the finishing swipe and at save; it never changes a reply."
   - Fixed log names: add the five `my_plans_*` names.
   - `accounts-separation.test.ts` excludes `db/my-plans.ts` and `flows/my-plans*.ts` from the session scan; new account files follow that naming.
7. **Commands:** `db:cleanup` also deletes expired save/move codes and hour-old rate-limit rows.

Spec notes (append a line to each History section, no other edits):
- `.claude/features/accounts/spec.md`: "2026-11-27 R2 and R3 amended by my-plans: session screens offer Save to My Plans; a saved plan references a participant while the session exists."
- `.claude/features/bottom-nav/spec.md`: "2026-11-27 R5 amended by my-plans: Plans is also current on `/account/plans`."

`scripts/auth-check.mjs` (copy the my-interests checks):
- "saved plans are unreachable from the data API": with the publishable key and with a signed-in user's token, `GET {rest}/saved_plans?select=id&limit=1` and `POST {rest}/rpc/redeem_plan_save` are refused (401/403/404 or a `42501` body), like the interests checks.
- "saved plans go with the account": with the secret key, insert a `saved_plans` row for a throwaway user (`participant_id` null, `group_size` 2) and a `plan_match_requests` row; delete the user with `auth.admin.deleteUser`; both rows are gone.

`src/app/accounts-separation.test.ts`:
- "the snapshot never reaches the account area's sign-in": `src/lib/plan-seat.ts`, `src/lib/flows/plan-seat.ts`, `src/lib/db/plan-snapshot.ts`, `src/lib/plan-handoff.ts`, `src/lib/db/plan-save.ts`, `src/lib/flows/plan-save.ts`, `src/lib/core/plan-handoff.ts` contain none of `@/lib/auth`, `core/account`, `core/my-plans`, `flows/my-plans`, `db/my-plans`, `getUser(`, `user_id`.
- "session views and polls never read saved plans": `src/lib/session-view.ts` and everything under `src/app/s` contain none of `saved_plans`, `plan_snapshot_pending`, `record_plan_matches`, `recordFinalMatches` — except `src/app/s/[code]/actions.ts`, which may contain only `recordFinalMatches` inside `after(() => …)`.

## Files
- Modify: `CLAUDE.md`, `.claude/features/accounts/spec.md`, `.claude/features/bottom-nav/spec.md`, `scripts/auth-check.mjs`, `src/app/accounts-separation.test.ts`

## Steps
1. Add the separation tests; they should pass already (if one fails, fix the code it found, not the test, and say so).
2. Edit the docs and the script. Run `npm run auth:check` against local Supabase (env from `npx supabase status -o env`).
3. `npm run check`; `npm test`; `npm run build`; `npm run db:test`.

## Tests
- The two separation tests above.
- `npm run auth:check` passes locally with the two new checks.
- Manual (for the PR): the owner runs `npm run auth:check` against hosted after `npx supabase db push` (deploy order); M20 after deploy.

## Done when
- [ ] `npm run check`, `npm test`, `npm run build`, `npm run db:test` pass
- [ ] `npm run auth:check` passes locally
- [ ] One commit on the feature branch: `T14: Docs, auth:check and scans (PR 1)`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- PR 2 docs (T20). Setting spec/plan status (the main session does that).

## Notes / blocked reason
