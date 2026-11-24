# T07: Account page link, auth:check, CLAUDE.md, manual checks

Feature: my-interests
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T06
Covers: AT1 (entry point), AT22, AT24 (hosted proof), and the manual checks M1–M16 for every UI AT

## Goal
The signed-in account page links to My interests. `npm run auth:check` proves on any project that interests go with the account and that the data API can't reach them. CLAUDE.md records the feature. The manual checks are written out, run locally where possible, and ready for the PR.

## Context to read first
- `CLAUDE.md` (Privacy principle 1, accounts exception; *Current status*; *Out of scope*; *Stack & architecture* → Accounts; Next 16 gotchas → fixed `logEvent` names for accounts; *Workflow* step 7)
- `.claude/features/my-interests/spec.md` (*Proposed CLAUDE.md changes*, *Proposed copy*)
- `.claude/features/my-interests/plan.md` (*Ops & config*: deploy order)
- `src/app/account/views/signed-in.tsx`, `src/app/account/account-copy.test.ts`
- `scripts/auth-check.mjs` (`check()`, `createUser()`, `admin()`, the `AT41` block)

## Design (copied from plan.md)
- **`src/app/account/views/signed-in.tsx`**: inside `<AccountActions>`' children, after the two notes paragraphs (last child), add `<PrimaryLink href={INTERESTS_PATH} prefetch={false}>My interests</PrimaryLink>`. Import `PrimaryLink` from `@/app/s/[code]/views/ui` and `INTERESTS_PATH` from `@/lib/core/interests`. No other change.
- **`scripts/auth-check.mjs`**:
  - Update the header comment to list my-interests AT22 and AT24.
  - In `AT41 data API denies the publishable key`, add to `attempts`: `fetch(\`${rest}/account_interests?select=user_id&limit=1\`, { headers: h })` and a `POST` to `${rest}/rpc/set_account_interests` with body `{ p_user: "00000000-0000-0000-0000-000000000000", p_interests: ["eat"] }`. Both must be `denied` (401/403).
  - New check `"my-interests AT24 a signed-in token can't reach interests"`: `createUser()`, `signIn`, then `GET ${rest}/account_interests?select=user_id&limit=1` and the same rpc `POST` (with `p_user` set to the user's own id), each with headers `{ apikey: PUBLISHABLE, authorization: \`Bearer ${access}\` }`. Both must be `denied`.
  - New check `"my-interests AT22 interests go with the account"`:
    1. `createUser()`.
    2. `POST ${rest}/rpc/set_account_interests` with the secret key (`apikey: SECRET`, `authorization: Bearer SECRET`, `content-type: application/json`) and body `{ p_user: u.id, p_interests: ["eat","parks"] }` → 2xx.
    3. `GET ${rest}/account_interests?select=user_id&user_id=eq.${u.id}` with the secret key → a JSON array of length 1.
    4. `DELETE /admin/users/${u.id}` → 2xx, then remove the id from `created` (as AT35 does).
    5. The same GET → an array of length 0 → `true`.

    On mismatch, return only a status or a length (`"rows 1"`), never ids or bodies.
- **`CLAUDE.md`** (the spec's proposed changes, plus what the plan added):
  - Principle 1, accounts exception, after "never copy the email or name.": add "Account-owned data: My interests (my-interests spec), the holder's selected interest identifiers only (`account_interests`), never used in a session."
  - *Current status*: add "My interests (a tap-to-pick list of the 6 places chips saved to an account at `/account/interests`, never used in a session) is built on this branch; its spec and plan are in `.claude/features/my-interests/`. Deploy: `npx supabase db push` → `npm run auth:check` against hosted → merge."
  - *Out of scope*: change "sign-out, the account page and deletion (accounts spec)" to "sign-out, the account page and deletion (accounts spec), My interests (my-interests spec)".
  - *Stack & architecture* → Accounts: add a bullet: "My interests: `src/lib/core/interests.ts` (`INTEREST_IDS` = the places chip ids, `parseInterests`, `visibleInterests`, `saveNotice`), `src/lib/flows/interests.ts` (`loadInterests`, `handleSaveInterests`), `src/lib/auth/interests.ts` (`loadInterestsView`), `readAccountInterests` / `writeAccountInterests` in `src/lib/db/accounts.ts`, the screen in `src/app/account/interests/`; table `account_interests` (one row per user, deleted when cleared) and `set_account_interests`."
  - Next 16 gotchas → the proxy bullet: change "The proxy matches only `/account`" to "The proxy matches exactly `/account` and `/account/interests` (every new account screen is added by name; never `/account/:path*`, which would include the Google handlers)".
  - Fixed `logEvent` names for accounts: append `interests_load_failed`, `interests_save_failed`.
  - *Routes*: add `/account/interests` to the list of account routes.

## Files
- Modify: `src/app/account/views/signed-in.tsx`, `src/app/account/account-copy.test.ts`, `scripts/auth-check.mjs`, `CLAUDE.md`

## Steps
1. Add the test below to `account-copy.test.ts`. Watch it fail.
2. Add the link. Run `npm run check` and `npm test`.
3. Extend `scripts/auth-check.mjs`. Run `npm run auth:check` against **local** Supabase: export `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` from `npx supabase status -o env` in the shell. Everything must pass, including the new checks.
4. Edit `CLAUDE.md`.
5. Run the manual checks below locally if you can (not possible in a cloud session). Record each as done or "for the user" in the Notes section, so the PR lists them.
6. `npm run check`, `npm test`, `npm run build`, `npm run db:test`.

## Tests
In `src/app/account/account-copy.test.ts`:
- "AT1/R1: My interests link": `views/signed-in.tsx` contains `<PrimaryLink href={INTERESTS_PATH} prefetch={false}>My interests</PrimaryLink>`, and it still contains no `<input`, `TextInput` or `PasswordInput` (the existing AT25 test).

`npm run auth:check` (local now; hosted by the user at deploy): PASS for `AT41 …` (extended), `my-interests AT24 a signed-in token can't reach interests`, `my-interests AT22 interests go with the account`, plus every existing check.

**Manual checks (for the PR).** Setup: `npx supabase start`, `npm run dev`. In local Studio (http://127.0.0.1:55323) → Authentication → Add user, with Auto Confirm on, create tester X (a password of 12+ chars) and tester Y. Use two browsers (A and B, e.g. Chrome and a Firefox private window). Check rows with `psql postgresql://postgres:postgres@127.0.0.1:55322/postgres -c "select user_id, interests from account_interests"`.
- **M1 (AT1):** sign in as X on A. The account page shows a "My interests" button. Tap it: you're on `/account/interests` and see "My interests", the subtitle, 6 tiles (🍜 Eat, 🍸 Drinks, ☕ Coffee, 🎳 Games, 🌳 Parks, 🖼️ Museums) with none selected, no text field, Save, and "Back to your account".
- **M2 (AT2):** select Eat, Coffee and Games, then Save. "Saved." shows. Reload: exactly those 3 are selected. Sign in as X on B and open My interests: the same 3 are selected.
- **M3 (AT3, AT5):** deselect Games, select Parks, Save. psql shows `{eat,coffee,parks}`. Deselect all, Save: "Interests cleared." shows, psql shows no row for X, and a reload shows none selected.
- **M4 (AT6):** using only the keyboard, Tab to a tile and press Space, then Enter: it toggles each time. With VoiceOver or NVDA, the tile is announced as a toggle button, pressed or not pressed.
- **M5 (AT7):** in a fresh private window, open `/account/interests` directly. You see the signed-out account view (Google button, email and password), and no tiles.
- **M6 (AT8, preview; needs a Vercel preview deploy, for the user):** open `/account/interests` on the branch preview. You see "Sign-in isn't available on preview builds." In the Vercel function logs, no Supabase Auth request appears for that load.
- **M7 (AT9):** X is signed in on A and B, with My interests open on B. On A, tap "Sign out on all devices". On B, change a tile and tap Save. B shows the signed-out view, and psql shows X's row unchanged.
- **M8 (AT10):** X is signed in on A and B, with My interests open on B. On A, delete the account. On B, tap Save. B shows the signed-out view, and psql shows no row for X's old id (recreate X afterwards).
- **M9 (AT12):** signed in on A, stop Auth with `docker stop supabase_auth_dating-concierge` (check the name with `docker ps`), then reload `/account/interests`. You see "Couldn't load your account right now. Please try again." with Try again, whose link goes to `/account/interests`. In DevTools → Application → Cookies, the `acct*` cookies are unchanged. Run `docker start …` and tap Try again: the tiles show.
- **M10 (AT15):** select Eat and double-tap Save fast. Only one request shows in DevTools → Network, and the tiles and button are disabled while it saves. Then make two quick saves with different selections: psql shows one row, equal to the last selection, and the screen shows that selection.
- **M11 (AT16):** on A save Eat, then on B save Parks. psql shows `{parks}`. Reload A: Parks only.
- **M12 (AT17):** with a selection made, stop the database REST API (`docker stop supabase_rest_dating-concierge`) and tap Save. "Couldn't save. Please try again." shows, the selection stays, "Saved." never appears, and psql (the DB itself is still up) shows the row unchanged. Start it again, tap Save: "Saved."
- **M13 (AT18):** `curl -sI http://localhost:3000/account/interests` shows `Cache-Control` containing `private` and `no-store`. In A, open My interests, go to the account page, sign out, and press Back: the interests aren't shown (the page reloads into the signed-out view).
- **M14 (AT19):** signed in as X with saved interests, create a session from `/` in A and join it in B (a guest, signed out). Both pick, swipe and see results. The picks screen starts with no tile selected, and no screen mentions interests or accounts. In DevTools → Network on A, no request to `/s/…` carries an `acct` cookie. In psql, `\d sessions`, `\d participants`, `\d picks` and `\d swipes` show no user-id column. Pgtap `accounts.test.sql` (narrowed in T01) proves only `account_interests` references `auth.users`.
- **M15 (D5, from T03):** open `/account/interests` signed in and check the dev-server log for any "Cookies can only be modified in a Server Action or Route Handler" error (there must be none). If you can shorten `jwt_expiry` locally, reload after expiry and confirm that the document response refreshes the `acct` cookies with `Path=/account; HttpOnly; SameSite=Lax`.
- **M16 (P4):** signed in on A with saved interests, stop the database REST API (`docker stop supabase_rest_dating-concierge`; Auth stays up) and reload `/account/interests`. You see "My interests", "Couldn't load your interests right now. Please try again.", Try again (linking to `/account/interests`) and "Back to your account", with no tiles. Start it again and tap Try again: the saved tiles show.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] `npm run db:test` passes
- [ ] `npm run auth:check` passes against local Supabase
- [ ] Manual checks M1–M16 recorded below (done, or "for the user", with the reason)
- [ ] One commit on `feat/my-interests`: `T07: Account page link, auth:check, CLAUDE.md, manual checks`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `npx supabase db push` or `auth:check` against hosted (the user, at deploy).
- Opening the PR (the `/ship` skill, after all tasks).

## Notes / blocked reason
- Link, copy test, auth-check extension and CLAUDE.md edits done as designed. The new test passes with the link and would fail without it.
- `npm run auth:check` NOT run: local Supabase is the DB-only stack (no Auth or REST), so it can't run here. The script passes `node --check`. For the user: run it locally with the full stack and against hosted at deploy.
- Manual checks M1-M16: all "for the user" (they need the dev server, a browser, Studio and the Auth/REST containers; not available in this session). They are written in the Tests section above, for the PR.
