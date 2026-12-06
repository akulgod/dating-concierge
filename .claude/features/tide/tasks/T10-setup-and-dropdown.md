# T10: Setup flow and area dropdown

Feature: tide
Status: done
Model: sonnet
Depends on: T03
Parallel group: D (with T07, T09, T11, T12; separate worktrees only)
Covers: R23, R36 (time selects), R43, R44, D11, A8, AT26 (dropdown), AT13, AT22 and AT23 (manual)

## Goal
The setup steps put their buttons in a bottom group:
- choice screens: "That's us" or "Lock it in" when shown, then Back;
- Where: Start, then Back.

The Who stepper's − and + stay side by side (A8). The time selects become Tide pills. The area dropdown becomes flat: solid `surface-raised`, `radius-md`, a 1.5px `line-strong` ring, and no shadow (D11).

## Context to read first
- `CLAUDE.md`: *Next 16 gotchas* ("Setup answers never go in a URL"; "Guard rapid client input with refs"; `"use client"` for `on*`).
- `.claude/features/tide/spec.md`: R36, R43, R44, D11, A8, AT26.
- `src/app/setup/choice-screen.tsx`, `who-step.tsx`, `when-step.tsx`, `day-step.tsx` (no change), `src/app/create-form.tsx`, `src/app/area-combobox.tsx`, `src/app/s/[code]/views/ui.tsx` (`ScreenActions`).
- Must stay green unchanged:
  - `src/app/area-combobox.test.ts`: `min-h-12`, `border-l-4`, `border-ink`, `bg-surface-sunken`; no `animate-`, `transition` or `duration-` in `area-combobox.tsx`; `{open && (<div …>` followed by a bare `<GoogleMapsLogo />`;
  - `src/app/setup/setup-copy.test.ts`: `onBack={mixIn?.onBack}` in `setup-flow.tsx`; the `#area` focus in `create-form.tsx`;
  - `src/app/create-copy.test.ts`, `src/app/create-mix-in.test.ts`.

## Design (copied from plan.md)
- **`ChoiceScreen`** (`choice-screen.tsx`):
  - new optional prop `actions?: ReactNode`;
  - root class becomes `flex w-full flex-1 flex-col items-center gap-6` (adds `flex-1`);
  - render order: step label `<p className="text-body-sm text-ink-muted">`, question `<h1 … className="text-title text-ink">`, the tile grid, `{children}`, then `{(actions || onBack) && (<ScreenActions>{actions}{onBack && <SecondaryButton onClick={onBack}>Back</SecondaryButton>}</ScreenActions>)}`;
  - the step label, heading focus, grid (`grid w-full grid-cols-2 gap-3`), tiles and `data-step` are unchanged.
- **`WhoStep`** (`who-step.tsx`):
  - the stepper stays in `children`. Its wrapper becomes `<div className="flex w-full flex-col items-center gap-4">` (unchanged), and the inner row `<div className="flex w-full items-center gap-6">` (adds `w-full`) holds the two `SecondaryButton`s and the count. Each button is a 58px full-height pill, and they share the row width (A8). `aria-label`s, `aria-live` and the `text-title` count are unchanged;
  - "That's us" moves out of `children` into `actions`: `actions={open ? (<PrimaryButton type="button" onClick={() => onChoose("group", n)}>{"That's us"}</PrimaryButton>) : undefined}`.
- **`WhenStep`** (`when-step.tsx`):
  - `selectClass = "min-h-12 w-full rounded-pill border-[1.5px] border-line-strong bg-surface-raised px-5 py-3 text-body text-ink transition-colors duration-(--dur-instant) ease-out focus:border-ink"`;
  - the two `TimeSelect`s and the error stay in `children`;
  - "Lock it in" moves to `actions={open ? (<PrimaryButton type="button" onClick={lockIn}>Lock it in</PrimaryButton>) : undefined}`;
  - `lockIn`, `isValidWindow` and the error copy are unchanged.
- **`DayStep`**: no change (Back comes through `ChoiceScreen`).
- **`CreateForm`** (`create-form.tsx`):
  - `<form … className="flex w-full flex-1 flex-col items-center gap-6">` (was `gap-4`; adds `flex-1`);
  - the step label, `AreaCombobox` and hidden inputs stay;
  - `<ScreenActions>` wraps the Start `PrimaryButton` and the Back `SecondaryButton` (text, `disabled` and pending label "Starting…" unchanged).
- **`AreaCombobox`** dropdown (`area-combobox.tsx`, the `below` `<div hidden={!open} …>`): `absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-md border-[1.5px] border-line-strong bg-surface-raised`.
  - Removed: `border-2` and `shadow-(--shadow-card)`.
  - Options, active marker, logo foot (`border-t-2 border-line`) and the status region are unchanged. Add no animation.

## Files
- Modify: `src/app/setup/choice-screen.tsx`, `src/app/setup/who-step.tsx`, `src/app/setup/when-step.tsx`, `src/app/create-form.tsx`, `src/app/area-combobox.tsx`
- Create: `src/app/setup/setup-tide.test.ts`

## Steps
1. Write `setup-tide.test.ts` and watch it fail.
2. Make the changes. Keep every handler body and `dispatch` call byte-identical.
3. Run `npm run check`, `npm test` and `npm run build`.
4. `npm run dev`. Step through occasion, Who (open the stepper), When (custom, invalid window) and Which day?, and Where with suggestions open and closed. Buttons sit at the bottom, and the dropdown is flat with a ring and the logo at its foot. Record in the notes.

## Tests
`src/app/setup/setup-tide.test.ts` (source):
- **"AT26/D11: the area dropdown is flat and solid"**:
  - `area-combobox.tsx` contains `rounded-md border-[1.5px] border-line-strong bg-surface-raised`;
  - it matches neither `/shadow-/` nor `/bg-glass|backdrop-blur/`;
  - it doesn't contain `border-2 border-line-strong`.
- **"R43: choice screens end with one bottom group"**: `choice-screen.tsx` contains `actions?: ReactNode`, `<ScreenActions>`, `{actions}` and `flex w-full flex-1 flex-col items-center gap-6`, and `{actions}` comes before `>Back<`.
- **"A8: the Who stepper stays side by side"**:
  - `who-step.tsx` contains `flex w-full items-center gap-6`, `aria-label="Fewer people"`, `aria-label="More people"` and `aria-live="polite" className="text-title text-ink"`;
  - `"That's us"` appears inside the `actions={` expression, not in `children` (`src.indexOf("actions={") < src.indexOf("That's us")`).
- **"R36: time selects are pills"**: `when-step.tsx` contains `rounded-pill border-[1.5px] border-line-strong bg-surface-raised` and `focus:border-ink`, and contains neither `rounded-md` nor `border-2`. `Lock it in` comes after `actions={`.
- **"R43: Start and Back sit at the bottom of Where"**: `create-form.tsx` contains `<ScreenActions>` once. Within the slice from `<ScreenActions>` to `</ScreenActions>`, `type="submit"` appears, and `Back` appears after it.
- **"R43: no nav while setup is open"**: none of the four files contains `AppNav` or `BottomNav`. This duplicates the guard in `shell-scan.test.ts`, kept local for clarity.

Manual (PR): M1 state 2 (every setup step, light and dark, 320 and 390), M10 (logo at the dropdown foot only while it has options), M11 thumb-first.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes, including `area-combobox.test.ts` and `setup-copy.test.ts` unchanged
- [ ] `npm run build` passes
- [ ] One commit: `T10: Setup flow and area dropdown`
- [ ] `Status:` set to `done`

## Out of scope
- `setup-flow.tsx` (T03 did `SetupLauncher`; `SetupFlow` needs no change).
- `TextInput` classes (T04).
- The friends planner's setup host (T11).

## Notes / blocked reason
Manual dev-server walkthrough not done (no dev server allowed); left for the PR manual checks M1, M10, M11. No files outside the list touched.
