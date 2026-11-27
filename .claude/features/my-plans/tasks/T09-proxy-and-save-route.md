# T09: Proxy and the save redemption route

Feature: my-plans
Status: done
Model: sonnet
Depends on: T08
Covers: AT1, AT3, AT21, AT22 (route part), AT36, AT50

## Goal
The proxy refreshes tokens for `/account/plans` by name and expires the one-shot notice there, and `GET /account/plans/save` finishes a pending save (or leaves it waiting for sign-in) and lands on My Plans.

## Context to read first
- `CLAUDE.md` ("Account sign-in is read only under /account"; matcher rules: add routes by name, never `/account/:path*`; the one-shot `acct_notice`; Route Handlers set `private, no-store` themselves; `redirect()` outside try/catch)
- `src/proxy.ts`, `src/proxy.test.ts`, `src/lib/core/account.ts` (`shouldClearNotice`, `ACCOUNT_PATH`)
- `src/app/account/google/callback/route.ts` (a Route Handler that refreshes its own cookies and redirects with 303 and fixed headers)
- `src/lib/flows/my-plans.ts` (`handleSaveRedeem`, T08), `src/lib/auth/my-plans.ts` (`readSaveToken`, `clearSaveCookie`, `setPlansNotice`), `src/lib/db/my-plans.ts` (`redeemPlanSave`), `src/lib/plan-seat.ts` (`recordFinalMatches`), `src/lib/core/token.ts` (`hashToken`)

## Design (copied from plan.md)
- `src/proxy.ts`: `export const config = { matcher: ["/account", "/account/interests", "/account/plans"] };`. The notice is expired when `request.nextUrl.pathname === ACCOUNT_PATH || request.nextUrl.pathname === PLANS_PATH` (both pages show it). Update the header comment to name My Plans. `/account/plans/save` is not matched (it handles its own cookies, like the Google handlers).
- `src/app/account/plans/save/route.ts`, `export async function GET(request: NextRequest): Promise<Response>`:
  ```ts
  const r = await handleSaveRedeem({
    available: accountEnv().available, auth: await authPort(), token: await readSaveToken(),
    hash: hashToken, redeem: redeemPlanSave, recordMatches: recordFinalMatches, log: logEvent,
  });
  if (r.kind === "done") { await clearSaveCookie(); await setPlansNotice(r.notice); }
  return NextResponse.redirect(new URL(PLANS_PATH, request.url), { status: 303, headers: HEADERS });
  ```
  with `HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" }`. Wrap the body in `try`; on any throw, still redirect to `PLANS_PATH` (cookie untouched). For `no_code`, `unavailable`, `signed_out`, `unreachable` the save cookie is kept (it waits for sign-in or a retry until its own expiry). The redirect target never carries a query or a code.

## Files
- Create: `src/app/account/plans/save/route.ts`, `src/app/account/plans/plans-routes.test.ts`
- Modify: `src/proxy.ts`, `src/proxy.test.ts`, `src/app/accounts-separation.test.ts`

## Steps
1. Update the tests below; see them fail.
2. Implement; `npx vitest run src/proxy.test.ts src/app/account src/app/accounts-separation.test.ts`; `npm run check`; `npm run build`.

## Tests
`src/proxy.test.ts`:
- "matcher is exactly the account page, My interests and My Plans": `config.matcher` equals `["/account", "/account/interests", "/account/plans"]` (replaces the old exact-matcher test).
- "runs on My Plans": `matches("/account/plans")` true.
- Add to the never-matched list: `"/account/plans/save"`, `"/account/plans/x"`, `"/account/plansx"`.
- "a My Plans load expires the notice": GET `/account/plans` with `cookie: acct_notice=plan_saved` (sign-in available, no session cookie, so no network) → the response sets `acct_notice` with `Max-Age=0`. A POST to `/account/plans` leaves it.
- The existing "a My interests load leaves it for the account page" keeps passing.

`src/app/accounts-separation.test.ts`: the "one proxy" test regex becomes `/matcher:\s*\["\/account",\s*"\/account\/interests",\s*"\/account\/plans"\]/` (rename it "one proxy, only for the account page, My interests and My Plans").

`src/app/account/plans/plans-routes.test.ts` (source reads; plain names):
- "the save route finishes a save and lands on My Plans": `save/route.ts` exports only `GET`, contains `handleSaveRedeem(`, `clearSaveCookie()` and `setPlansNotice(r.notice)` only inside `if (r.kind === "done")`, `status: 303`, `"private, no-store"`, `"no-referrer"`, `new URL(PLANS_PATH, request.url)`.
- "no code or id in the redirect": the file contains no `?`-query in any redirect (`searchParams`, `"?"` inside `new URL(`) and no `console.`.
- "the save route reads the sign-in itself": contains `authPort()` and is not listed in the proxy matcher.

Manual (for the PR, after T11): M1 and M3 from `plan.md`.

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` and `npm run build` pass
- [ ] One commit on the feature branch: `T09: Proxy and the save redemption route`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Where sign-in lands afterwards (T10). The My Plans page (T11).

## Notes / blocked reason
No deviations. The route wraps the whole body in one try (a throw leaves the save cookie and still redirects).
