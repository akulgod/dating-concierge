# T18: Setup solo-only mode in the UI

Feature: group-profiles
Status: done
Model: sonnet
Depends on: T12
Covers: AT22 (UI wiring), AT25 (hidden fields), AT35 (standard setup unchanged)

## Goal
`SetupFlow` can run as a 4-step solo setup that carries unnamed interest sets as hidden `mixIn` fields, with Back from the occasion step handed to the host. The landing shell can show the nav again (`useSetupClosed`) and is exported as `SetupShell` for other hosts. The setup on `/`, the dead ends and results is unchanged.

## Context to read first
- `CLAUDE.md` ("Setup answers never go in a URL"; the setup lives in React state inside `SetupLauncher`; bottom nav hidden during setup; "A module that sets an `on*={…}` prop must be `\"use client\"`")
- `src/app/setup/setup-flow.tsx`, `choice-screen.tsx` (`onBack` optional), `src/app/create-form.tsx`, `src/app/shell/landing-shell.tsx`
- `src/app/setup/setup-copy.test.ts`, `src/app/shell/landing-shell.test.ts`, `src/app/accounts-separation.test.ts` (session files `S` include `setup/`, `create-form.tsx`, `landing-shell.tsx`)
- `src/lib/core/setup-flow.ts`, `src/lib/core/mix-in.ts` (T12)

## Design (copied from plan.md)
- `SetupFlow({ prefill, fromCode, mixIn }: { prefill?: SetupPrefill; fromCode?: string; mixIn?: { sets: readonly (readonly string[])[]; onBack(): void } })`:
  - `useReducer(setupReducer, prefill, (p) => initialFlow(p, localDate(new Date()), { soloOnly: mixIn !== undefined }))`;
  - `const stepLabel = stepIndicator(s.step, s.soloOnly);`
  - occasion `ChoiceScreen` gets `onBack={mixIn?.onBack}` (undefined on `/`, so no Back button there, as today);
  - `CreateForm` gets `mixIn={mixIn ? mixIn.sets.map(encodeMixIn) : undefined}`;
  - `SetupLauncher` is unchanged and never passes `mixIn`.
- `CreateForm` gains `mixIn?: readonly string[]`. After the `fields` hidden inputs and before `fromCode`, it renders `{mixIn?.map((v, i) => <input key={`mix-${i}`} type="hidden" name={MIX_IN_FIELD} value={v} />)}`. With `mixIn` undefined, the rendered form is identical to today's.
- `landing-shell.tsx`:
  - keep `SetupOpenedContext` and `useSetupOpened` exactly as they are;
  - add `const SetupClosedContext = createContext<(() => void) | null>(null);` and `export function useSetupClosed(): () => void { return useContext(SetupClosedContext) ?? noop; }`;
  - in `Shell`, `const closed = useCallback(() => setSetupOpen(false), []);` and wrap the children in `<SetupClosedContext value={closed}>` inside the existing provider;
  - `export const SetupShell = LandingShell;` with a comment: "The same shell for another screen that hosts the setup: the nav hides while it's open and the screen resets when hidden."
  - The file still never says "account".

## Files
- Modify: `src/app/setup/setup-flow.tsx`, `src/app/create-form.tsx`, `src/app/shell/landing-shell.tsx`, `src/app/setup/setup-copy.test.ts`, `src/app/shell/landing-shell.test.ts`

## Steps
1. Add the source tests; see them fail.
2. Implement; `npx vitest run src/app/setup src/app/shell src/app/create-copy.test.ts src/app/accounts-separation.test.ts src/app/client-handlers.test.ts src/lib/core/setup-flow.test.ts`; `npm run check`; `npm run build`.
3. Locally, check that `/` still runs five steps with Who and no Back on the occasion step (M18).

## Tests
`src/app/setup/setup-copy.test.ts` (add):
- "solo-only mode is opt-in": `setup-flow.tsx` contains `{ soloOnly: mixIn !== undefined }`, `stepIndicator(s.step, s.soloOnly)`, `onBack={mixIn?.onBack}` and `mixIn={mixIn ? mixIn.sets.map(encodeMixIn) : undefined}`. The `SetupLauncher` body (from `export function SetupLauncher` to `export function SetupFlow`) contains no `mixIn`.
- "AT25 the sets go only as hidden chip fields": `create-form.tsx` contains `type="hidden" name={MIX_IN_FIELD} value={v}` and imports `MIX_IN_FIELD` from `@/lib/core/mix-in`. Neither `setup-flow.tsx` nor `create-form.tsx` contains `profile`, `friend` (case-insensitive) or `name=` built from a set.
- "no URL, history or storage": `setup-flow.tsx` and `create-form.tsx` contain none of `useRouter`, `router.`, `history.`, `useSearchParams`, `localStorage`, `sessionStorage`, `document.title`, `window.location`.

`src/app/shell/landing-shell.test.ts` (add):
- "the shell can show the nav again": `landing-shell.tsx` contains `export function useSetupClosed()`, `useCallback(() => setSetupOpen(false), [])`, `<SetupClosedContext value={closed}>` and `export const SetupShell = LandingShell;`.
- Every existing case passes unchanged (the opened context type, noop, the no-account and no-network bans).

Manual (for the PR, after T19): M9 (Friends mode shows "1 of 4" … "4 of 4" with no Who, and Back from the occasion returns to the selection) and M18 (`/` unchanged: "1 of 5", Who's coming?, no Back on the occasion step).

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` and `npm run build` pass
- [ ] One commit on `feat/group-profiles-plan`: `T18: Setup solo-only mode in the UI`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The Friends screen that hosts it (T19). Any change to `who-step.tsx` or the landing page.

## Notes / blocked reason
