# T11: My Plans screen: list, Invite, Remove

Feature: my-plans
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T10
Covers: AT1, AT2, AT4 (Plans tab current), AT47 (rendered title), AT9, AT10, AT11, AT14 (signed out), AT33, AT35 (no prefetch, no-store)

## Goal
`/account/plans` shows the holder's saved plans in Upcoming and Past by the device date, with live rows (title, area, status, Invite, Remove) and ended rows (title, outcome, Remove with confirmation), every load state, and the Plans tab current.

## Context to read first
- `CLAUDE.md` (design system and components; `AppShell` per page outside `<Suspense>`; Cache Components: request-time work inside `<Suspense>`; "Navigated-away pages stay in the DOM"; ref guards; `"use client"` for `on*` props)
- `src/app/account/interests/page.tsx`, `interests-view.tsx`, `load-failed.tsx`, `actions.ts` (the sub-screen pattern to copy)
- `src/app/account/views/signed-out.tsx` (T10 props `extra`, `next`), `unreachable.tsx`, `unavailable.tsx`
- `src/app/s/[code]/views/ui.tsx`, `share-controls.tsx` (`ShareControls code showStart={false}`)
- `src/lib/auth/my-plans.ts` (`loadPlansView`), `src/lib/flows/my-plans.ts` (`PlansView`, `handleRemovePlan`), `src/lib/core/my-plans.ts` (`splitPlans`, `inviteFor`, `PlanRowData`, `PlansActionState`, `PLANS_PATH`), `src/lib/core/plan-day.ts` (`localDate`)
- `src/app/shell/shell-pages.test.ts` (add this page)

## Design (copied from plan.md)
- `src/app/account/plans/page.tsx`: `export const metadata = { title: "My Plans · Swipe it out" }`; `<AppShell current="/">` (the Plans tab is current here) → the same `<main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">` and `max-w-sm` column as the interests page → `<Suspense fallback={<p className="text-body text-ink-muted">Loading…</p>}>` → `PlansScreen`, which awaits `loadPlansView()` and switches:
  - `unavailable` → `<UnavailableView />`; `unreachable` → `<UnreachableView retryHref="/account/plans" />` (add `"/account/plans"` to its prop union); `load_failed` → `<PlansLoadFailedView />`;
  - `signed_out` → `<SignedOutView googleFailed={v.googleFailed} next="plans" extra={v.pendingSave ? "Sign in to save this plan." : "Sign in to see plans you've saved."} />`;
  - `signed_in` → `<PlansList rows={v.rows} notice={v.notice} />`.
  No `"use cache"`.
- `src/app/account/plans/load-failed.tsx`: `ScreenHeader title="My Plans"`, `<p role="alert" className="text-body text-ink">We couldn't load your plans. Try again.</p>`, `<PrimaryLink href="/account/plans" prefetch={false}>Try again</PrimaryLink>`.
- `src/app/account/plans/plans-view.tsx` (`"use client"`), `PlansList({ rows, notice })`:
  - `ScreenHeader title="My Plans"`; the privacy line `<p className="text-body-sm text-ink-muted">Only you can see this list. Nobody in a plan can tell you saved it. After a plan ends, we keep its day, time and matches here until you remove it or delete your account.</p>`.
  - One notice `<p role="status">` showing the latest of: the cookie `notice` (`plan_saved` → "Saved to My Plans.", `plan_already` → "Already in My Plans.", `plan_save_failed` → "That save didn't go through. Go back to the plan and tap Save again.") or the action state (`removed` with `live: true` → "Removed from My Plans. The plan itself isn't affected."; `failed` → "That didn't work. Try again."; `limited` → "Too many tries. Try again in a while."). An action result replaces the cookie notice.
  - `today = useSyncExternalStore(subscribe, () => localDate(new Date()), () => null)`; while null render `<p className="text-body text-ink-muted">Loading…</p>` in place of the sections.
  - No rows → `<p className="text-body text-ink">No saved plans yet. Tap Save to My Plans in any plan you're in.</p>` and `<PrimaryLink href="/" prefetch={false}>Start a plan</PrimaryLink>`.
  - Otherwise `splitPlans(rows, today)`; each non-empty section is `<section>` with `<h2 className="text-row-title text-ink">Upcoming</h2>` / `Past` and a `<ul>` of rows. An empty section isn't rendered.
  - One `const [state, action, pending] = useActionState(plansAction, { kind: "idle" })` for the whole list; every Remove submits a `<form action={action}>` with hidden `op=remove` and `id`; a `busy` ref blocks a second submit until `pending` is false.
  - Live row (`row.live`): `<p className="text-row-title text-ink">{row.title}</p>`, area `text-body-sm text-ink-muted` when non-null, status text ("Your turn" / "Waiting for the others" / "Results are in"); buttons: "Invite" (`SecondaryButton`, only when `inviteFor(row, section)` is non-null; toggles `<ShareControls code={invite} showStart={false} />` below the row), "Remove" (`SecondaryButton` submit, one tap).
  - Ended row: title; outcome text "No matches this time." (`none`) or "This plan ended before everyone finished." (`unfinished`); `matches` renders nothing extra yet (T12 adds Show matches); "Remove" → inline confirmation "Remove this plan? You can't get it back." with `DangerButton` "Remove" (submits) and `SecondaryButton` "Cancel" (closes).
  - No counts, names, ids other than the row id, or links to the session. Tokens-only classes.
- `src/app/account/plans/actions.ts` (`"use server"`): `export async function plansAction(_prev: PlansActionState, formData: FormData): Promise<PlansActionState>`: `input = { op: formData.get("op"), id: formData.get("id") }`; `op === "remove"` → `r = await handleRemovePlan({ available: accountEnv().available, auth: await authPort(), remove: removeSavedPlan }, input)`; `signed_out` → `redirect(PLANS_PATH)`; `removed` → `refresh()` (from `next/cache`) then return `r`; otherwise return `r`. `op === "open"` → `{ kind: "failed" }` (wired in T18).

## Files
- Create: `src/app/account/plans/page.tsx`, `plans-view.tsx`, `actions.ts`, `load-failed.tsx`, `src/app/account/plans/plans-copy.test.ts`
- Modify: `src/app/account/views/unreachable.tsx`, `src/app/shell/shell-pages.test.ts`

## Steps
1. Write `plans-copy.test.ts` and the `shell-pages.test.ts` entry; see them fail.
2. Build the page; `npx vitest run src/app`; `npm run check`; `npm run build`.
3. Run M1, M2, M6, M7, M8 locally (`scripts/cloud-supabase.sh` or local Supabase, a password tester); otherwise list them in the PR.

## Tests
`src/app/account/plans/plans-copy.test.ts` (source reads; plain names):
- "every copy string": `plans-view.tsx` contains each string from Design verbatim: the privacy line, the three save notices, the removed notice, "That didn't work. Try again.", "Too many tries. Try again in a while.", "Your turn", "Waiting for the others", "Results are in", "Invite", "Remove", "Remove this plan? You can't get it back.", "Cancel", "No matches this time.", "This plan ended before everyone finished.", the empty state and "Start a plan", "Upcoming", "Past".
- "signed-out lines": `page.tsx` contains `"Sign in to save this plan."`, `"Sign in to see plans you've saved."` and `next="plans"`.
- "load failure": `load-failed.tsx` contains "We couldn't load your plans. Try again.".
- "no counts or names on rows": `plans-view.tsx` doesn't contain `joined`, `groupSize`, `progress`, `participant`, `email`, `matchIds`.
- "never prefetched": every `PrimaryLink` / `Link` in `src/app/account/plans/*.tsx` has `prefetch={false}`.
- "client list, server page": `plans-view.tsx` starts with `"use client"`; `page.tsx` doesn't; `actions.ts` starts with `"use server"` and exports only `plansAction`; it calls `refresh()` only after `removed`.
- "the device date splits the list": `plans-view.tsx` contains `useSyncExternalStore` and `localDate(new Date())` and `splitPlans(`.

`src/app/shell/shell-pages.test.ts`: add `{ file: "src/app/account/plans/page.tsx", current: "/", loader: "loadPlansView" }` to `PAGES`, and a test "My Plans renders the shell with Plans current": the file contains `<AppShell current="/">` exactly once, `</AppShell>`, the `MAIN` string; the existing order and "one nav per screen" tests then cover it.

Existing to keep green: `src/app/accounts-separation.test.ts`, `src/app/client-handlers.test.ts`, `src/app/design-system-scan.test.ts`, `src/app/account/account-copy.test.ts`.

Manual (for the PR): M1, M2, M5 step 3 (Plans tab current), M6, M7, M8, and M10's `curl -I http://localhost:3000/account/plans` shows `private, no-store`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/app` passes; `npm test` and `npm run build` pass
- [ ] One commit on the feature branch: `T11: My Plans screen: list, Invite, Remove`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Show matches (T12); Open here (T18); the landing link (T13).

## Notes / blocked reason
Built as designed. Added a "Removed from My Plans." notice for a removed ended row (the design only specified the live text). Manual checks M1, M2, M5, M6, M7, M8, M10 not run here; list in the PR.
