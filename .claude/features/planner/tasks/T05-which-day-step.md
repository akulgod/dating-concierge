# T05: Setup: the Which day? step (reducer and screen)

Feature: planner
Status: done
Model: sonnet
Depends on: T02
Covers: AT35, AT36 (flow and screen), AT41 (flow part), AT40 (setup has no URL or storage)

## Goal
The setup has five steps: occasion, who, when, **Which day?**, where. Which day? shows 8 tiles (7 dates from the device date plus "Not sure yet") only after a time was chosen. The Where form posts a `day` field. The server ignores that field until T06, so creating sessions keeps working at this commit.

## Context to read first
- `CLAUDE.md` (*Setup answers never go in a URL*; *Guard rapid client input with refs*; *A module that sets an `on*={…}` prop must be "use client"*; design-system rules)
- `src/lib/core/setup-flow.ts`, `src/lib/core/setup-flow.test.ts`
- `src/lib/core/setup.ts` (`SetupPrefill`, `WhenAnswer`, `NOT_SURE`)
- `src/lib/core/plan-day.ts` (T02: `DayAnswer`, `DAY_UNSURE`, `localDate`, `dayTiles`)
- `src/app/setup/setup-flow.tsx`, `src/app/setup/choice-screen.tsx`, `src/app/setup/when-step.tsx` (the pattern to copy), `src/app/setup/setup-copy.test.ts`
- `.claude/features/planner/spec.md` R27, R28, R33, A6, *Proposed copy*

## Design (copied from plan.md)
**`src/lib/core/setup.ts`**, the only change: `SetupPrefill` gains `day?: DayAnswer | null` (optional; absent = null), with `import type { DayAnswer } from "./plan-day"`.

**`src/lib/core/setup-flow.ts`:**
- `SETUP_STEPS = ["occasion", "who", "when", "day", "where"] as const`. `stepIndicator(i)` stays `${i + 1} of ${SETUP_STEPS.length}`, so it's now "n of 5".
- `FlowState` gains `day: DayAnswer | null`. `FlowAction` gains `{ type: "day"; day: DayAnswer }`.
- Reducer:
  - `"day"` → `{ ...s, day: a.day, step: 4 }`;
  - `"when"`: `a.when.kind === "none"` → `{ ...s, when: a.when, day: null, step: 4 }` (skip Which day?, drop its answer). Otherwise → `{ ...s, when: a.when, step: 3 }` (keep `day`);
  - `"back"`: `s.step === 4` → `step: s.when?.kind === "none" ? 2 : 3`; otherwise `Math.max(s.step - 1, 0)`. Answers are always kept;
  - `occasion`, `who` and `area` are unchanged.
- `initialFlow(prefill?: SetupPrefill, today: string = localDate(new Date()))` adds `day`:
  - `null` when `!prefill?.when || prefill.when.kind === "none"`;
  - else `prefill.day ?? null`, except a `{ kind: "date", day }` with `day < today` (ISO string compare) becomes `null` (R33).
- `setupFormFields(s)`:
  - returns null unless occasion, who and when are set **and** (`when.kind === "none"` or `day !== null`);
  - timed answers add `day: s.day.kind === "unsure" ? DAY_UNSURE : s.day.day`;
  - "Not sure yet" on When adds **no** `day` key.

**`src/app/setup/day-step.tsx`** (new, `"use client"`):
```tsx
export function DayStep({ stepLabel, value, onChoose, onBack }: {
  stepLabel: string; value: DayAnswer | null; onChoose: (d: DayAnswer) => void; onBack: () => void;
})
```
- `const [today] = useState(() => localDate(new Date()))`: computed once when the step mounts (R28: from the device date when the step shows).
- Options: `dayTiles(today).map((t) => ({ key: t.key, emoji: "📅", label: t.label }))` then `{ key: DAY_UNSURE, ...NOT_SURE }` (🤷 "Not sure yet"). That's exactly 8. The 📅 emoji is plan D-P7 / question 3: if the user picks option (b), use ☀️ for "Today", 🌙 for "Tomorrow" and 📅 for the rest.
- `selectedKey`: `value === null ? null : value.kind === "unsure" ? DAY_UNSURE : value.day`. A stored date not among the tiles selects nothing.
- `onChoose(key)`: `key === DAY_UNSURE ? { kind: "unsure" } : { kind: "date", day: key }`.
- Render `<ChoiceScreen stepLabel={stepLabel} question="Which day?" options={…} selectedKey={…} onChoose={…} onBack={onBack} />`.

**`src/app/setup/setup-flow.tsx`:** add `import { DayStep } from "./day-step"` and a `case "day":` between `"when"` and `"where"`:
`<DayStep stepLabel={stepLabel} value={s.day} onChoose={(day) => dispatch({ type: "day", day })} onBack={back} />`.
`useReducer(setupReducer, prefill, initialFlow)` is unchanged: the default `today` applies, and the flow renders only after the user taps (client only).

## Files
- Create: `src/app/setup/day-step.tsx`
- Modify: `src/lib/core/setup-flow.ts`, `src/lib/core/setup-flow.test.ts`, `src/lib/core/setup.ts` (type line only), `src/app/setup/setup-flow.tsx`, `src/app/setup/setup-copy.test.ts`

## Steps
1. Update `setup-flow.test.ts` and `setup-copy.test.ts` (below). Tests that encode four steps change to the new truth; nothing else is weakened. Run them and see them fail.
2. Implement the reducer, then `day-step.tsx`, then the `case "day"`.
3. `npx vitest run src/lib/core/setup-flow.test.ts src/app/setup/setup-copy.test.ts`, then `npm test` and `npm run check`.
4. Do manual check M8 (below) with `npm run dev` if you can run a browser; otherwise leave it for the PR.

## Tests
`src/lib/core/setup-flow.test.ts`. Keep every existing test, updating these:
- **"five steps"** (replaces "four steps"): `[...SETUP_STEPS]` equals `["occasion","who","when","day","where"]`; `stepIndicator(0) === "1 of 5"`, `stepIndicator(3) === "4 of 5"`, `stepIndicator(4) === "5 of 5"`.
- `afterTwo()` now ends at step 3. The existing "caps the step at the last one" becomes: `afterTwo().step === 3`. Dispatching `when` night again → 3. `day` unsure → 4. `day` again → 4.
- **"AT35: Which day? follows a time"**: occasion, who, `when {kind:"block",id:"dinner"}` → step 3 ("4 of 5"). `day {kind:"date",day:"2026-11-28"}` → step 4 ("5 of 5"). `back` → 3, with the day kept.
- **"AT35: Not sure yet skips Which day?"**: occasion, who, `when {kind:"none"}` → step 4 ("5 of 5"). `back` → 2. `back` → 1.
- **"AT36: keep and drop"**:
  - day `{kind:"date",day:"2026-11-28"}`, then `when {kind:"custom",start:1260,end:120}` → day unchanged, step 3;
  - day `{kind:"unsure"}`, then a block → still `{kind:"unsure"}`;
  - either day, then `when {kind:"none"}` → `day === null`, step 4;
  - Back from Which day? (step 3 → 2) keeps `{kind:"unsure"}`.
- **"form fields with a day"**:
  - timed with day null → null;
  - `{kind:"unsure"}` → includes `day: "unsure"`;
  - a date → `day: "2026-11-28"`;
  - custom window and a date → exactly `{ occasion, groupSize, when: "custom", timeStart, timeEnd, day }`;
  - `when: none` → `expect(f).not.toHaveProperty("day")`.
  - Existing timed expectations are rebuilt with a day so they still assert the other keys. `initialFlow({ occasion:"date", when:{kind:"custom",…}, area:"", groupSize:2 })` (no day) → null.
- **"AT41: pre-fill"** (pass `today` explicitly):
  - day `{kind:"date",day:"2026-11-28"}` with `when` dinner: today `"2026-11-27"` → kept; `"2026-11-28"` → kept; `"2026-11-29"` → `null`, and `setupFormFields` of that state is null;
  - `{kind:"unsure"}` → kept;
  - `when {kind:"none"}` plus a date → `null`;
  - pre-filled `when {kind:"none"}`, then dispatch `when` night → `day === null`, step 3;
  - no `day` key → `null`.
- The existing "prefill" deep-equal adds `day: null` to the expected object.

`src/app/setup/setup-copy.test.ts`. Keep every existing test (its R7 scan now also covers `day-step.tsx`), and add:
- **"copy: Which day?"**: `day-step.tsx` contains `"Which day?"`, `dayTiles(`, `DAY_UNSURE`, `NOT_SURE`, `localDate(new Date())`, `useState(() =>` and `"📅"` (or the question-3 variant); starts with `"use client"`.
- **"AT36: eight tiles"**: `plan-day.ts` `dayTiles` returns 7 entries (import it and check `.length`), and `day-step.tsx` appends exactly one more option (`NOT_SURE` appears once in the options array).
- **"Which day? is wired between When and Where"**: in `setup-flow.tsx`, `case "day":` sits after `case "when":` and before `case "where":`, and the case contains `<DayStep` and `dispatch({ type: "day", day })`.
- **"AT40: no URL or storage"**: `day-step.tsx` contains none of `useRouter`, `router.`, `history.`, `useSearchParams`, `localStorage`, `sessionStorage`, `document.title`, `window.location`. The existing R7 loop already scans the directory; keep it too.

Manual check **M8** (for the PR; AT35, AT36):
1. `npm run dev`, then open http://localhost:3000 and tap Start.
2. Pick Date → The two of us → "Dinner and a bit". Expected: "4 of 5", heading "Which day?", 8 tiles: Today, Tomorrow, then 5 "<Wkd> <d> <Mon>" tiles from your device date, then 🤷 Not sure yet.
3. Tap a date. Expected: Where shows "5 of 5". Tap Back: Which day? shows with that tile ticked.
4. Back to When and pick Pick my own → Lock it in. Expected: Which day? with the same tile ticked.
5. Back to When and pick Not sure yet. Expected: Where shows "5 of 5". Back goes to When. Picking "Night out" then shows Which day? with nothing ticked.
6. Throughout, the URL bar stays `/` and the tab title doesn't change.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/setup-flow.test.ts src/app/setup/setup-copy.test.ts` passes; `npm test` passes (including `client-handlers.test.ts` and `design-system-scan.test.ts`)
- [ ] One commit on the feature branch: `T05: Setup: the Which day? step (reducer and screen)`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Server validation and storage of the day (T06); summary line and Swipe again pre-fill text (T07).
- Any new component in the design snapshot, or a date picker beyond the 8 tiles.

## Notes / blocked reason

Done. No deviations. Manual check M8 not run (no browser); left for the PR. `setupFormFields` returns null for a timed answer without a day, so the Where form fields are empty until a day is chosen (unreachable via the UI). The server ignores `day` until T06.
