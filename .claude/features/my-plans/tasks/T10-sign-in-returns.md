# T10: Sign-in returns to My Plans

Feature: my-plans
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T09
Covers: AT3, AT14 (signed-out screen), AT48, AT49

## Goal
Signing in (password or Google) finishes a pending save, or returns to My Plans when started there, and the shared sign-in screen can show one extra line for My Plans. The sign-in screen's subtitle no longer says accounts are never linked to sessions.

## Context to read first
- `CLAUDE.md` (accounts gotchas: PKCE verifier, canonical host redirect, `acct_notice`, `accountCookieOptions`, `redirect()` outside try)
- `src/app/account/actions.ts` (`signInWithPassword`), `src/app/account/google/route.ts`, `src/app/account/google/callback/route.ts`
- `src/app/account/views/signed-out.tsx`, `google-button.tsx`, `password-form.tsx`; `src/app/account/account-copy.test.ts`, `src/app/account/account-routes.test.ts`
- `src/lib/core/my-plans.ts` (`afterSignInPath`, `NEXT_FIELD`, `NEXT_PLANS`, `NEXT_COOKIE`, `NEXT_COOKIE_MAX_AGE_S`, `PLANS_PATH`), `src/lib/auth/my-plans.ts` (`hasPendingSave`)

## Design (copied from plan.md)
- `signInWithPassword`: on success, after `clearNotice()`: `redirect(afterSignInPath({ pendingSave: await hasPendingSave(), next: formData.get(NEXT_FIELD) }))` (replaces `redirect(ACCOUNT_PATH)`). The failure path is unchanged.
- `POST /account/google`: read the form once (`const form = await request.formData().catch(() => null)`); `next = form?.get(NEXT_FIELD) === NEXT_PLANS ? "plans" : null`. Before redirecting to Google (the `redirect` result), when `next === "plans"` set `NEXT_COOKIE` = `"plans"` with `accountCookieOptions({ maxAge: NEXT_COOKIE_MAX_AGE_S }, env.secure)`. Every fallback redirect that today goes to `ACCOUNT_PATH` goes to `PLANS_PATH` when `next === "plans"`. The non-canonical host redirect stays as is.
- `GET /account/google/callback`: read `next = request.cookies.get(NEXT_COOKIE)?.value === "plans" ? "plans" : null` and `pendingSave = await hasPendingSave()`; always expire `NEXT_COOKIE` (`maxAge: 0`) in the response. Signed in → `afterSignInPath({ pendingSave, next })`. Failed or unavailable → `PLANS_PATH` when `next === "plans" || pendingSave`, else `ACCOUNT_PATH` (the `google_failed` notice as today). Still reads only `code` from the query and lands with no query.
- `SignedOutView({ googleFailed, extra, next }: { googleFailed: boolean; extra?: string; next?: "plans" })`: renders `extra` as `<p className="text-body text-ink">{extra}</p>` right after `ScreenHeader`; passes `next` to `<GoogleButton next={next} />` and `<PasswordForm next={next} />`, which add `<input type="hidden" name="next" value="plans" />` only when `next === "plans"`. With no props the screen is byte-identical to today except the subtitle below.
- Subtitle (the old one says accounts are never linked to sessions, which stops being true): **"Optional. Save things for next time. We keep your email and name, and a plan only when you save it."** (user decision, spec D16). Update `account-copy.test.ts` to the new string.

## Files
- Modify: `src/app/account/actions.ts`, `src/app/account/google/route.ts`, `src/app/account/google/callback/route.ts`, `src/app/account/views/signed-out.tsx`, `src/app/account/views/google-button.tsx`, `src/app/account/views/password-form.tsx`, `src/app/account/account-copy.test.ts`
- Create: `src/app/account/sign-in-return.test.ts`

## Steps
1. Write `sign-in-return.test.ts` and update the copy test; see them fail.
2. Implement; `npx vitest run src/app/account src/lib/core/my-plans.test.ts src/app/accounts-separation.test.ts`; `npm run check`; `npm run build`.
3. Run M3 from `plan.md` locally once T11 exists (or list it in the PR).

## Tests
`src/app/account/sign-in-return.test.ts` (source reads; the path rules themselves are unit-tested in T03):
- "password sign-in goes where the person was heading": `actions.ts` `signInWithPassword` contains `afterSignInPath({ pendingSave: await hasPendingSave(), next: formData.get(NEXT_FIELD) })` and no longer `redirect(ACCOUNT_PATH)` inside it (the other actions keep theirs).
- "Google start remembers My Plans": `google/route.ts` contains `NEXT_COOKIE`, `NEXT_COOKIE_MAX_AGE_S`, `accountCookieOptions(` and `PLANS_PATH`; it still contains `canonicalAccountUrl`.
- "the callback finishes the save or returns to My Plans": `callback/route.ts` contains `afterSignInPath(`, `hasPendingSave()`, expires `NEXT_COOKIE` with `maxAge: 0`, and still reads only `searchParams.get("code")`.
- "hidden next field only for My Plans": `google-button.tsx` and `password-form.tsx` contain `name="next"` and `value="plans"` behind `next === "plans"`.
- "the extra line": `signed-out.tsx` contains `{extra}` and passes `next={next}` to both forms.
- `account-copy.test.ts`: the subtitle assertion uses the new string; every other assertion unchanged.
- `sign-in-return.test.ts` "the old subtitle is gone everywhere": no file under `src/` (excluding `*.test.ts`) contains `never link them to your sessions`; `signed-out.tsx` contains `We keep your email and name, and a plan only when you save it.`
- `sign-in-return.test.ts` "a sign-in started on the account page still lands there": with no `next` prop, `signed-out.tsx`'s forms render no hidden `next` input (the `value="plans"` input sits behind `next === "plans"`), so `afterSignInPath` gets `next: null` and returns `/account` (the rule itself is in T03).
- Existing: `account-routes.test.ts`, `accounts-privacy.test.ts`, `auth-config.test.ts`, `accounts-separation.test.ts` pass (update only an assertion that pinned the exact old redirect line, and say so in the commit message).

Manual (for the PR): M3 and M3b (password) locally; M4 (Google) on production after deploy.

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` and `npm run build` pass
- [ ] One commit on the feature branch: `T10: Sign-in returns to My Plans`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The My Plans page (T11). Any change to the account page's own views beyond `SignedOutView`.

## Notes / blocked reason
Done. Deviations: `account-routes.test.ts` assertions that pinned the old redirect lines (`redirect(ACCOUNT_PATH)` in password sign-in, `new URL(ACCOUNT_PATH, request.url)` and the one-line `signed_in` clearNotice in the callback) were updated to the new shapes. The callback reads the `acct_next` cookie with a `wantsPlans` boolean because the no-query test rejects a `"x" ? "y"` ternary inside quotes. Manual M3/M3b/M4 are listed for the PR (T11 not built yet).
