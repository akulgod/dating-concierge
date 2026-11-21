# T01: Core setup rules: lists, time window, summary, parse, pre-fill

Feature: plan-setup (PR 1)
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: none
Covers: AT5, AT6, AT7 (summary part), AT13, AT59 (pure part), AT67 (parse part)

## Goal
Add a pure module `src/lib/core/setup.ts` that holds the v1 occasion and time lists, the time-window rules, the summary-line text, server-side parsing of the setup form fields, and the Swipe again pre-fill. Add a source-scan test that keeps the setup answers out of every OpenAI and Google code path.

## Context to read first
- `CLAUDE.md` (Conventions, *Stack & architecture*: pure rules live in `src/lib/core/`)
- `.claude/features/plan-setup/spec.md`: R3, R5, R6, R8, R9, R44, *Fixed lists*, *Proposed copy* (summary line)
- `src/lib/core/text-checks.ts` and `src/lib/core/picks-input.ts` (style of small pure parsers with Zod)
- `src/app/places-privacy.test.ts` (style of source-scan tests)

## Design (copied from plan.md)
```ts
export const OCCASIONS = [
  { id: "date", emoji: "💘", label: "Date" },
  { id: "night_out", emoji: "🍻", label: "Night out with friends" },
  { id: "birthday", emoji: "🎂", label: "Birthday" },
  { id: "solo", emoji: "🧭", label: "Solo adventure" },
  { id: "family", emoji: "🏡", label: "Family time" },
  { id: "hanging_out", emoji: "🛋️", label: "Just hanging out" },
] as const;
export type OccasionId = (typeof OCCASIONS)[number]["id"];
export const TIME_BLOCKS = [
  { id: "brunch", emoji: "🥞", label: "Brunch o'clock", start: 660, end: 840 },
  { id: "afternoon", emoji: "☀️", label: "Lazy afternoon", start: 840, end: 1080 },
  { id: "dinner", emoji: "🍝", label: "Dinner and a bit", start: 1140, end: 1320 },
  { id: "night", emoji: "🌙", label: "Night out", start: 1140, end: 60 },
  { id: "late", emoji: "🦉", label: "What's a curfew?", start: 1260, end: 180 },
] as const;
export type TimeBlockId = (typeof TIME_BLOCKS)[number]["id"];
export const NOT_SURE = { emoji: "🤷", label: "Not sure yet" } as const;
export const PICK_OWN = { emoji: "✏️", label: "Pick my own" } as const;
export type TimeWindow = { block: TimeBlockId | "custom"; start: number; end: number };
export type SetupAnswers = { occasion: OccasionId; time: TimeWindow | null };
export type WhenAnswer = { kind: "none" } | { kind: "block"; id: TimeBlockId } | { kind: "custom"; start: number; end: number };
export type SetupPrefill = { occasion: OccasionId | null; when: WhenAnswer | null; area: string };

export function windowMinutes(start: number, end: number): number;   // (end - start + 1440) % 1440
export function isValidWindow(start: number, end: number): boolean;  // both integers, % 30 === 0, in 0..1410; 60 <= windowMinutes <= 720
export function formatTime(min: number): string;
export function formatWindow(start: number, end: number): string;    // `${formatTime(start)} – ${formatTime(end)}` (U+2013 with spaces)
export const TIME_OPTIONS: readonly number[];                         // 0, 30, …, 1410 (48 values)
export function occasionInfo(id: OccasionId): { emoji: string; label: string };
export function summaryLine(setup: SetupAnswers, groupSize: number): string;
export function parseSetup(raw: { occasion: unknown; when: unknown; timeStart: unknown; timeEnd: unknown; groupSize: unknown }): SetupAnswers | null;
export function prefillFrom(row: { setup: SetupAnswers | null; areaText: string | null }): SetupPrefill;
```
- `formatTime(min)`:
  - `h = Math.floor(min / 60)`, `m = min % 60`;
  - suffix is `"AM"` when `h < 12`, else `"PM"`;
  - `h12 = h % 12 === 0 ? 12 : h % 12`;
  - result: `m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, "0")} ${suffix}``.
- `summaryLine`: `${emoji} ${label} · ${size}`, then `` ` · ${formatWindow(start, end)}` `` when `time` is non-null.
  - `size`: 1 → `"Just you"`; n → `` `${n} people` ``.
  - The separator is `" · "` (U+00B7 with a space on each side).
- `parseSetup` (inputs are `FormData.get` values: `string | File | null`):
  - `occasion`: a string equal to an `OCCASIONS` id, else return null.
  - `when`:
    - `"none"` → `time: null`;
    - a `TIME_BLOCKS` id → `{ block: id, start, end }`, with the times copied from the list;
    - `"custom"` → `timeStart` and `timeEnd` must both be strings matching `/^\d{1,4}$/`, parsed with `Number`, and pass `isValidWindow` → `{ block: "custom", start, end }`;
    - anything else → null.
  - For `"none"` and block ids, `timeStart` and `timeEnd` must both be `null`, else null.
  - **PR 1:** `groupSize` must be `null`. Any other value (including `""` and `"2"`) → null (R44).
  - Never throws.
- `prefillFrom`:
  - `setup === null` → `{ occasion: null, when: null, area: areaText ?? "" }`;
  - otherwise `occasion = setup.occasion`, and `when` comes from `setup.time`: null → `{ kind: "none" }`, `block === "custom"` → `{ kind: "custom", start, end }`, else `{ kind: "block", id: block }`;
  - `area = areaText ?? ""`.

## Files
- Create: `src/lib/core/setup.ts`
- Create: `src/lib/core/setup.test.ts`
- Create: `src/lib/setup-privacy.test.ts`

## Steps
1. Write the tests below first and watch them fail.
2. Implement `setup.ts` exactly as designed. Validate the shapes with plain checks or Zod (`z.string()`), not regex on Files.
3. Run `npx vitest run src/lib/core/setup.test.ts src/lib/setup-privacy.test.ts`, then `npm run check`.

## Tests
`src/lib/core/setup.test.ts`:
- "lists match the spec": the `OCCASIONS` ids, emojis and labels, and the `TIME_BLOCKS` ids, labels, emojis, starts and ends, exactly as in *Design*. There are 6 occasions and 5 blocks. `NOT_SURE.label === "Not sure yet"`, `PICK_OWN.label === "Pick my own"`.
- "AT5: 9 PM–2 AM is 5 hours": `windowMinutes(1260, 120) === 300`, `isValidWindow(1260, 120) === true`.
- "AT6: window bounds": `isValidWindow` is false for `(1140, 1170)` (30 min), `(1140, 1140)` (equal) and `(420, 1170)` (12.5 h), and true for `(1140, 1200)` (1 h) and `(420, 1140)` (12 h).
- "invalid minutes": false for `(1275, 1395)` (not a multiple of 30), `(-30, 60)`, `(1440, 60)`, `(30.5, 120)` and `(NaN, 60)`.
- "formatTime": 0 → "12 AM", 30 → "12:30 AM", 660 → "11 AM", 720 → "12 PM", 1290 → "9:30 PM", 1410 → "11:30 PM".
- "TIME_OPTIONS": 48 values, `[0, 30, …, 1410]`.
- "summary line" (copy): `summaryLine({ occasion: "birthday", time: { block: "night", start: 1140, end: 60 } }, 4) === "🎂 Birthday · 4 people · 7 PM – 1 AM"`. `summaryLine({ occasion: "solo", time: { block: "afternoon", start: 840, end: 1080 } }, 1) === "🧭 Solo adventure · Just you · 2 PM – 6 PM"`.
- "AT7: summary without time": `summaryLine({ occasion: "night_out", time: null }, 2) === "🍻 Night out with friends · 2 people"`.
- "parseSetup: valid":
  - `{occasion:"birthday", when:"night", timeStart:null, timeEnd:null, groupSize:null}` → `{ occasion: "birthday", time: { block: "night", start: 1140, end: 60 } }`;
  - `when:"none"` → `time: null`;
  - `when:"custom", timeStart:"1260", timeEnd:"120"` → `{ block: "custom", start: 1260, end: 120 }`.
- "AT8: parseSetup rejects" (each → `null`):
  - occasion `"wedding"`, `null`, `""` and `new Blob(["x"])`;
  - when `"lunch"` and `null`;
  - `when:"custom"` with `"420"`/`"1170"` (12.5 h), `"1140"`/`"1140"`, `"1140.5"`/`"1200"`, `"-30"`/`"60"`, or a missing `timeEnd`;
  - `when:"brunch"` with `timeStart:"660"`.
- "AT67: PR 1 rejects any group size": an otherwise valid input with `groupSize` of `"2"`, `""`, `"4"` or `"abc"` → `null`.
- "AT59: pre-fill":
  - `prefillFrom({ setup: null, areaText: "Pune" })` → `{ occasion: null, when: null, area: "Pune" }`;
  - `prefillFrom({ setup: null, areaText: null }).area === ""`;
  - a setup with `time: null` → `when: { kind: "none" }`;
  - a custom time → `{ kind: "custom", start, end }`;
  - block night → `{ kind: "block", id: "night" }`.

`src/lib/setup-privacy.test.ts`:
- "AT13: setup answers never reach OpenAI or Google code": read every non-test `.ts` file under `src/lib/llm/` and `src/lib/places/`, plus `src/lib/flows/build-pool.ts`, `src/lib/core/place-search.ts` and `src/lib/core/pool.ts`. None may contain `occasion`, `time_block`, `timeBlock`, `time_start`, `timeStart`, `time_end`, `timeEnd`, `summaryLine` or `core/setup` (case-sensitive). At least 5 files must be read.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/setup.test.ts src/lib/setup-privacy.test.ts` passes
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T01: core setup rules`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The UI reducer (T03), DB columns (T02) and create flow (T07).
- Group size parsing beyond "must be absent" (PR 2, T16).

## Notes / blocked reason
