# T11: auth:check and CLAUDE.md

Feature: shared-link-profiles
Status: done
Model: sonnet
Depends on: T10
Covers: AT26, AT28 (against a real Supabase project); documentation the spec calls for

## Goal
`npm run auth:check` proves the friend-link tables and functions are unreachable from the data API and go with the account; `CLAUDE.md` records the new privacy exception, retention, legal review items, files, routes, log names, deploy order and gotchas.

## Context to read first
- `CLAUDE.md` (whole file; you are editing it)
- `.claude/features/shared-link-profiles/spec.md` (*Privacy & safety review*: the proposed exception text, the R4 note, the group-profiles R5 to R9 amendment, the legal review additions) and `plan.md` (*Ops & config*, *Decisions & risks*)
- `scripts/auth-check.mjs` (the two "group-profiles …" checks near the end: copy their shape)

## Design (copied from plan.md)
`scripts/auth-check.mjs`, two new checks after the group-profiles ones, same helpers (`createUser`, `signIn`, `admin`, `ok`, `denied`, `created`):
- **"shared-link-profiles friend links are unreachable from the data API"**: with `{ apikey: PUBLISHABLE }` and with a signed-in user's bearer: `GET /rest/v1/profile_links?select=profile_id&limit=1`, `GET /rest/v1/profile_link_taps?select=id&limit=1`, and `POST /rest/v1/rpc/<fn>` for `create_profile_ask` (`{ p_user, p_name: "Sam", p_name_key: "sam", p_code_hash: "0".repeat(64) }`), `check_profile_link` and `save_profile_link` (`{ p_code_hash: "0".repeat(64), p_interests: ["eat"] }`), `remove_profile_link`, `list_account_profiles` (`{ p_user }`) → every status `denied(x) || x === 404`.
- **"shared-link-profiles friend links go with the account"**: with the secret key, create a user; `rpc/create_profile_ask` twice (names `Sam`, `Alex`, two different random 64-hex hashes from `randomBytes(32).toString("hex")`); `rpc/save_profile_link` with Alex's hash and `["eat"]`; capture the two profile ids via `GET /rest/v1/account_profiles?select=id&user_id=eq.<id>`; count `profile_links?select=profile_id&profile_id=in.(<ids>)` and `profile_link_taps?select=id&profile_id=in.(<ids>)` → expect 2 and 1; delete the user via admin; counts of `account_profiles` for the user, links and taps for the ids → all 0. Print nothing but PASS/FAIL (never names, hashes or ids).

`CLAUDE.md` edits (plain words; no spec/plan/task ids inside source, but CLAUDE.md may name specs as it already does):
1. **Roles:** add "- **Friend (link holder):** anyone holding a friend link (`/f/<code>`): sees only the link page, can save or remove that friend's interests, and needs no account or cookie (shared-link-profiles)." Extend the Account holder line: "… and can ask a friend to fill in their own interests through a friend link (shared-link-profiles exception)."
2. **Principle 1:** add the exception, using the spec's proposed text (*Privacy & safety review* item 1) verbatim, as "Exception (shared-link-profiles): …". Add a sub-bullet: "Clarifies accounts R4: a friend link tells its recipient the sender has an account; that's the sender's own disclosure, and the page names no one. Amends group-profiles R5 to R9: the holder can't edit a link-filled profile's interests; waiting asks count toward the 20-friend limit, at most 5 at a time."
3. **Principle 5:** add "Known exception (shared-link-profiles): friend link hashes live at most 30 days (deleted at once on New link, Stop link, Remove my answers or Delete, otherwise by the daily cleanup within a day of expiry); link tap rows an hour; link-filled profiles are account-owned like other profiles (cascade)." and "Before-leaving-beta legal review list, added by shared-link-profiles:" with the spec's four bullets (collecting a non-account holder's interests with on-page notice as the only consent; Remove my answers only while the link works; owner access to password testers' link-filled profiles, friends not told; whether the link page needs the Terms and Privacy pages before reaching non-testers).
4. **Principle 6:** append "Friend links (`/f/<code>`) are the one anonymous route that writes account-owned data: by hashed code only, through `service_role` functions, never reading a cookie or the sign-in."
5. **Principle 7:** "`maskAnalyticsUrl` rewrites `/s/<code>` to `/s/[code]` and `/f/<code>` to `/f/[code]`".
6. **Current status:** a paragraph: "Shared-link profiles (Ask a friend on Friends & groups: a 30-day friend link at `/f/<code>` where a friend taps their interests with no account; waiting and 'Filled in by them' rows; New link, Stop link, Remove my answers; plans already made never change) is built on `feat/shared-link-profiles`; its spec and plan are in `.claude/features/shared-link-profiles/`. Deploy: `npx supabase db push` (before merge: the daily cleanup on `main` calls `purge_profile_links`) → `npm run auth:check` against hosted → merge." In "Out of scope until a spec says otherwise", add "friend links (shared-link-profiles spec)" next to friend and group profiles. In "Later candidates" add "plans that update when a friend changes their picks (shared-link-profiles Later)".
7. **Stack & architecture → Accounts → Friends & groups:** add the files and objects: `src/lib/core/profile-links.ts` (client-safe constants, states, `untilText`, `savedMessage`), `src/lib/flows/profile-links.ts` (holder: `handleAskFriend`, `handleLinkRow`), `src/lib/db/profile-links.ts`, `src/app/account/profiles/{ask-friend,link-row,link-share,link-actions}.*`; friend side `src/lib/flows/friend-link.ts` (`loadFriendLink`, `handleFriendLink`), `src/lib/db/friend-link.ts`, `src/app/f/[code]/`; `account_profiles.source` (`holder` / `link`; a waiting ask is a `link` row with null interests), tables `profile_links` (one per profile, hash + `expires_at`) and `profile_link_taps`, functions `list_account_profiles`, `create_profile_ask`, `renew_profile_link`, `stop_profile_link`, `rename_account_profile`, `check_profile_link`, `save_profile_link`, `remove_profile_link`, `purge_profile_links`; `update_account_profile` refuses link rows. `ShareControls` takes optional `path` and `shareText`.
8. **Routes:** add "`/f/[code]` (friend link page; no cookie, no session, no sign-in)" to the list of routes outside `/s/[code]`.
9. **Next 16 gotchas:** add
   - "**Friend link page never touches cookies.** `/f/[code]` and its action never call `cookies()` or `headers()`, never import `src/lib/auth`, session code, the setup or the shell, and render one `LinkGone` screen for every dead link (`accounts-separation.test.ts`). It isn't in the proxy matcher."
   - "**Fixed `logEvent` names for friend links**: `profile_link_create_failed` (Ask a friend, New link), `profile_link_save_failed` (friend save or remove), `profile_link_load_failed` (friend page check); Stop link and Rename failures log `profiles_save_failed`."
   - "**`accounts-separation.test.ts` excludes `flows/profile-links.ts`, `db/profile-links.ts`, `flows/friend-link.ts` and `db/friend-link.ts` from the session scan**, and checks that session code never references them."
   - "**Deploy order for shared-link profiles:** `npx supabase db push` → `npm run auth:check` against hosted → merge. No Vercel or dashboard step. Tell password testers in person that the owner can see profiles their friends fill in."
10. **Commands → `db:cleanup`:** add "expired friend link hashes and hour-old friend link tap rows".

## Files
- Modify: `scripts/auth-check.mjs`, `CLAUDE.md`

## Steps
1. Add the two checks; run `npm run auth:check` against local Supabase (`npx supabase status -o env` for the keys, or the cloud script) and see them PASS; if you can't run Supabase here, say so in the commit body and leave it as a PR check.
2. Edit `CLAUDE.md` as listed. Keep wording tight; don't restate the plan.
3. `npm run check`; `npm test` (the auth-config and cleanup source tests must stay green).

## Tests
- `npm run auth:check` prints PASS for "shared-link-profiles friend links are unreachable from the data API" (AT28) and "shared-link-profiles friend links go with the account" (AT26), and every earlier check still passes.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes; `npm run auth:check` passes locally (or noted as a PR check)
- [ ] One commit on `feat/shared-link-profiles`: `T11: auth:check and CLAUDE.md`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any code change. Setting the spec or plan to `shipped`/`done` (the main session does that at the end).

## Notes / blocked reason
auth:check ran against local Supabase: all checks PASS, including both new ones. CLAUDE.md also notes that friend-link removal is never rate-limited (D6).
