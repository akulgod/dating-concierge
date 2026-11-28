# T06: Sign-in returns to Friends & groups

Feature: group-profiles
Status: done
Model: sonnet
Depends on: T03
Covers: AT13

## Goal
A password or Google sign-in started on `/account/profiles` ends on `/account/profiles`, exactly as My Plans does with `next="plans"`. A pending save still wins.

## Context to read first
- `CLAUDE.md` ("Sign-in return: a sign-in started on My Plans returns there (hidden `next` field; `acct_next` cookie, 10 minutes, for Google); a pending save always wins")
- `src/lib/core/my-plans.ts` (`NEXT_FIELD`, `NEXT_PLANS`, `NEXT_COOKIE`, `afterSignInPath`) and `my-plans.test.ts`
- `src/app/account/actions.ts` (`signInWithPassword`, unchanged), `src/app/account/google/route.ts`, `src/app/account/google/callback/route.ts`
- `src/app/account/views/google-button.tsx`, `password-form.tsx`, `signed-out.tsx`, `src/app/account/sign-in-return.test.ts`
- `src/lib/core/account.ts` (`PROFILES_PATH`, T03)

## Design (copied from plan.md)
- `src/lib/core/my-plans.ts`:
  - `export const NEXT_PROFILES = "profiles";`
  - `export type SignInNext = "plans" | "profiles";`
  - `export function parseNext(v: unknown): SignInNext | null`: returns `"plans"` or `"profiles"`, else null.
  - `afterSignInPath(i: { pendingSave: boolean; next: unknown }): "/account" | "/account/plans" | "/account/plans/save" | "/account/profiles"`: pending save → `SAVE_HANDOFF_PATH`; `next === NEXT_PLANS` → `PLANS_PATH`; `next === NEXT_PROFILES` → `PROFILES_PATH` (imported from `./account`); else `"/account"`.
- `google/route.ts`:
  - `const next = parseNext(form?.get(NEXT_FIELD));`
  - `const back = next === "plans" ? PLANS_PATH : next === "profiles" ? PROFILES_PATH : ACCOUNT_PATH;`
  - Use `back` for `fallback` and for `canonicalAccountUrl(…, back)`.
  - On redirect, when `next !== null`, set `NEXT_COOKIE` to `next` with the same options and max-age as today.
- `google/callback/route.ts`:
  - `const next = parseNext(request.cookies.get(NEXT_COOKIE)?.value);`
  - The initial path is `next === "plans" ? PLANS_PATH : next === "profiles" ? PROFILES_PATH : ACCOUNT_PATH`.
  - Everything else is unchanged (a pending save → `PLANS_PATH`; signed in → `afterSignInPath({ pendingSave, next })`; the cookie is always cleared).
- `GoogleButton({ next }: { next?: SignInNext })` and `PasswordForm({ next }: { next?: SignInNext })` render `{next && <input type="hidden" name="next" value={next} />}`. `SignedOutView`'s `next?: SignInNext` is passed through.
- `signInWithPassword` in `src/app/account/actions.ts` needs no change (it already calls `afterSignInPath` with `formData.get(NEXT_FIELD)`).

## Files
- Modify: `src/lib/core/my-plans.ts`, `src/lib/core/my-plans.test.ts`, `src/app/account/google/route.ts`, `src/app/account/google/callback/route.ts`, `src/app/account/views/google-button.tsx`, `src/app/account/views/password-form.tsx`, `src/app/account/views/signed-out.tsx`, `src/app/account/sign-in-return.test.ts`

(Eight small edits; most are one line.)

## Steps
1. Update the two tests; see them fail.
2. Implement; `npx vitest run src/lib/core/my-plans.test.ts src/app/account`; `npm run check`.

## Tests
`src/lib/core/my-plans.test.ts` (the existing `afterSignInPath` case gains):
- `afterSignInPath({ pendingSave: false, next: "profiles" })` → `"/account/profiles"`.
- `afterSignInPath({ pendingSave: true, next: "profiles" })` → `"/account/plans/save"`.
- `"Profiles"` and `"/account/profiles"` as `next` → `"/account"`.
- `parseNext`: `"plans"` and `"profiles"` pass; `"x"`, `null`, `5` and `"PROFILES"` → null.

`src/app/account/sign-in-return.test.ts`:
- Rename "hidden next field only for My Plans" to "hidden next field for My Plans and Friends & groups": both views contain `{next && <input type="hidden" name="next" value={next} />}` and no longer contain `value="plans"`.
- "Google start remembers the screen": `google/route.ts` contains `parseNext(`, `PROFILES_PATH`, `PLANS_PATH`, `NEXT_COOKIE`, `canonicalAccountUrl`.
- "the callback finishes the save or returns to the screen": the callback contains `parseNext(`, `PROFILES_PATH`, `afterSignInPath(`, `hasPendingSave()`, `maxAge: 0`; still exactly one `searchParams.get(`, and it's `"code"`.
- Keep the password-action, extra-line and old-subtitle cases passing.

Manual (with T07, for the PR): M6. Signed out on `/account/profiles`, a password sign-in lands on `/account/profiles`. A Google sign-in by a Testing-mode tester also lands there, and a failed Google start lands back there with "Sign-in didn't work. Please try again."

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/my-plans.test.ts src/app/account` passes; `npm test` passes
- [ ] One commit on `feat/group-profiles`: `T06: Sign-in returns to Friends & groups`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The profiles page (T07). The proxy (T05).

## Notes / blocked reason
Also touched: `src/lib/core/account.ts` (`canonicalAccountUrl` page type accepts `PROFILES_PATH`) and `src/app/account/account-routes.test.ts` (updated the canonical-start string; the callback sets its initial path with ifs because a test forbids a `?` inside string literals).
