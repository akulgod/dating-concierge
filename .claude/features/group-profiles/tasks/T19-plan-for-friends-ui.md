# T19: Plan for friends on Friends & groups

Feature: group-profiles
Status: todo
Model: sonnet
Depends on: T13, T14, T18 (and PR 1's T08, T09)
Covers: AT20, AT21, AT22, AT23, AT25, AT30 (UI); end-to-end AT24 with T14 to T17

## Goal
A signed-in holder with at least one profile taps "Plan for friends", selects 1 to 5 profiles, taps "Next", and runs the 4-step setup on the same screen. The nav and the edit controls are hidden throughout. Submitting Where creates a solo session with the selected profiles' interests as unnamed sets and lands on its picks screen.

## Context to read first
- `CLAUDE.md` (bottom nav per page; "The landing page resets to setup-closed whenever Next hides it"; Navigated-away pages stay in the DOM; Guard rapid client input with refs; "Setup answers never go in a URL")
- `src/app/account/profiles/page.tsx`, `profiles-list.tsx`, `profile-editor.tsx` (T07 to T09)
- `src/app/shell/landing-shell.tsx` (`SetupShell`, `useSetupOpened`, `useSetupClosed`; T18), `src/app/shell/app-nav.tsx`, `src/app/page.tsx` (how `/` passes `nav`)
- `src/app/setup/setup-flow.tsx` (`SetupFlow` with `mixIn`; T18), `src/lib/core/friends-plan.ts` (T13), `src/lib/core/profiles.ts`
- `src/app/s/[code]/views/pick-tile.tsx`, `ui.tsx`
- `src/app/shell/shell-pages.test.ts`, `shell-scan.test.ts`

## Design (copied from plan.md)
- `page.tsx`: replace `<AppShell current="/account/profiles">…</AppShell>` with `<SetupShell nav={<AppNav current="/account/profiles" />}>…</SetupShell>`. Imports: `{ AppNav } from "@/app/shell/app-nav"`, `{ SetupShell } from "@/app/shell/landing-shell"`. The `<main>` and `<Suspense>` are unchanged inside it.
- `profiles-list.tsx` (`List`):
  - `const [plan, dispatch] = useReducer(planReducer, PLAN_LIST); const opened = useSetupOpened(); const closed = useSetupClosed();`
  - `plan.mode === "list"`: today's UI. Above the sections, `{showPlanButton(profiles) && <PrimaryButton type="button" onClick={() => { setEditing(null); setConfirming(null); setNotice(null); opened(); dispatch({ type: "start" }); }}>Plan for friends</PrimaryButton>}`.
  - Otherwise render only `<FriendsPlanner profiles={profiles} state={plan} dispatch={dispatch} onCancel={() => { dispatch({ type: "cancel" }); closed(); }} />`, with no sections, editor, Add, Edit, Delete or notices.
- `src/app/account/profiles/friends-planner.tsx` (new, `"use client"`), the only account file that imports `@/app/setup/setup-flow`:
  - `state.mode === "select"`:
    - `<h2 ref={headingRef} tabIndex={-1} className="text-title text-ink">Who are you planning for?</h2>` (focused on mount, as `ChoiceScreen` does);
    - then, for friends and then groups (`splitProfiles(profiles)`), a labelled group (`role="group" aria-label="Friends"` / `"Groups"`, shown only when non-empty) of `PickTile`s: `emoji` `"🙂"` for a friend, `"👥"` for a group, `label={p.name}`, `selected={state.selected.includes(p.id)}`, `disabled={state.full && !state.selected.includes(p.id)}`, `onToggle={() => dispatch({ type: "toggle", id: p.id })}`;
    - `{state.full && <p className="text-body-sm text-ink-muted">Up to 5 at a time.</p>}`;
    - `<PrimaryButton type="button" disabled={state.selected.length === 0} onClick={() => dispatch({ type: "next", profiles })}>Next</PrimaryButton>`;
    - `<SecondaryButton type="button" onClick={onCancel}>Cancel</SecondaryButton>`.
  - `state.mode === "setup"`: `<SetupFlow mixIn={{ sets: state.sets, onBack: () => dispatch({ type: "back" }) }} />`, with no other props and nothing else.
  - No router, history, storage, title, fetch or logging.
- Leaving the page re-keys `SetupShell` (Activity hide), so coming back shows list mode with the nav. `ProfilesList`'s own re-key also stays.
- The action and redirect are `createSession`'s own (inside `CreateForm`). The account page never reads its response or any participant cookie.

## Files
- Create: `src/app/account/profiles/friends-planner.tsx`, `src/app/account/profiles/profiles-plan.test.ts`
- Modify: `src/app/account/profiles/page.tsx`, `src/app/account/profiles/profiles-list.tsx`, `src/app/shell/shell-pages.test.ts`

## Steps
1. Write `profiles-plan.test.ts` and update `shell-pages.test.ts`; see them fail.
2. Implement; `npx vitest run src/app/account src/app/shell src/app/client-handlers.test.ts src/app/design-system-scan.test.ts src/app/accounts-separation.test.ts`; `npm run check`; `npm run build`.
3. Run M8 to M12 and M15 to M17 locally if you can (needs local Supabase and a password tester; a Google key is optional, since without it the session is curated).

## Tests
`src/app/account/profiles/profiles-plan.test.ts` (source reads):
- "AT20 button only with profiles": `profiles-list.tsx` contains `showPlanButton(profiles) &&`, `Plan for friends`, `opened();` and `dispatch({ type: "start" })`, and it calls `opened()` before `dispatch({ type: "start" })` in that handler.
- "AT20 selection hides everything else": in `profiles-list.tsx`, the `plan.mode === "list"` branch is the only one that renders `Add a friend`, `Edit`, `Delete` or `<ProfileEditor` (assert the non-list branch's slice contains none of them and contains `<FriendsPlanner`).
- "AT21 selection copy and limits": `friends-planner.tsx` contains `Who are you planning for?`, `Up to 5 at a time.`, `disabled={state.selected.length === 0}`, `disabled={state.full && !state.selected.includes(p.id)}`, `"Next"`, `"Cancel"`, `<PickTile`.
- "AT21 cancel shows the nav": `profiles-list.tsx` contains `dispatch({ type: "cancel" }); closed();`.
- "AT22 Back from the occasion returns to the selection": `friends-planner.tsx` contains `onBack: () => dispatch({ type: "back" })`.
- "AT25 only chip-id sets reach the setup": `friends-planner.tsx` has exactly one `<SetupFlow` and it's `<SetupFlow mixIn={{ sets: state.sets, onBack: () => dispatch({ type: "back" }) }} />`; the file has no `fromCode`, `prefill` or `createSession`.
- "AT23 the page resets when left": `page.tsx` contains `<SetupShell nav={<AppNav current="/account/profiles" />}>` and `</SetupShell>`, and no `AppShell`.
- "no URL, history or storage": neither file contains `useRouter`, `router.`, `history.`, `location.`, `localStorage`, `sessionStorage`, `document.title`, `fetch(`, `console.` or `logEvent`.
- "client modules": `friends-planner.tsx` starts with `"use client"`.

`src/app/shell/shell-pages.test.ts`:
- The Friends & groups entry and its "renders the shell around everything" case now expect `<SetupShell nav={<AppNav current="/account/profiles" />}>` / `</SetupShell>` instead of `AppShell`.
- "the nav is outside Suspense" accepts `<SetupShell` for this page (order: `<SetupShell`, `<main`, `<Suspense`, `</Suspense>`, `</main>`, `</SetupShell>`).

Manual (for the PR; numbered as in plan.md):
- M8: The button shows only with ≥ 1 profile. Selection mode shows "Who are you planning for?" with the nav gone and no Edit/Delete/Add. With 5 of 6 selected, the sixth is disabled and "Up to 5 at a time." shows. Next is disabled at 0. Cancel shows the list and the nav.
- M9: Next → "1 of 4" occasion → When? "2 of 4" → Which day? "3 of 4" → Where "4 of 4", no Who's coming?. Back from the occasion step returns with the selection kept. The URL, history and tab title never change.
- M10: Open the setup to When?, tap browser back (or open `/` in the same tab), then come back to Friends: list mode with the nav.
- M11: Submit Where: the browser lands on `/s/<code>` picks, showing "We'll mix in the interests of 2 saved friends and groups.".
- M12: The create POST (DevTools → Network) goes to `/account/profiles` with no query and holds only the setup fields and `mixIn` values (`eat,games`, `parks`): no name, profile id or user id.
- M15: Select Sam (Eat), Next; edit Sam to Parks in another tab; submit Where in the first tab. psql `select mix_in from sessions order by created_at desc limit 1` shows `[["eat"]]` (before picks).
- M16: In DevTools, change a `mixIn` hidden value to `bowling` and submit: "Something went wrong. Try again?", the answers are kept, no new session row, no log line.
- M17: Open the new session link in another browser: the full screen with only the occasion.

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` and `npm run build` pass
- [ ] One commit on `feat/group-profiles-plan`: `T19: Plan for friends on Friends & groups`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Separation scans and docs (T20). Pre-selecting profiles on Swipe again (spec out of scope).

## Notes / blocked reason
