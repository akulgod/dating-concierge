# T07: Save button on four session screens

Feature: my-plans
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T06
Covers: AT1 (UI part), AT2 (UI part), AT15

## Goal
A "Save to My Plans" button shows on the share, done (waiting), places waiting and results screens for every participant, identical whatever the sign-in state, and hands off to the account area on success.

## Context to read first
- `CLAUDE.md` (design system: tokens only, components have no `className` prop, `SecondaryButton`; "Guard rapid client input with refs"; a module that sets `on*={…}` must be `"use client"`; `picks-copy.test.ts` style copy tests)
- `src/app/s/[code]/save-action.ts` (T06 `startSave`), `src/lib/core/plan-handoff.ts` (`SAVE_HANDOFF_PATH`, `SaveStartState`)
- `src/app/s/[code]/views/share.tsx`, `waiting.tsx`, `waiting-pool.tsx`, `results.tsx`, `ui.tsx`
- `src/app/account/views/password-form.tsx` (useActionState + ref guard pattern)
- Copy tests that read these files: `async-swipe-copy.test.ts`, `group-copy.test.ts`, `places-copy.test.ts`, `plan-copy.test.ts`, `setup-summary.test.ts`, `plan-swap-ui.test.ts` (keep them green)

## Design (copied from plan.md)
- `src/app/s/[code]/views/save-button.tsx` (`"use client"`), `export function SaveButton({ code }: { code: string })`:
  - `const [state, action, pending] = useActionState(startSave.bind(null, code), { kind: "idle" } as SaveStartState)`.
  - `<form action={action} onSubmit={guard} className="w-full"><SecondaryButton type="submit" disabled={pending}>Save to My Plans</SecondaryButton></form>`; `guard` uses a `busy` ref reset when `pending` turns false (like `PasswordForm`).
  - `useEffect` on `state`: `ok` → `window.location.assign(SAVE_HANDOFF_PATH)` (a full navigation, so the hand-off route runs as a real request); `not_allowed` → `router.refresh()` (the server shows the right screen).
  - `limited` → `<p role="status" className="text-body-sm text-danger">Too many tries. Try again in a while.</p>`; `failed` → same element with "Something went wrong. Try again?".
  - The label never changes with sign-in state. The file never says "account" or "sign in".
- Placement (one `<SaveButton code={code} />` each):
  - `ShareView`: after `<ShareControls …/>`.
  - `WaitingView`: in all three branches, right before `<RefreshPoller />`.
  - `WaitingPoolView`: in all three branches, right before `<RefreshPoller />`.
  - `ResultsView`: in both branches (matches and no match), right before the `{nudge && …}` block, inside the `SetupLauncher` children (so it hides with the setup).
- Not anywhere else: not in `join.tsx`, `picks.tsx`, `picks-form.tsx`, `waiting-picks.tsx`, `swipe.tsx`, `swipe-deck.tsx`, `dead-end.tsx`, `page.tsx`.

## Files
- Create: `src/app/s/[code]/views/save-button.tsx`, `src/app/s/[code]/views/save-copy.test.ts`
- Modify: `src/app/s/[code]/views/share.tsx`, `waiting.tsx`, `waiting-pool.tsx`, `results.tsx`

## Steps
1. Write `save-copy.test.ts`; see it fail.
2. Build the button and place it; `npx vitest run src/app/s src/app/accounts-separation.test.ts src/app/client-handlers.test.ts src/app/design-system-scan.test.ts`; `npm run check`; `npm run build`.
3. Manual checks M1 and M2 from `plan.md` need T08–T11; list them in the PR.

## Tests
`src/app/s/[code]/views/save-copy.test.ts` (source reads; plain names):
- "the button says Save to My Plans and nothing about accounts": `save-button.tsx` starts with `"use client"`, contains `Save to My Plans`, `Too many tries. Try again in a while.`, `Something went wrong. Try again?`, `window.location.assign(SAVE_HANDOFF_PATH)`, `router.refresh()`, `useRef`; lower-cased it contains neither `account` nor `sign in`.
- "it shows on share, done, places waiting and results": `share.tsx` contains `<SaveButton code={code} />` once; `waiting.tsx` three times; `waiting-pool.tsx` three times; `results.tsx` twice.
- "it shows nowhere else": `join.tsx`, `picks.tsx`, `picks-form.tsx`, `waiting-picks.tsx`, `swipe.tsx`, `swipe-deck.tsx`, `dead-end.tsx`, `page.tsx` don't contain `SaveButton`.
- "it is the same for everyone": `save-button.tsx` takes only `code` (its props type is `{ code: string }`), and no view passes it anything else.
- Existing scans must pass: `accounts-separation.test.ts` ("session screens don't know about accounts"), `client-handlers.test.ts`, `design-system-scan.test.ts`.

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` and `npm run build` pass
- [ ] One commit on the feature branch: `T07: Save button on four session screens`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The hand-off route and My Plans (T09, T11). Moving any existing element.

## Notes / blocked reason
The button inlines its busy-ref guard instead of importing `guardSubmit`, because the import path contains "account" and the separation scan forbids that in session code. The form wrapper is `flex w-full flex-col items-center gap-2` so the status line sits under the button. M1 and M2 need T08-T11.
