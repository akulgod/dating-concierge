# T20: Docs and scans (PR 2)

Feature: my-plans (PR 2, branch `feat/my-plans-move`)
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T15–T19
Covers: AT16, AT46

## Goal
`CLAUDE.md` records Open here and the moved view, and the separation scans prove the account area never touches a seat secret or a moved marker and the moved screen knows nothing about accounts.

## Context to read first
- `CLAUDE.md` (the my-plans text added in T14), `.claude/features/my-plans/plan.md`
- `src/app/accounts-separation.test.ts`

## Design (copied from plan.md)
`CLAUDE.md`:
- Remove the "(PR 2)" marks T14 put on the Open-here sentences of the my-plans exception.
- `resolveView` bullet and the views gotcha: add `moved` (a cookie matching only a replaced secret of the session; after not-found and expired; no join, no Save, the occasion only) and that `loadSessionView` reads `moved_tokens` only when no current participant matched.
- Schema bullet: `moved_tokens` (session id + hash; cascade with the session; no purge), `begin_seat_move`, `redeem_seat_move`.
- Routes bullet: `GET /s/[code]/open` (move redemption; 303; the only writer of a replacement participant token).
- New gotcha "**Open here:** the account area sets `mv_<sessionId>` (path `/s/<code>`, 60 s) and sends the browser to `/s/<code>/open` with `window.location.assign`; the route clears it, calls `redeem_seat_move`, and writes the new `p_<sessionId>` only after `moved`. `?seat=own` is the only query it produces (a notice, no secret)."
- Current status: PR 2 built on `feat/my-plans-move`, deploy `npx supabase db push` → merge.

`src/app/accounts-separation.test.ts`:
- "the account area never creates or sets a seat secret": files under `src/app/account`, `src/lib/auth`, `src/lib/flows/my-plans*.ts`, `src/lib/db/my-plans.ts`, `src/lib/core/my-plans.ts` contain none of `newParticipantToken`, `setParticipantCookie`, `participantCookieName`, `` `p_${ `` , `"p_"`, `token_hash`, `moved_tokens`, `redeem_seat_move`, `isMovedToken`.
- "moved markers live in session code only": among `src/` source files, excluding the generated `src/lib/database.types.ts`, `moved_tokens` appears only in `src/lib/db/sessions.ts` (the read); the write is inside `redeem_seat_move`, called from `src/lib/db/seat-move.ts`, which names only the function.
- "the moved screen imports nothing from accounts": `src/app/s/[code]/views/moved.tsx` contains none of `@/lib/auth`, `core/account`, `my-plans`, and lower-cased none of `account`, `sign in`.
- "no sign-in cookie path covers a session path": the existing "account cookies never on a session path" test still passes; add that `src/lib/auth/my-plans.ts`'s only `/s/` path is in `setMoveCookie`.

## Files
- Modify: `CLAUDE.md`, `src/app/accounts-separation.test.ts`

## Steps
1. Add the scans; they should pass (if not, fix the code they found and say so).
2. Edit `CLAUDE.md`.
3. `npm run check`; `npm test`; `npm run build`; `npm run db:test`.

## Tests
- The four scans above.

## Done when
- [ ] `npm run check`, `npm test`, `npm run build`, `npm run db:test` pass
- [ ] One commit on the feature branch: `T20: Docs and scans (PR 2)`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Setting spec/plan status (the main session does that).

## Notes / blocked reason
