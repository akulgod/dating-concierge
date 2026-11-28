# T05: Proxy: match /account/profiles

Feature: group-profiles
Status: done
Model: sonnet
Depends on: T03
Covers: AT16, AT15 (the check header reaches the screen), AT13 (the notice is expired after it shows)

## Goal
The proxy refreshes account tokens and sets the check header on `/account/profiles` (page loads and its Server Action POSTs), by exact path. It also expires the one-shot notice on that page's loads, because the page shows `google_failed`.

## Context to read first
- `CLAUDE.md` (Account sign-in is read only under `/account`; the proxy matches exact paths, never `/account/:path*`; every new account screen is added by name)
- `src/proxy.ts`, `src/proxy.test.ts`, `src/app/accounts-separation.test.ts` (test "A2: one proxy…")
- `src/lib/core/account.ts` (`PROFILES_PATH`, from T03)

## Design (copied from plan.md)
- `export const config = { matcher: ["/account", "/account/interests", "/account/plans", "/account/profiles"] };` (a literal array; Next reads it statically).
- Notice expiry: `if (notice !== null && (path === ACCOUNT_PATH || path === PLANS_PATH || path === PROFILES_PATH)) …`, with `PROFILES_PATH` imported from `@/lib/core/account`.
- Update the header comment in plain words: it also runs for Friends & groups, which shows the notice.

## Files
- Modify: `src/proxy.ts`, `src/proxy.test.ts`, `src/app/accounts-separation.test.ts`

## Steps
1. Update the tests; run `npx vitest run src/proxy.test.ts src/app/accounts-separation.test.ts`; see them fail.
2. Change `src/proxy.ts`; re-run; `npm run check`.

## Tests
`src/proxy.test.ts`:
- Rename "matcher is exactly the account page, My interests and My Plans" to "…, My Plans and Friends & groups": `expect(config.matcher).toEqual(["/account", "/account/interests", "/account/plans", "/account/profiles"])`.
- New "runs on Friends & groups": `matches("/account/profiles")` is true; `matches("/account/profiles/x")`, `matches("/account/profile")` and `matches("/account/profilesx")` are false.
- New "a Friends & groups load expires acct_notice but still forwards it": copy the existing "a page load expires acct_notice…" case with the URL `/account/profiles`; the response sets the notice cookie with max-age 0 and the forwarded request still carries it.
- Keep "AT4: never on session or other routes" passing (the Google handlers and `/account/plans/save` stay unmatched).

`src/app/accounts-separation.test.ts`, test "A2: one proxy…" (rename to "…, My Plans and Friends & groups"): the regex becomes `/matcher:\s*\["\/account",\s*"\/account\/interests",\s*"\/account\/plans",\s*"\/account\/profiles"\]/`, and add `expect(one("src/proxy.ts").text).not.toContain(":path*")`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/proxy.test.ts src/app/accounts-separation.test.ts` passes; `npm test` passes
- [ ] One commit on `feat/group-profiles`: `T05: Proxy: match /account/profiles`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Other separation scans (T10). The page itself (T07).

## Notes / blocked reason
