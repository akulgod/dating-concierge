# T05: Data layer, loader and Save action

Feature: my-interests
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01, T04
Covers: AT9, AT11, AT18, AT25 (server wiring); prepares AT2–AT17 end to end

## Goal
The flows from T04 are wired to the real Supabase Auth port and database: `readAccountInterests` / `writeAccountInterests`, the server loader `loadInterestsView()`, and the Server Action `saveInterests`.

## Context to read first
- `CLAUDE.md` (Next 16 gotchas: `"use server"` files export only async functions; `redirect()` outside try/catch; `server-only`; account sign-in read only under `/account`)
- `.claude/features/my-interests/plan.md` sections *Server logic* and *Access control*
- `src/lib/db/accounts.ts` (fixed-text error pattern), `src/lib/db/client.ts` (`db()`)
- `src/lib/auth/server.ts` (`authPort()`, `loadAccountView()`: copy its shape)
- `src/app/account/actions.ts` (the `deleteAccount` redirect pattern), `src/app/account/account-routes.test.ts` (source-test style)
- `src/lib/flows/interests.ts` (T04), `src/lib/core/interests.ts` (T02)
- `src/lib/database.types.ts` (T01 types for `account_interests` and `set_account_interests`)

## Design (copied from plan.md)
Add to `src/lib/db/accounts.ts` (already `server-only`):
```ts
// my-interests: the holder's selected ids. Errors become one fixed message (R22): no ids or Supabase text.
export async function readAccountInterests(userId: string): Promise<unknown> {
  // db().from("account_interests").select("interests").eq("user_id", userId).maybeSingle()
  // error → throw new Error("account_interests"); return data?.interests ?? null
}
export async function writeAccountInterests(userId: string, ids: readonly string[]): Promise<void> {
  // db().rpc("set_account_interests", { p_user: userId, p_interests: [...ids] })
  // error → throw new Error("account_interests")
}
```
Create `src/lib/auth/interests.ts`:
```ts
import "server-only";
// The My interests loader. In src/lib/auth because session code may never import it (accounts-separation).
export async function loadInterestsView(): Promise<InterestsView> {
  return loadInterests({
    available: accountEnv().available,
    auth: await authPort(),
    proxyCheck: (await headers()).get(PROXY_CHECK_HEADER),
    read: readAccountInterests,
    log: logEvent,
  });
}
```
Create `src/app/account/interests/actions.ts`:
```ts
"use server";
export async function saveInterests(_prev: InterestsSaveState, formData: FormData): Promise<InterestsSaveState> {
  const input = formData instanceof FormData ? formData.getAll(INTEREST_FIELD) : null;
  const r = await handleSaveInterests(
    { available: accountEnv().available, auth: await authPort(), write: writeAccountInterests, log: logEvent },
    input,
  );
  if (r.kind === "signed_out") redirect(INTERESTS_PATH);
  return r;
}
```
- Exactly one export. No `try`, no `console.`, and no `formData.get(` or any other field read. The user id never comes from the request (R4).
- The action calls `getUser()` itself through the flow (R3). That's safe because Server Actions may write cookies, and the proxy (T03) has already refreshed on this POST.
- Signed out (sign-in ended elsewhere, account deleted, or the preview build) → `redirect(INTERESTS_PATH)`, and the page renders the signed-out (or unavailable) view.
- `next.config.ts` is unchanged: its `/account/:path*` rule already sends `private, no-cache, no-store, max-age=0, must-revalidate` for `/account/interests` (R15).

## Files
- Create: `src/lib/auth/interests.ts`, `src/app/account/interests/actions.ts`, `src/app/account/interests/interests-routes.test.ts`
- Modify: `src/lib/db/accounts.ts`

## Steps
1. Write `src/app/account/interests/interests-routes.test.ts` (cases below) and watch it fail.
2. Implement the db functions, the loader and the action.
3. `npm run check`, `npm test`, `npm run build`.
4. With local Supabase and `npm run dev` (`.env.local` with the local URL, the secret key and `SUPABASE_PUBLISHABLE_KEY`), smoke-check from a signed-in tester with psql. There's no UI yet: confirm that the build has no type errors on `rpc("set_account_interests", …)`. The full manual flow is in T07.

## Tests
File `src/app/account/interests/interests-routes.test.ts` (source tests; `server-only` modules can't be imported by Vitest). Use the `read` and `fnBody` helpers from `account-routes.test.ts`.
- "actions are async functions only": `actions.ts` starts with `"use server"`, and the `^export .*` lines are exactly one, matching `/^export async function saveInterests\(/`.
- "AT11: reads only the interest field": `actions.ts` contains `formData.getAll(INTEREST_FIELD)` exactly once. It contains neither `formData.get(` nor `user_id`, `userId` or `getAll("`.
- "AT9: signed out redirects to the screen": `actions.ts` matches `/if \(r\.kind === "signed_out"\) redirect\(INTERESTS_PATH\);/`, has exactly one `redirect(`, contains no `try {`, and ends the function with `return r;`.
- "AT25: no console, no query": none of `actions.ts`, `src/lib/auth/interests.ts`, or the `readAccountInterests` / `writeAccountInterests` bodies in `src/lib/db/accounts.ts` contains `console.`, `searchParams`, `redirect(\`` (a template-literal redirect target) or `` logEvent(` `` (a template-literal event).
- "R22: fixed storage errors": the two db function bodies each contain `throw new Error("account_interests")` and nothing else after `new Error(`. Neither contains `error.message`.
- "R4: the row is the caller's": the `readAccountInterests` body contains `.eq("user_id", userId)` and `.maybeSingle()`. The `writeAccountInterests` body contains `rpc("set_account_interests", { p_user: userId, p_interests: [...ids] })`.
- "R5/D5: the page loader honours the proxy": `src/lib/auth/interests.ts` starts with `import "server-only"` and contains `(await headers()).get(PROXY_CHECK_HEADER)` and `loadInterests({`.
- "AT18: headers cover the screen": `const rules = await nextConfig.headers!()`. The rule with `source === "/account/:path*"` exists and has `Cache-Control` containing `private` and `no-store`. Also assert `INTERESTS_PATH.startsWith("/account/")` and that `INTERESTS_PATH` has exactly one segment after `/account/` (so `:path*` matches it).
- "the existing account action list is unchanged": `src/app/account/actions.ts` doesn't contain `saveInterests` (the action lives in its own file, so `account-routes.test.ts`'s "exactly 4 exports" still holds).

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/app/account` and `npm test` pass
- [ ] `npm run build` passes
- [ ] One commit on `feat/my-interests`: `T05: Data layer, loader and Save action`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The page, form and views (T06). The account page link (T07).
- Any change to `src/lib/auth/server.ts`, `src/proxy.ts` or `next.config.ts`.

## Notes / blocked reason
