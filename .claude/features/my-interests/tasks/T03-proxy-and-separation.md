# T03: Proxy matcher and separation scans

Feature: my-interests
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: none
Covers: AT19, AT20, AT23 (source scans); D5 (proxy)

## Goal
The proxy also runs for `/account/interests`, so that page and its Save action get the token refresh and the `x-acct-check` header. The separation scans prove that no session code, no LLM or Places code and no cleanup script can reach a holder's interests.

## Context to read first
- `CLAUDE.md` (Next 16 gotchas: "Account sign-in is read only under /account…", the proxy and `x-acct-check`)
- `.claude/features/my-interests/spec.md` R16, R17, R20, D5
- `src/proxy.ts`
- `src/app/accounts-separation.test.ts`
- `.claude/features/accounts/plan.md`, section "Proxy (T08)" (why the matcher is exact)

## Design (copied from plan.md)
- `src/proxy.ts`: `export const config = { matcher: ["/account", "/account/interests"] };`. Exact paths only, never `/account/:path*`: the Google start and callback handlers manage their own cookies. Update the file's top comment: the proxy runs for the account page and the My interests screen (page loads and their Server Action POSTs); every new account sub-screen must be added here by name. Change no logic.
- The Next matcher must be a static literal array (no constant import), so `INTERESTS_PATH` isn't imported here. The test pins the literal.
- `src/app/accounts-separation.test.ts`:
  - In the `S` list, change `...dir("src/lib/flows", ["account.ts", "password-sign-in.ts"])` to `...dir("src/lib/flows", ["account.ts", "password-sign-in.ts", "interests.ts", "interests.test.ts"])`. `interests.ts` is created in T04 and calls `getUser(`; excluding a not-yet-existing name is harmless. (`.test.ts` files are already filtered; listing it is only documentation, so leave it out if you prefer: `["account.ts", "password-sign-in.ts", "interests.ts"]`.)
  - Test `A2: one proxy, only for /account` becomes `A2: one proxy, only for the account page and My interests`, with the regex `/matcher:\s*\["\/account",\s*"\/account\/interests"\]/`. It must still assert that `src/middleware.ts` doesn't exist.
  - New test `my-interests R16/AT19/AT20: session code never reads interests`: `hits(S, ["@/lib/core/interests", "flows/interests", "auth/interests", "account_interests", "set_account_interests", "readAccountInterests", "writeAccountInterests", "INTEREST_IDS", "INTERESTS_PATH", "/account/interests"])` equals `[]`. `S` already includes `src/lib/llm` and `src/lib/places`, so this also covers what is sent to OpenAI and Google (AT20). Don't scan for the bare word "interests": `src/lib/llm` legitimately has `matchPlacesInterests`.
  - New test `my-interests AT23: cleanup never names interests`: `readFileSync("scripts/db-cleanup.mjs")` doesn't contain `account_interests` or `set_account_interests`.

## Files
- Modify: `src/proxy.ts`, `src/app/accounts-separation.test.ts`

## Steps
1. Edit the test first: the A2 regex now fails against the current proxy. Run `npx vitest run src/app/accounts-separation.test.ts`.
2. Edit `src/proxy.ts` (matcher and comment only).
3. `npm run check`, `npm test`, `npm run build` (the build validates the matcher).

## Tests
In `src/app/accounts-separation.test.ts`:
- "A2: one proxy, only for the account page and My interests": the regex above matches `src/proxy.ts`, and `src/middleware.ts` doesn't exist.
- "my-interests R16/AT19/AT20: session code never reads interests": the needles above → `[]`.
- "my-interests AT23: cleanup never names interests": as above.
- Every existing test in the file still passes unchanged (in particular "AT4/R3: session code never reads the sign-in").

Manual, for the PR (after T06; listed in T07 as M15): with `npm run dev` and a signed-in tester, open `/account/interests`, and in DevTools → Network confirm that the document response sets no `acct` cookie on a normal load. Then sign in, wait until the access token has expired (or set the local `jwt_expiry` low), reload `/account/interests`, and confirm that the response refreshes the `acct` cookie(s) with `Path=/account; HttpOnly; SameSite=Lax`. The server log must show no "Cookies can only be modified in a Server Action" error.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/app/accounts-separation.test.ts` and `npm test` pass
- [ ] `npm run build` passes
- [ ] One commit on `feat/my-interests`: `T03: Proxy matcher and separation scans`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any proxy logic change (notice clearing, header, refresh) or `next.config.ts` change.
- The interests modules themselves (T02, T04, T05).

## Notes / blocked reason
