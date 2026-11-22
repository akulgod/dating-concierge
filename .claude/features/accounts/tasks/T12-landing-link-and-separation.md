# T12: Landing link, analytics mask and separation scans

Feature: accounts
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T08 (the auth modules exist to scan for)
Parallel group: F (with T10)
Covers: AT1, AT2 (source), AT3 (source), AT4 (source), AT5 (source), AT14 (analytics part), AT42 (scan part); manual L9

## Goal
After this task:
- the landing page has a static "Account" link;
- analytics URLs never carry a query string or fragment;
- source scans prove that no session page, action, route or flow reads the sign-in, and that no OpenAI or Google Places code touches account data.

## Context to read first
- `CLAUDE.md`: principles 2–4 and 7; *Stack* (`/s/[code]`, `/area-suggestions`); *Design system* (tokens)
- `.claude/features/accounts/spec.md`: R1–R4, R11, R37, A1, A2
- `.claude/features/accounts/plan.md`: *UI → Landing page*, *Privacy enforcement*, P12, P16
- `src/app/page.tsx`, `src/lib/core/mask-analytics-url.ts` and its test, `src/app/places-privacy.test.ts` (scan pattern)

## Design (copied from plan.md)
- **`src/app/page.tsx`**: inside the existing column, after `</SetupLauncher>`, add `<Link href="/account" prefetch={false} className="inline-flex min-h-12 items-center text-body-sm text-ink-muted underline underline-offset-4">Account</Link>` (`import Link from "next/link"`). Nothing else changes. No cookie read, no import from `@/lib/auth` (R1, A1).
- **`maskAnalyticsUrl(url)`**: first replace `/\/s\/[^/?#]+/g` with `/s/[code]` (unchanged), then cut everything from the first `?` or `#`: `masked.split(/[?#]/, 1)[0]`. Update the comment: session codes, and since accounts also any query or fragment (a misrouted `?code=` or `#error=` from a sign-in redirect).

## Files
- Create: `src/app/accounts-separation.test.ts`
- Modify: `src/app/page.tsx`, `src/lib/core/mask-analytics-url.ts`, `src/lib/core/mask-analytics-url.test.ts`

## Steps
1. Write and extend the tests; see them fail.
2. Implement; `npm run check`, `npm test`, `npm run build` (`/` must stay static `○`; note the line).
3. Run L9 locally, or list it for the user.

## Tests
`src/lib/core/mask-analytics-url.test.ts` (keep every existing case; add):
- "drops the query": `https://x.app/?code=abc123` → `https://x.app/`.
- "drops a fragment": `https://x.app/account#error=access_denied` → `https://x.app/account`.
- "masks and drops": `https://x.app/s/AbCdEf12?swipe=1` → `https://x.app/s/[code]`.
- "plain paths unchanged": `https://x.app/account` → itself.
- If an existing case expects a query to survive, update it and note why under *Notes*.

File `src/app/accounts-separation.test.ts` (read sources with `readdirSync` / `readFileSync`, as in `places-privacy.test.ts`; exclude `*.test.ts`):
- Session-side files `S`:
  - everything under `src/app/s/`, `src/app/setup/`, `src/app/area-suggestions/`;
  - `src/app/actions.ts`, `src/app/page.tsx`, `src/app/create-form.tsx`, `src/app/area-combobox.tsx`, `src/app/use-area-suggestions.ts`, `src/app/analytics.tsx`, `src/app/layout.tsx`;
  - `src/lib/session-view.ts`, `src/lib/participant.ts`, `src/lib/ensure-pool.ts`, `src/lib/ensure-participant-deck.ts`, `src/lib/place-view-loader.ts`, `src/lib/photo-gate.ts`;
  - every file in `src/lib/flows/` except `account.ts` and `password-sign-in.ts`;
  - every file in `src/lib/db/` except `accounts.ts` and `client.ts`;
  - everything under `src/lib/places/` and `src/lib/llm/`.
- "AT4/R3: session code never reads the sign-in": no file in `S` contains any of `@/lib/auth`, `@supabase/ssr`, `flows/account`, `flows/password-sign-in`, `db/accounts`, `"acct`, `acct_notice`, `ACCOUNT_COOKIE`, `getUser(`, `auth.admin`.
- "AT2/R3: session code never names an account": no file in `S` contains `user_id`, `auth_user`, `auth.users`, `accountId` or `account_id`.
- "R37: no account data to OpenAI or Google Places": no file in `src/lib/llm/` or `src/lib/places/` imports `@/lib/auth`, `@/lib/core/account` or `@/lib/flows/account`.
- "AT1/A1: the landing page is static and links to the account": `src/app/page.tsx` contains `href="/account"`, `prefetch={false}` and `>Account<`; it contains none of `next/headers`, `cookies(`, `@/lib/auth`, `"use client"`.
- "AT5: session screens don't know about accounts": no file under `src/app/s/` contains (case-insensitive) `sign in`, `signed in`, `sign-in` or `account`. There are no hits today (checked at planning). If a legitimate hit appears later, record the file and line in *Notes* and narrow that one needle; don't drop the check.
- "A2: one proxy, only for /account": `src/middleware.ts` doesn't exist, and `src/proxy.ts`'s `matcher` literal is `["/account"]`.
- "account cookies never on a session path": no file in `src/` other than `src/lib/core/account.ts` and its test contains the literal `path: "/account"` and no file assigns an account cookie a `path: "/"` (search `src/lib/auth/` and `src/app/account/` for `path: "/"` → none).

Manual (local; list in the PR):
- **L9 Sessions unchanged while signed in (AT1–AT5):**
  1. Sign in on `/account` (L1).
  2. Open `/`: identical to a signed-out browser (compare with a private window). The "Account" link is there in both.
  3. Create a session, open the link in a private window (guest, never signed in), join, both swipe, both see results. No screen mentions accounts or sign-in.
  4. DevTools → Network on every `/s/…` request (page, Server Action POSTs, `card`, `photo`) and on `/area-suggestions`: the request `Cookie` header has no `acct` cookie.
  5. In SQL: `select count(*) from information_schema.columns where table_schema = 'public' and column_name ilike '%user%'` = 0.

## Done when
- [ ] `npx vitest run src/app/accounts-separation.test.ts src/lib/core/mask-analytics-url.test.ts` passes; `npm test` green
- [ ] `npm run check` and `npm run build` pass (`/` still static; noted)
- [ ] L9 run and noted, or listed for the user
- [ ] One commit on the feature branch: `T12: Landing link, analytics mask and separation scans`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The account page (T10, T11), CLAUDE.md (T13).

## Notes / blocked reason
- Existing mask test "masks it with a query string or hash" expected the query to survive; updated to expect it dropped (new R: query/fragment never leave the browser).
- Build: `/` still `○` (static). The Account link text is on one line so the scan's `>Account<` matches.
- L9 not run (needs local Supabase + browser); listed for the user.
