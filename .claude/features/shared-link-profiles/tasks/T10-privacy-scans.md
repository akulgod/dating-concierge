# T10: Privacy wiring and separation scans

Feature: shared-link-profiles
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T07, T09
Covers: AT10, AT19, AT20, AT22, AT23, AT28 (config and scans); manual M7

## Goal
`/f/…` responses are `no-store` and `noindex`; analytics reports `/f/[code]`; source scans prove the friend route reads no sign-in, cookie or session code, session/setup/LLM/Places/My Plans code never reference link modules, and link code logs only fixed names.

## Context to read first
- `CLAUDE.md` (principles 6 and 7; "Account sign-in is read only under `/account`"; "The proxy matches exactly …")
- `next.config.ts`, `src/app/account/profiles/profiles-routes.test.ts` (imports `next.config` in a test)
- `src/lib/core/mask-analytics-url.ts` + test, `src/app/analytics.tsx`
- `src/app/accounts-separation.test.ts` (helpers `dir`, `one`, `hits`, the `S` list, `PROFILE_NEEDLES`)
- The link files from T03 to T09

## Design (copied from plan.md)
`next.config.ts` `headers()` gains, after the `/s/:code/:path*` entries, with a comment ("Friend links are capability URLs too: never cached or indexed."):
```ts
{ source: "/f/:code", headers: [
  { key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" } ] },
{ source: "/f/:code/:path*", headers: [ …the same three… ] },
```
`src/lib/core/mask-analytics-url.ts`: also `replace(/\/f\/[^/?#]+/g, "/f/[code]")` before dropping the query; update the comment ("Session links and friend links are capability URLs").

`src/app/accounts-separation.test.ts`, new `describe` block or new `it`s at the end:
```ts
const LINK_NEEDLES = ["profile-links", "friend-link", "profile_link", "check_profile_link", "save_profile_link",
  "remove_profile_link", "create_profile_ask", "FRIEND_LINK", "friendLinkPath", "/f/[code]"];
const FRIEND_ROUTE = [...dir("src/app/f"), one("src/lib/flows/friend-link.ts"), one("src/lib/db/friend-link.ts"),
  one("src/lib/core/profile-links.ts")];
```
- "shared-link-profiles: session, setup, LLM, Places and My Plans code never reference friend links": `hits(S, LINK_NEEDLES)` is `[]`; also over My Plans files (`core/my-plans.ts`, `db/my-plans.ts`, `auth/my-plans.ts`, `plan-seat.ts`, `flows/plan-seat.ts`, `db/plan-snapshot.ts`, `flows/my-plans*.ts`, `src/app/account/plans/**`) and llm-call-log files (`db/llm-calls.ts`, `flows/llm-call-log.ts`, `core/llm-call-log.ts`) → `[]`.
- "shared-link-profiles: the friend route never reads the sign-in, cookies or sessions": `hits(FRIEND_ROUTE, ["@/lib/auth", "@supabase/ssr", "core/account", "next/headers", "cookies(", "headers(", "getUser(", "@/lib/session-view", "@/lib/participant", "db/sessions", "create-session", "@/app/s/[code]/actions", '@/app/actions"', "@/app/shell", "@/app/setup", "db/profiles", "flows/profiles", "db/profile-links", "flows/profile-links", "user_id"])` is `[]`.
- "shared-link-profiles: the friend route imports only the tile and button components from session views": every `@/app/s/[code]/views/<x>` import in `src/app/f/**` has `<x>` in `["ui", "pick-tile"]`.
- "shared-link-profiles: the friend route never reads a profile name": `hits([one("src/lib/db/friend-link.ts")], ["name", ".from(", "account_profiles"])` is `[]`.
- "shared-link-profiles: link code logs only fixed names": over `FRIEND_ROUTE`, `src/lib/db/profile-links.ts`, `src/lib/flows/profile-links.ts`, `src/app/account/profiles/link-actions.ts`, `link-row.tsx`, `ask-friend.tsx`, `link-share.tsx`: no `console.`, `.message`, `JSON.stringify(err`; and `logEvent(` appears only in `src/app/f/[code]/actions.ts`, `src/app/f/[code]/page.tsx` and `src/app/account/profiles/link-actions.ts` as the injected `log: logEvent` (assert `hits(files, ["logEvent("])` is `[]`).
- "shared-link-profiles: the proxy still matches only the four account screens": the existing A2 test stays as is (do not add `/f`); add `expect(one("src/proxy.ts").text).not.toContain("/f")`.
- "shared-link-profiles: account and session code never import the friend page": `hits([...dir("src/app/account"), ...dir("src/app/s"), ...dir("src/lib/auth")], ["@/app/f/"])` is `[]`.
- "shared-link-profiles: the setup still receives only chip-id sets": the existing group-profiles tests on `friends-planner.tsx` and `toMixInSets` stay green (no change; AT20 relies on them).

`src/app/f/friend-link-privacy.test.ts` (new):
- "AT10 headers": import `next.config` (as `profiles-routes.test.ts` does), `await nextConfig.headers!()`; the entries for `/f/:code` and `/f/:code/:path*` each have `Cache-Control` containing `private` and `no-store`, `Referrer-Policy: same-origin` and `X-Robots-Tag: noindex, nofollow`.
- "AT10 no cookies": none of the non-test source files under `src/app/f` (skip `*.test.ts`, which name these words themselves) contains `cookies`, `Set-Cookie` or `set-cookie`.

`src/lib/core/mask-analytics-url.test.ts` (add):
- "AT23 masks a friend link": `"https://x.app/f/AbC123xyz789"` → `"https://x.app/f/[code]"`; `"/f/AbC123xyz789?x=1#y"` → `"/f/[code]"`; `"https://x.app/s/Ab12/f/Cd34"` → `"https://x.app/s/[code]/f/[code]"`; existing cases unchanged.

AT22 needs no new code: `src/app/s/[code]/views/plan-swap-ui.test.ts` "AT20: no promise words" must still pass, and this task's commit message body notes that it ran.

## Files
- Create: `src/app/f/friend-link-privacy.test.ts`
- Modify: `next.config.ts`, `src/lib/core/mask-analytics-url.ts`, `src/lib/core/mask-analytics-url.test.ts`, `src/app/accounts-separation.test.ts`

## Steps
1. Write the tests; see the new ones fail (headers, mask).
2. Implement the config and mask changes. If a scan finds a real hit in earlier tasks' files, fix the file (not the scan) when the hit is a real breach; if the needle is too broad (e.g. a harmless word), narrow the needle and say why in the commit message.
3. `npx vitest run src/app src/lib/core`; `npm run check`; `npm test`; `npm run build`.
4. Manual check M7 from `plan.md` if you can run the app; otherwise leave it for the PR.

## Tests
As listed under Design; every `it` name starts with the AT it proves where there is one (AT10, AT19 for the friend-route scan, AT23, AT28 for the reference scans).

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` and `npm run build` pass (including `plan-swap-ui.test.ts`)
- [ ] One commit on `feat/shared-link-profiles`: `T10: Privacy wiring and separation scans`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `auth:check` and CLAUDE.md (T11).

## Notes / blocked reason
All scans passed on first run with no needle changes; no earlier file needed fixing. `plan-swap-ui.test.ts` ran green in the full suite (AT22). M7 left for the PR.
