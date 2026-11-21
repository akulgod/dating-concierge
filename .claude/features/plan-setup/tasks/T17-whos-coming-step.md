# T17: Who's coming step; group size required

Feature: plan-setup (PR 2)
Status: done
Model: sonnet
Depends on: T16
Covers: AT1 (full), AT4, AT56 (UI, N part), AT57 (UI), AT8 (required)

## Goal
The setup becomes four steps: Occasion, Who's coming, When, Where ("1 of 4" to "4 of 4"). The Who step sets the group size, the Where step posts it, and the server now requires it.

## Context to read first
- `.claude/features/plan-setup/spec.md`: R2, R4, R37, R44, *Fixed lists* (Who's coming), *Proposed copy* ("Who's coming?", "That's us")
- `src/lib/core/setup-flow.ts` and test (T03), `src/app/setup/setup-flow.tsx` (T04), `src/app/setup/choice-screen.tsx`, `src/app/setup/setup-copy.test.ts`
- `src/lib/core/setup.ts` (T16: `parseSetup` group size, `SetupPrefill.groupSize`)

## Design (copied from plan.md)
- `setup-flow.ts`:
  - `SETUP_STEPS = ["occasion", "who", "when", "where"] as const`.
  - `type WhoTile = "me" | "two" | "double" | "group"`; `FlowState.who: { tile: WhoTile; size: number } | null`.
  - Action `{ type: "who"; tile: WhoTile; size: number }` sets `who` and moves to step + 1. Later answers are kept.
  - `initialFlow(prefill)` maps `prefill.groupSize`: 1 → `{me,1}`, 2 → `{two,2}`, 4 → `{double,4}`, 3/5/6 → `{group,n}`, null → `who: null`.
  - `setupFormFields` returns null unless `who` is set, and adds `groupSize: String(who.size)`.
  - Export `WHO_TILES = [{ key: "me", emoji: "🙋", label: "Just me", size: 1 }, { key: "two", emoji: "👯", label: "The two of us", size: 2 }, { key: "double", emoji: "💑💑", label: "Double date", size: 4 }, { key: "group", emoji: "🎉", label: "A group", size: null }]`.
  - Export `stepGroupSize(n: number, delta: 1 | -1): number`, clamped to 3..6.
- `src/app/setup/who-step.tsx` ("use client"): `WhoStep({ stepLabel, value, onChoose, onBack })`.
  - A `ChoiceScreen` with `question="Who's coming?"` and the four tiles. Selected = `value?.tile`, or `"group"` while the stepper is open.
  - me / two / double call `onChoose(tile, size)` at once.
  - group opens a panel (the ChoiceScreen children):
    - a `SecondaryButton` "−" (`aria-label="Fewer people"`), disabled at 3;
    - `<p aria-live="polite" className="text-title text-ink">{n}</p>`;
    - a `SecondaryButton` "+" (`aria-label="More people"`), disabled at 6;
    - `PrimaryButton type="button"` "That's us" → `onChoose("group", n)`.
  - The stepper starts at `value.size` when `value?.tile === "group"`, else 3.
- `setup-flow.tsx` renders `WhoStep` for `"who"`.
- `setup.ts` `parseSetup`: `groupSize` that is `null` → **null** (now required). This removes T16's temporary default.

## Files
- Modify: `src/lib/core/setup-flow.ts`, `src/lib/core/setup-flow.test.ts`
- Create: `src/app/setup/who-step.tsx`
- Modify: `src/app/setup/setup-flow.tsx`, `src/app/setup/setup-copy.test.ts`
- Modify: `src/lib/core/setup.ts`, `src/lib/core/setup.test.ts`, `src/lib/flows/create-session.test.ts` (default `groupSize: "2"`)

## Steps
1. Update the tests:
   - "AT67: three steps in PR 1" becomes "four steps": `"1 of 4"` … `"4 of 4"`;
   - the step-index expectations shift by one after occasion;
   - T16's "absent means 2" becomes "absent → null";
   - the `create-session.test.ts` default input posts `groupSize: "2"`.
2. Add the tests below, implement, then `npm test`, `npm run check` and `npm run build`.

## Tests
`setup-flow.test.ts`:
- "four steps": `SETUP_STEPS` and `stepIndicator(0) === "1 of 4"`, `stepIndicator(3) === "4 of 4"`.
- "AT4: stepper bounds": `stepGroupSize(3, -1) === 3`, `stepGroupSize(6, 1) === 6`, `stepGroupSize(3, 1) === 4`.
- "who moves on and is kept on back": choose `{double, 4}` → step 2. Then `back` → step 1 with `who` kept.
- "AT56: pre-fill N": `initialFlow({ …, groupSize: 4 })` gives `who {double,4}`; 5 → `{group,5}`; 1 → `{me,1}`; null → null.
- "form fields carry the size": with all answers set, `groupSize: "4"`.

`setup.test.ts`: "group size required": `groupSize: null` → `parseSetup` returns null.

`setup-copy.test.ts`: "copy: Who": `who-step.tsx` contains `Who's coming?`, `That's us`, `Just me`, `The two of us`, `Double date`, `A group`, `aria-live="polite"` and `disabled=`.

Manual (for the PR):
- **M10 (AT1, AT56, AT57):**
  1. Start, then Birthday ("1 of 4"), then Double date ("2 of 4"), then Night out ("3 of 4"), then type Pune ("4 of 4"), then Start. Expected: the share screen shows "🎂 Birthday · 4 people · 7 PM – 1 AM".
  2. From that session's results, as a guest, tap Swipe again. Expected: Birthday, Double date, Night out and "Pune" are pre-selected.
  3. Change Who to A group, then + three times (6), then That's us. Edit Where to "Mumbai" and Start. Expected: the new summary says 6 people, and the area line shows Mumbai.
- **M11 (AT4):** tap A group. Expected: 3 is shown and − does nothing. + reaches 6 and stops. That's us with 5 → the summary says 5 people.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] One commit on the feature branch: `T17: Who's coming step`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Session screens for groups (T18, T19). Pre-selecting a size from the occasion (spec *Later*).

## Notes / blocked reason
Done. Deviation: the "copy: Who" test checks the tile labels in `setup-flow.ts` (where `WHO_TILES` lives, per the design) rather than `who-step.tsx`. Existing `setup.test.ts` default raw input now posts `groupSize: "2"`. The first screen has no Back (unchanged); Who has Back to Occasion.
