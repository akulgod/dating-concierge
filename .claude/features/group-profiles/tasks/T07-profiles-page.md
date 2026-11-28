# T07: Friends & groups page, actions and list

Feature: group-profiles
Status: done
Model: sonnet
Depends on: T04, T06
Covers: AT1 (screen, copy), AT13 (signed-out view), AT15 (page states), AT17 (no query, no console)

## Goal
`/account/profiles` renders every state (unavailable, couldn't check, load failed, signed out, signed in) and, when signed in, the two sections with rows or empty prompts. The two Server Actions exist and are wired to the flows. Add/edit/delete UI comes in T08; the bottom nav in T09.

## Context to read first
- `CLAUDE.md` (Next 16 gotchas: `cacheComponents` and Suspense, never `'use cache'` on per-person views; `"use server"` files export async functions only; a module with `on*={…}` must be `"use client"`; Navigated-away pages stay in the DOM)
- `src/app/account/interests/page.tsx`, `actions.ts`, `interests-view.tsx`, `load-failed.tsx`, `interests-routes.test.ts`, `interests-copy.test.ts` (copy these patterns)
- `src/app/account/plans/actions.ts` (`refresh()` from `next/cache`)
- `src/app/account/views/*` (`SignedOutView`, `UnavailableView`, `UnreachableView`, `ReloadOnRestore`)
- `src/lib/auth/profiles.ts`, `src/lib/flows/profiles.ts` (T04), `src/lib/core/profiles.ts` (T03)

## Design (copied from plan.md)
`src/app/account/profiles/page.tsx`:
- `export const metadata = { title: "Friends & groups · Swipe it out" };`
- A static shell with exactly the My interests `<main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">`, an inner `<div className="flex w-full max-w-sm flex-col items-center gap-6">` and `<Suspense fallback={<p className="text-body text-ink-muted">Loading…</p>}><ProfilesScreen /></Suspense>`.
- No `AppShell` yet (T09 adds it). No cache directive.
- `ProfilesScreen` awaits `loadProfilesView()` and switches:
  - unavailable → `<UnavailableView />`;
  - unreachable → `<UnreachableView retryHref={PROFILES_PATH} />`;
  - load_failed → `<ProfilesLoadFailedView />`;
  - signed_out → `<SignedOutView googleFailed={v.googleFailed} next="profiles" extra="Sign in to save friends and groups." />`;
  - signed_in → `<ProfilesView profiles={v.profiles} />`.

`src/app/account/profiles/load-failed.tsx` (server component): `ScreenHeader title="Friends & groups"`; `<p role="alert" className="text-body text-ink">` "Couldn't load your friends and groups right now. Please try again."; `<PrimaryLink href="/account/profiles" prefetch={false}>Try again</PrimaryLink>`; the "Back to your account" link (as in My interests).

`src/app/account/profiles/profiles-view.tsx` (server component): `<ReloadOnRestore />`, `<ScreenHeader title="Friends & groups" />`, `<ProfilesList profiles={profiles} />`, then the "Back to your account" link (`href="/account" prefetch={false}`, same classes as My interests).

`src/app/account/profiles/profiles-list.tsx` (`"use client"`):
- `ProfilesList({ profiles }: { profiles: ProfileRow[] })` re-keys on hide, like `InterestsForm`:
  ```ts
  const [generation, setGeneration] = useState(0);
  useLayoutEffect(() => () => setGeneration((g) => g + 1), []);
  return <List key={generation} profiles={profiles} />;
  ```
- `List` uses `splitProfiles(profiles)` and renders two sections, Friends then Groups. Each is `<section aria-labelledby="friends-heading">` / `"groups-heading"` with an `<h2 id=… className="text-row-title text-ink">` reading "Friends" / "Groups", then either:
  - `<ul className="flex w-full flex-col gap-2 text-left">` with one `<li key={p.id}>` per row showing `<p className="text-body text-ink">{profileLine(p)}</p>`, or
  - the empty prompt `<p className="text-body-sm text-ink-muted">` "No friends saved yet." / "No groups saved yet.".
- In this task, rows have no Edit/Delete and the sections have no Add button (T08 adds them).

`src/app/account/profiles/actions.ts` (`"use server"`, exactly two exports):
```ts
export async function saveProfile(_prev: ProfileActionState, formData: FormData): Promise<ProfileActionState> {
  const r = await handleSaveProfile(
    { available: accountEnv().available, auth: await authPort(), create: createProfile, update: updateProfile, log: logEvent },
    { id: formData.get(PROFILE_FIELDS.id), kind: formData.get(PROFILE_FIELDS.kind), name: formData.get(PROFILE_FIELDS.name), interests: formData.getAll(PROFILE_FIELDS.interest) },
  );
  if (r.kind === "signed_out") redirect(PROFILES_PATH);
  if (r.kind === "saved" || r.kind === "not_found") refresh();
  return r;
}
export async function deleteProfile(_prev: ProfileActionState, formData: FormData): Promise<ProfileActionState> {
  // handleDeleteProfile with remove: deleteProfileRow (import { deleteProfile as deleteProfileRow } from "@/lib/db/profiles"),
  // input { id: formData.get(PROFILE_FIELDS.id) }; signed_out → redirect(PROFILES_PATH); deleted | not_found → refresh(); return r.
}
```
No try/catch (the flows catch their own errors). No `console.`, no `searchParams`, no template-literal redirect.

## Files
- Create: `src/app/account/profiles/page.tsx`, `actions.ts`, `profiles-view.tsx`, `profiles-list.tsx`, `load-failed.tsx`, `profiles-routes.test.ts`, `profiles-copy.test.ts`

## Steps
1. Write the two source tests; see them fail.
2. Implement; `npx vitest run src/app/account src/app/client-handlers.test.ts src/app/design-system-scan.test.ts`; `npm run check`; `npm run build` (the route must build under Cache Components).
3. If you can run the app locally: sign in as a password tester and open `/account/profiles` (M1 without the nav).

## Tests
`src/app/account/profiles/profiles-routes.test.ts` (source reads, like `interests-routes.test.ts`):
- "actions are two async functions only": the file starts with `"use server"`; exactly two `export` lines, `export async function saveProfile(` and `export async function deleteProfile(`.
- "reads only the profile fields": `saveProfile` reads `formData.get(PROFILE_FIELDS.id)`, `.kind`, `.name` and `formData.getAll(PROFILE_FIELDS.interest)`; neither action contains `user_id`, `userId`, `formData.get("` or `getAll("`.
- "signed out redirects to the screen": each action contains `if (r.kind === "signed_out") redirect(PROFILES_PATH);`; there are exactly 2 `redirect(` calls; no `try {`.
- "AT17 no console, no query": none of `actions.ts`, `page.tsx`, `src/lib/auth/profiles.ts`, `src/lib/db/profiles.ts` or `src/lib/flows/profiles.ts` contains `console.`, `searchParams`, ``redirect(` `` or ``logEvent(` ``.
- "fixed storage errors": every `new Error(` in `src/lib/db/profiles.ts` is `new Error("account_profiles")`; the file has no `error.message` and no `select("*")`.
- "every query is the caller's": in `src/lib/db/profiles.ts`, the count of `.eq("user_id", userId)` is ≥ the count of `.from("account_profiles")`; both rpc calls pass `p_user: userId`; `name_key` is never selected (the `select(` string is exactly `"id, kind, name, interests"`).
- "the loader honours the proxy": `src/lib/auth/profiles.ts` starts with `import "server-only"` and contains `(await headers()).get(PROXY_CHECK_HEADER)` and `loadProfiles({`.
- "headers cover the screen": as in My interests, the `/account/:path*` rule has `private` and `no-store`, and `PROFILES_PATH` is one segment under `/account/`.

`src/app/account/profiles/profiles-copy.test.ts`:
- "AT1 title and sections": `page.tsx` contains `Friends & groups · Swipe it out`; `profiles-view.tsx` contains `title="Friends & groups"` and `<ReloadOnRestore />`; `profiles-list.tsx` contains `"Friends"`, `"Groups"`, `No friends saved yet.`, `No groups saved yet.`, `profileLine(`, `splitProfiles(`.
- "AT15 page views": `page.tsx` contains `loadProfilesView()`, `<UnavailableView />`, `<UnreachableView retryHref={PROFILES_PATH} />`, `<ProfilesLoadFailedView />`, `<SignedOutView googleFailed={v.googleFailed} next="profiles"`, `<ProfilesView profiles={v.profiles} />` and `<Suspense`; no `use cache`.
- "AT13 signed out shows no profile hint": the signed_out branch's `extra` is exactly `"Sign in to save friends and groups."`.
- "load-failed copy": `load-failed.tsx` contains `Couldn't load your friends and groups right now. Please try again.`, `role="alert"`, `href="/account/profiles"`, `prefetch={false}`, `Try again`, `Back to your account`; and no `"use client"`, `<form` or `cookies`.
- "hidden page resets": `profiles-list.tsx` starts with `"use client"` and contains `useLayoutEffect(() => () => setGeneration((g) => g + 1), []);`.
- "client-safe imports": `profiles-list.tsx` contains none of `@/lib/auth`, `@/lib/db`, `@/lib/flows`, `console.`, `localStorage`, `sessionStorage`, `searchParams`.

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` and `npm run build` pass
- [ ] One commit on `feat/group-profiles`: `T07: Friends & groups page, actions and list`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The editor, delete confirmation and notices (T08). The nav and `AppShell` (T09). Separation scans (T10).

## Notes / blocked reason
- Touched outside the list: `src/app/account/views/unreachable.tsx` (`retryHref` type now also allows `"/account/profiles"`; typed routes reject the literal otherwise).
- The task's "feat/group-profiles" branch name was not used: the commit is on `claude/brave-gauss-9h4bb6` as instructed.
