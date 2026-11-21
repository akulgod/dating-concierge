# T04: Setup launcher: landing, Where step, dead ends

Feature: plan-setup (PR 1)
Status: done
Model: sonnet
Depends on: T03. **PR #12 must be merged into `main` and this branch rebased on it before starting** (user decision 2026-11-21).
Covers: AT1 (UI, PR 1 variant), AT9, AT10 (URL part), AT58 (no URL), AT60, AT67 (UI)

## Goal
Mount the setup. `SetupLauncher` opens `SetupFlow` (Occasion → When → Where) from the landing page and from the not-found, expired and full screens. The Where step is today's `CreateForm`, which now posts the answers as hidden fields to the unchanged `createSession` action.

## Context to read first
- `CLAUDE.md` (*Design system*; *Next 16 gotchas*: "use client" for `on*` props, the cookie path, and that views stream in)
- `.claude/features/plan-setup/spec.md`: R1, R2, R6, R7, R37 (last bullet)
- `src/lib/core/setup-flow.ts`, `src/app/setup/choice-screen.tsx`, `src/app/setup/when-step.tsx` (T03), `src/lib/core/setup.ts` (T01)
- `src/app/create-form.tsx`, `src/app/page.tsx`, `src/app/actions.ts` (`createSession`, `CreateState`), `src/app/start-button.tsx`
- `src/app/s/[code]/views/dead-end.tsx`, `ui.tsx`
- `src/app/create-copy.test.ts`
- **PR #12 (area autocomplete), merged first:** `create-form.tsx` uses `<AreaCombobox … value onValueChange>`, which renders its own `placeId` hidden input. Keep `AreaCombobox` and all its attributes, and wire `value={area}` / `onValueChange={onAreaChange}`. Keep PR #12's `create-copy.test.ts` assertions (`<AreaCombobox`, `id="area"`, `name="area"`). Read `src/app/area-combobox.tsx` first.

## Design (copied from plan.md)
`src/app/setup/setup-flow.tsx` ("use client"):
- `SetupLauncher({ label, variant, prefill, fromCode, children })`:
  - `label: string`, `variant: "primary" | "secondary"`, `prefill?: SetupPrefill`, `fromCode?: string`, `children?: ReactNode`;
  - state `open` (`useState(false)`);
  - closed: `{children}`, then `PrimaryButton` or `SecondaryButton` (`type="button"`) with `label`, whose `onClick` sets `open`;
  - open: `<SetupFlow prefill={prefill} fromCode={fromCode} />` only; `children` are hidden.
- `SetupFlow({ prefill, fromCode })`:
  - `const [s, dispatch] = useReducer(setupReducer, prefill, initialFlow)`;
  - `SETUP_STEPS[s.step]`:
    - `"occasion"` → `<ChoiceScreen stepLabel={stepIndicator(s.step)} question="What's the occasion?" options={OCCASIONS.map(o => ({ key: o.id, emoji: o.emoji, label: o.label }))} selectedKey={s.occasion} onChoose={(id) => dispatch({ type: "occasion", id })} />` (no Back on the first step);
    - `"when"` → `<WhenStep … value={s.when} onChoose={(when) => dispatch({ type: "when", when })} onBack={() => dispatch({ type: "back" })} />`;
    - `"where"` → `<CreateForm stepLabel={stepIndicator(s.step)} fields={setupFormFields(s) ?? {}} area={s.area} onAreaChange={(text) => dispatch({ type: "area", text })} onBack={() => dispatch({ type: "back" })} fromCode={fromCode} />`.
  - No router, history, search params, storage or title changes (R7, D14).
- `src/app/create-form.tsx` (`CreateForm`):
  - new props `{ stepLabel: string; fields: Record<string, string>; area: string; onAreaChange(text: string): void; onBack(): void; fromCode?: string }`;
  - the local `useState` for `area` is removed (the flow owns it, so it survives Back);
  - keep `useActionState(createSession, { error: null })`;
  - render, in order:
    1. `<p className="text-body-sm text-ink-muted">{stepLabel}</p>`;
    2. PR #12's `<AreaCombobox>` Where field with **unchanged** `id`, `name`, `label`, `placeholder`, `help` and `maxLength`, with `value={area}` and `onValueChange={onAreaChange}`. Its `placeId` hidden input comes along unchanged;
    3. one `<input type="hidden" name={k} value={v} />` per `fields` entry;
    4. `{fromCode && <input type="hidden" name="fromCode" value={fromCode} />}`;
    5. today's submit `PrimaryButton` ("Start" / "Starting…");
    6. `<SecondaryButton onClick={onBack} disabled={pending}>Back</SecondaryButton>`.
  - The submit is disabled while pending or when `fields` is empty.
  - The server error shows in the field as today, and every answer is kept (R6).
- `src/app/page.tsx` (landing): `<SetupLauncher label="Start" variant="primary"><ScreenHeader size="hero" emoji="🎲" title="Can't decide what to do?" subtitle="Swipe it out." /></SetupLauncher>`. `<CreateForm />` is no longer rendered directly.
- `dead-end.tsx`: in `DeadEnd`, replace `<PrimaryLink href="/">Start a new one</PrimaryLink>` with `<SetupLauncher label="Start a new one" variant="primary">` wrapping the `ScreenHeader`, with no prefill and no `fromCode` (AT60). Keep the three views' titles and subtitles unchanged.
- **Until T07 lands, the server ignores the new hidden fields**, so creating a session keeps working after this task.

## Files
- Create: `src/app/setup/setup-flow.tsx`
- Modify: `src/app/create-form.tsx`
- Modify: `src/app/page.tsx`
- Modify: `src/app/s/[code]/views/dead-end.tsx`
- Modify: `src/app/create-copy.test.ts`, `src/app/setup/setup-copy.test.ts`

## Steps
1. Update the tests below first and watch the new ones fail.
2. Implement `setup-flow.tsx`, then `create-form.tsx`, `page.tsx` and `dead-end.tsx`.
3. Run `npm test`, `npm run check` and `npm run build`. With `npm run dev`, walk through M1 and M6.

## Tests
`src/app/create-copy.test.ts` (keep every existing assertion except where stated):
- Keep "AT1: label, placeholder, helper", "AT2: maxLength 60", "AT1: no required attribute" and "R7: no location API" unchanged. They still read `create-form.tsx`.
- Replace "page uses the form" with "landing opens the setup". `page.tsx` contains `<SetupLauncher label="Start"`, and contains neither `<CreateForm` nor `<StartButton`.
- "Where step posts the answers": `create-form.tsx` contains `type="hidden"`, `name="fromCode"`, `Object.entries(fields)` and `onBack`.
- Keep "fromCode is a hidden input" (`start-button.tsx`) for now; T06 removes `start-button.tsx` and moves it.

`src/app/setup/setup-copy.test.ts` (add):
- "copy: Occasion": `setup-flow.tsx` contains `What's the occasion?`, `stepIndicator(` and `OCCASIONS`.
- "AT9/AT58: no storage or URL": the existing R7 scan also covers `setup-flow.tsx` (it scans the whole folder). Also check `create-form.tsx` has no `localStorage`, `sessionStorage`, `history.` or `useRouter`.
- "AT60: dead ends open an empty setup": `dead-end.tsx` contains `<SetupLauncher label="Start a new one"`, and doesn't contain `prefill=` or `href="/"`.

Manual (for the PR):
- **M1 (AT1, PR 1 variant; AT67 UI):**
  1. On `/`, tap Start. Expected: "1 of 3", "What's the occasion?" and 6 tiles.
  2. Tap Birthday. Expected: "2 of 3", When.
  3. Tap Night out. Expected: "3 of 3", Where, with no Next button anywhere and no Who's coming screen.
  4. Type "Pune" and tap Start. Expected: the share screen of a new session.
- **M6 (AT9, AT58, AT60):**
  1. On Where with answers chosen, reload. Expected: the landing page; Start opens Occasion with nothing selected.
  2. Through every step, the address bar stays `/` with no query or fragment.
  3. Open `/s/doesNotExist12`, tap Start a new one. Expected: an empty Occasion screen.
  4. Do the same on an expired link.
- **M5 (AT8, answers kept):** with DevTools, edit the hidden `occasion` input to `wedding` and submit. Expected: "Something went wrong. Try again?" on Where, and Back shows the earlier answers. (Run after T07.)

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] One commit on the feature branch: `T04: setup launcher on landing and dead ends`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Server validation (T07), results Swipe again (T06), summary line (T05).
- Area autocomplete behaviour (PR #12).

## Notes / blocked reason

No deviations. Landing and dead ends mount SetupLauncher; CreateForm is now the Where step. start-button.tsx untouched (T06 removes it). M1/M5/M6 manual checks not run (no browser here).
