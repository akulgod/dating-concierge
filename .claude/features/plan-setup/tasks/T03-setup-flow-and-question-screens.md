# T03: Setup flow reducer, choice screen and When step

Feature: plan-setup (PR 1)
Status: done
Model: sonnet
Depends on: T01
Covers: AT2, AT3, AT5 and AT6 (UI), AT67 (3 steps)

## Goal
Add the pure step reducer for the setup and the two question screens it uses: a generic one-tap `ChoiceScreen` (used for Occasion) and the `WhenStep` with the Pick my own panel. Nothing is mounted yet; T04 wires them in.

## Context to read first
- `CLAUDE.md` (*Design system*: tokens only, the global focus ring, no `className` props on components, "use client" for `on*` props; *Next 16 gotchas*)
- `.claude/features/plan-setup/spec.md`: R1–R5, R7, *Fixed lists*, *Proposed copy*
- `src/lib/core/setup.ts` (T01)
- `src/app/s/[code]/views/pick-tile.tsx` (`PickTile`: reuse it unchanged), `ui.tsx` (`PrimaryButton`, `SecondaryButton`), `text-field.tsx` (input styling to copy for `<select>`)
- `.claude/features/design-system/reference/components/PickTile.md`
- `src/app/design-system-scan.test.ts`, `src/app/client-handlers.test.ts` (the rules your files must pass)

## Design (copied from plan.md)
`src/lib/core/setup-flow.ts`:
```ts
export const SETUP_STEPS = ["occasion", "when", "where"] as const;
export type FlowState = { step: number; occasion: OccasionId | null; when: WhenAnswer | null; area: string };
export type FlowAction =
  | { type: "occasion"; id: OccasionId } | { type: "when"; when: WhenAnswer }
  | { type: "area"; text: string } | { type: "back" };
export function initialFlow(prefill?: SetupPrefill): FlowState;   // step 0; answers from prefill, else null/null/""
export function setupReducer(s: FlowState, a: FlowAction): FlowState;
//   occasion / when: set that answer, step + 1 (capped at SETUP_STEPS.length - 1), later answers kept
//   area: set text, step unchanged
//   back: step - 1, never below 0; answers untouched
export function stepIndicator(step: number): string;   // `${step + 1} of ${SETUP_STEPS.length}`
export function setupFormFields(s: FlowState): Record<string, string> | null;
//   null unless occasion and when are set; else
//   { occasion, when: "none" | <block id> | "custom" } plus, for custom only, timeStart: String(start), timeEnd: String(end)
```

`src/app/setup/choice-screen.tsx` ("use client"):
- `ChoiceScreen({ stepLabel, question, options, selectedKey, onChoose, onBack, children })`:
  - `options: { key: string; emoji: string; label: string }[]`
  - `selectedKey: string | null`
  - `onChoose(key: string): void`
  - `onBack?: () => void`
  - `children?: ReactNode`
- Layout, in a `flex w-full flex-col items-center gap-6` wrapper with `data-step` set to the step label:
  1. `<p className="text-body-sm text-ink-muted">{stepLabel}</p>`
  2. `<h1 ref={headingRef} tabIndex={-1} className="text-title text-ink">{question}</h1>`, focused in a `useEffect` on mount (AT3: focus moves to the next question)
  3. `<div role="group" aria-label={question} className="grid w-full grid-cols-2 gap-3">` with one `PickTile` per option (`emoji`, `label`, `selected={key === selectedKey}`, `onToggle={() => onChoose(key)}`)
  4. `children`
  5. when `onBack` is set: `<SecondaryButton onClick={onBack}>Back</SecondaryButton>`

`src/app/setup/when-step.tsx` ("use client"):
- `WhenStep({ stepLabel, value, onChoose, onBack })`, with `value: WhenAnswer | null`, `onChoose(w: WhenAnswer)` and `onBack(): void`.
- It renders a `ChoiceScreen` with `question="When are we doing this?"` and 7 options, keyed by block id, `"none"` and `"custom"`:
  - each block: `label = `${b.label} · ${formatWindow(b.start, b.end)}``, e.g. "Brunch o'clock · 11 AM – 2 PM" (user decision 2026-11-21: one label per tile, `PickTile` unchanged);
  - `NOT_SURE`;
  - `PICK_OWN`.
- `selectedKey`: from `value` (`block.id`, `"none"` or `"custom"`), **or** `"custom"` while the panel is open.
- Choosing a block → `onChoose({ kind: "block", id })` at once. Choosing `"none"` → `onChoose({ kind: "none" })` at once. Choosing `"custom"` → opens the panel (local state) and does **not** call `onChoose`. The panel starts open when `value?.kind === "custom"`.
- Panel (the `children` of the ChoiceScreen):
  - two labelled native `<select>`s, `id="time-from"` with label "From" and `id="time-until"` with label "Until". Each has the 48 `TIME_OPTIONS` as `<option value={min}>{formatTime(min)}</option>`. Defaults are 1140 and 1320, or `value.start` / `value.end` when custom. Style them with the same classes as `TextInput`'s input (`min-h-12 w-full rounded-md border-2 border-line-strong bg-surface-raised px-4 py-3 text-body text-ink`);
  - a `PrimaryButton type="button"` "Lock it in". On tap: if `isValidWindow(from, until)`, call `onChoose({ kind: "custom", start: from, end: until })`. Otherwise show `<p role="alert" className="text-body-sm text-danger">Pick between 1 and 12 hours.</p>` and stay. The error clears when either select changes.

## Files
- Create: `src/lib/core/setup-flow.ts`
- Create: `src/lib/core/setup-flow.test.ts`
- Create: `src/app/setup/choice-screen.tsx`
- Create: `src/app/setup/when-step.tsx`
- Create: `src/app/setup/setup-copy.test.ts`

## Steps
1. Write `setup-flow.test.ts` and `setup-copy.test.ts` first and watch them fail.
2. Implement the reducer, then the two components. Use tokens only: no palette colours, `white`/`black`, hex, `dark:` or opacity-faded text.
3. Run `npx vitest run src/lib/core/setup-flow.test.ts src/app/setup/setup-copy.test.ts`, `npm test` (the design-system scan and client-handlers tests include `src/app/setup/`) and `npm run check`.

## Tests
`src/lib/core/setup-flow.test.ts`:
- "AT67: three steps in PR 1": `SETUP_STEPS` equals `["occasion","when","where"]`. `stepIndicator(0) === "1 of 3"`, `stepIndicator(2) === "3 of 3"`.
- "choosing moves on": from `initialFlow()`, `{type:"occasion", id:"birthday"}` → step 1, occasion "birthday". Then `{type:"when", when:{kind:"block", id:"night"}}` → step 2.
- "AT2: back keeps answers": after occasion + when, two `back`s → step 0 with occasion "birthday" and when `{block night}` still set. Choosing `"birthday"` again → step 1 with `when` unchanged.
- "back never goes below 0": `back` at step 0 → step 0.
- "area": `{type:"area", text:"Pune"}` sets `area`, keeps `step`.
- "prefill": `initialFlow({ occasion: "date", when: { kind: "none" }, area: "Pune" })` → step 0, `occasion "date"`, `when {kind:"none"}`, `area "Pune"`.
- "form fields":
  - `setupFormFields` is `null` with no occasion or no when;
  - block → `{ occasion: "birthday", when: "night" }` (no time keys);
  - none → `{ occasion, when: "none" }`;
  - custom 1260/120 → `{ occasion, when: "custom", timeStart: "1260", timeEnd: "120" }`.
- "AT67: no group size in PR 1": no result of `setupFormFields` has a `groupSize` key.

`src/app/setup/setup-copy.test.ts` (source scan, like `create-copy.test.ts`):
- "AT3: tiles are buttons and the heading takes focus": `choice-screen.tsx` contains `<PickTile`, `tabIndex={-1}`, `.focus(` and `role="group"`.
- "copy: When": `when-step.tsx` contains `When are we doing this?`, `"From"`, `"Until"`, `Lock it in` and `Pick between 1 and 12 hours.`, and uses `formatWindow` and `TIME_OPTIONS`.
- "AT6: the error is an alert": `when-step.tsx` contains `role="alert"` and `isValidWindow`.
- "R7: no URL or storage": none of the files under `src/app/setup/` contains `useRouter`, `router.`, `history.`, `useSearchParams`, `localStorage`, `sessionStorage`, `document.title` or `window.location`.

Manual (for the PR; run after T04 mounts the flow):
- **M2 (AT2):**
  1. On `/`, tap Start, then Birthday, then Night out.
  2. On Where, tap Back twice. Expected: Occasion shows with Birthday ticked.
  3. Tap Birthday. Expected: When shows with Night out ticked.
- **M3 (AT3):**
  1. Use only the keyboard: Tab to a tile and press Enter. Expected: the next screen shows, and focus is on its question.
  2. With VoiceOver/TalkBack on, the question and each tile label are announced.
- **M4 (AT5, AT6):**
  1. Pick my own, 9:00 PM to 2:00 AM, Lock it in. Expected: Where shows.
  2. Back, then try 7 PM to 7:30 PM, 7 PM to 7 PM, and 7 AM to 7:30 PM. Expected: each shows "Pick between 1 and 12 hours." and stays on When.
  3. 7 PM to 8 PM and 7 AM to 7 PM. Expected: accepted.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/setup-flow.test.ts src/app/setup/setup-copy.test.ts` passes
- [ ] `npm test` passes (including the design-system scan and client-handlers tests)
- [ ] One commit on the feature branch: `T03: setup flow reducer and question screens`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Mounting the flow, the Where step and the landing page (T04).
- The Who's coming step (PR 2, T17).
- Changing `PickTile`.

## Notes / blocked reason
Closing the panel when a block or Not sure is chosen while it is open (local state). The 2 lint warnings are pre-existing (not in these files). No files outside the list touched.
