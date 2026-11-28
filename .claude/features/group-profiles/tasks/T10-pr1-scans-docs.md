# T10: PR 1 scans, auth:check and docs

Feature: group-profiles
Status: done
Model: sonnet
Depends on: T05, T08, T09
Covers: AT17, AT18, AT19 (scans and hosted checks); records the spec's CLAUDE.md and bottom-nav amendments

## Goal
Separation scans prove that session code, the setup, the landing page, `src/lib/llm`, `src/lib/places`, My Plans and llm-call-log never reference profile modules or tables, and that profile code never logs content. `npm run auth:check` proves the profiles table and functions are unreachable from the data API and go with the account. `CLAUDE.md` and the bottom-nav and accounts specs record PR 1.

## Context to read first
- `CLAUDE.md` (all of principles 1 and 5, Stack & architecture → Accounts, Next 16 gotchas → `accounts-separation.test.ts`, Fixed `logEvent` names, Deploy order sections, Current status)
- `src/app/accounts-separation.test.ts` (the `S` list, `hits`, `dir`, `one`, and the existing my-interests and My Plans scans)
- `scripts/auth-check.mjs` (the my-interests AT22/AT24 checks; copy their shape), `scripts/db-cleanup.mjs`
- `.claude/features/group-profiles/spec.md` (*Privacy & safety review* proposed text, R1 bottom-nav amendments, legal review list additions)
- `.claude/features/bottom-nav/spec.md` (R1, R2, R4, R5, R13, R16 and *History*), `.claude/features/accounts/spec.md` (*History*)

## Design (copied from plan.md)
Scans to add to `src/app/accounts-separation.test.ts`:
- `const PROFILE_NEEDLES = ["core/profiles", "flows/profiles", "auth/profiles", "db/profiles", "account_profiles", "_account_profile", "profile_name_ok"]`.
- "group-profiles: session code never reads profiles": `hits(S, [...PROFILE_NEEDLES, "PROFILES_PATH", "/account/profiles", "ProfileRow"])` is `[]`. (Depends on: `S` covers session code, the setup, the landing page, `src/lib/llm`, `src/lib/places`.)
- "group-profiles: My Plans and llm-call-log never read profiles": files `src/lib/core/my-plans.ts`, `src/lib/flows/my-plans*.ts`, `src/lib/db/my-plans.ts`, `src/lib/auth/my-plans.ts`, `src/lib/plan-seat.ts`, `src/lib/flows/plan-seat.ts`, `src/lib/db/plan-snapshot.ts`, `src/lib/db/llm-calls.ts`, `src/lib/flows/llm-call-log.ts`, `src/lib/core/llm-call-log.ts` and everything under `src/app/account/plans` → `hits(files, PROFILE_NEEDLES)` is `[]`.
- "group-profiles: profile code logs only fixed names": `src/lib/db/profiles.ts`, `src/lib/flows/profiles.ts`, `src/lib/auth/profiles.ts`, `src/lib/core/profiles.ts` and `src/app/account/profiles/*` contain no `console.`, no `` logEvent(` `` and no `.message`.
- "group-profiles: every profile query is the holder's": in `src/lib/db/profiles.ts`, the count of `.eq("user_id", userId)` ≥ the count of `.from("account_profiles")`; it contains no `email`, `area_text` or `select("*")`.
- "group-profiles: cleanup never names profiles": `scripts/db-cleanup.mjs` contains no `account_profiles`.
- "group-profiles: profiles never reach OpenAI or Google": `hits([...dir("src/lib/llm"), ...dir("src/lib/places")], ["core/profiles", "ProfileRow", "profileLine"])` is `[]`.

`scripts/auth-check.mjs` (two checks, after the my-interests ones):
- `"group-profiles profiles are unreachable from the data API"`: as anon (`apikey: PUBLISHABLE`) and as a signed-in throwaway user (bearer token):
  - `GET /rest/v1/account_profiles?select=id&limit=1`;
  - `POST /rpc/create_account_profile` with `{ p_user: u.id, p_kind: "friend", p_name: "Sam", p_name_key: "sam", p_interests: ["eat"] }`;
  - `POST /rpc/update_account_profile` with `{ p_user: u.id, p_id: "00000000-0000-0000-0000-000000000000", p_name: "Sam", p_name_key: "sam", p_interests: ["eat"] }`.

  Every status must be denied or 404 (the same predicate as the saved-plans check).
- `"group-profiles profiles go with the account"`: with the secret key, `create_account_profile` for a throwaway user (friend "Sam" and group "Crew"), then `account_profiles?select=id&user_id=eq.<id>` has 2 rows. Admin-delete the user (remove it from `created` as the other checks do); the same read then has 0 rows. Never print names in failure messages (only statuses and counts).

Docs:
- **`CLAUDE.md`:**
  - Principle 1 gets a new bullet, "Exception (group-profiles):", with the spec's proposed text minus the "Plan for friends" paragraph (PR 2 adds it). Keep: the name rules, where it's stored (`account_profiles`, `on delete cascade`), shown only to the holder on `/account/profiles`, never sent to OpenAI, Google Places or analytics, never logged, put in a URL or title, or stored with a session, My Plans or llm-call-log, and the owner access for password testers (accepted for beta, testers told in person, on the legal review list).
  - Principle 5: a "Known exception (group-profiles)" bullet: profiles are account-owned and kept until the holder deletes them or the account, never automatically (cascade).
  - The before-leaving-beta list: "added by group-profiles: real third-party names stored without consent (and whether the friend can ask for access or erasure); owner access to password testers' profiles; sending a third party's interests (unnamed) to OpenAI and, as search types, to Google".
  - The account-deletion bullet's "Any feature that ties data to an account must be covered by it" line gains `account_profiles`.
  - Roles: "Account holder" also saves friend and group profiles.
  - Stack & architecture → Accounts: a "Friends & groups" sub-bullet naming `src/lib/core/profiles.ts`, `flows/profiles.ts`, `auth/profiles.ts` (`loadProfilesView`), `db/profiles.ts`, the screen in `src/app/account/profiles/`, the table `account_profiles` (`name_key` server-computed) and `create_account_profile` / `update_account_profile`.
  - The proxy bullet's matcher list adds `/account/profiles`. The Routes bullet adds `/account/profiles`.
  - Design system → app shell: the nav has four tabs (Plans, Friends, Interests, Account; the My interests and My account tab labels are "Interests" and "Account").
  - Fixed `logEvent` names for accounts gain `profiles_load_failed`, `profiles_save_failed`, `profiles_delete_failed`.
  - A "Deploy order for group profiles (PR 1)" gotcha: `npx supabase db push` → `npm run auth:check` against hosted → merge; tell password testers in person that the owner can see their friend and group profiles.
  - Current status: "Group profiles PR 1 (Friends & groups at `/account/profiles`, the Friends tab) is built on `feat/group-profiles`; its spec and plan are in `.claude/features/group-profiles/`."
  - "Out of scope until a spec says otherwise": add friend and group profiles to the allowed account features.
- **`.claude/features/bottom-nav/spec.md` *History*:** "2026-11-28 R1, R2, R4, R5, R13 and R16 amended by group-profiles: a fourth tab, Friends (`/account/profiles`), between Plans and Interests; the My interests and My account tab labels shortened to “Interests” and “Account”; the side gutter narrowed to 8px with no gap; current on `/account/profiles`; all four labels must fit at 320 px."
- **`.claude/features/accounts/spec.md` *History*:** "2026-11-28 group-profiles: friend and group profiles are account-owned data (`account_profiles`, deleted with the account, R33)."

No spec, plan or task ids in source or test comments. Test titles may keep the existing `AT…` prefixes used in this file.

## Files
- Modify: `src/app/accounts-separation.test.ts`, `scripts/auth-check.mjs`, `CLAUDE.md`, `.claude/features/bottom-nav/spec.md`, `.claude/features/accounts/spec.md`

## Steps
1. Add the scans; `npx vitest run src/app/accounts-separation.test.ts`; they should pass on a correct tree. Prove each fails by temporarily adding a needle to a session file, then revert.
2. Add the auth-check checks. If local Supabase is running with `.env.local`, run `npm run auth:check`; otherwise note "not run" in Notes.
3. Edit the docs.
4. `npm run check`; `npm test`; `npm run build`; `npm run db:test`.

## Tests
- The six scans above (`src/app/accounts-separation.test.ts`), each green, and each shown failing on a seeded violation before you revert it.
- `npm run auth:check` (local): both new checks print ok (AT18, AT19).
- Manual (for the PR), M7: during add, edit and delete, the `npm run dev` server output contains no profile name, and a forced DB failure logs only `[preferences] profiles_save_failed`.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test`, `npm run build` and `npm run db:test` pass; `npm run auth:check` run locally (or noted)
- [ ] One commit on `feat/group-profiles`: `T10: PR 1 scans, auth:check and docs`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- PR 2 docs (T20). Changing the spec's status (the main session does that).

## Notes / blocked reason
Scans added and each shown failing on a seeded violation (session scan, profile logging, cleanup). `npm run auth:check` run against local Supabase: both new checks pass. M7 is manual, not run. No files outside the list.
