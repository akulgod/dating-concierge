# T08: Core: results plan composition and notes

Feature: planner
Status: done
Model: sonnet
Depends on: T03, T04, T06
Covers: AT1–AT5, AT6–AT9 (end to end), AT12, AT13, AT16, AT17 (plan and note), AT19 (placement), AT20, AT20a, AT21 (`wantsHours`), AT24, AT25, AT26, AT27, AT28 (no plan), AT31

## Goal
One pure function turns the session's setup, the matches in results order (each with a role and, for places, parsed hours) and the fetch time into the `ResultsPlan` the screen renders, or `null` when results must look exactly like today's.

## Context to read first
- `CLAUDE.md` (principle 2; `src/lib/core/`)
- `src/lib/core/planner.ts` (T03), `src/lib/core/opening-hours.ts` (T04), `src/lib/core/plan-day.ts` (T02), `src/lib/core/setup.ts` (`StoredSetup` with `day`, T06)
- `src/lib/core/results.ts` (`computeGroupResults`, used only in the AT13 test)
- `.claude/features/planner/spec.md` R1, R2, R6, R9, R11–R14, R17, R20, *Fixed rules* worked examples, *Proposed copy*

## Design (copied from plan.md)
```ts
// src/lib/core/results-plan.ts
import { formatDay } from "./plan-day";
import { hoursVerdict, type HoursVerdict, type PlaceHours } from "./opening-hours";
import { FREE_TIME, NOMINAL_EVENING, blockLabel, fillBlocks, splitWindow, timedLine, untimedLine, type PlanRole, type Span } from "./planner";
import type { StoredSetup } from "./setup";

export type PlanMatch = { id: string; role: PlanRole; place: boolean; hours: PlaceHours | null };
export type ResultsPlan =
  | { kind: "timed"; items: { line: string; id: string | null }[]; rest: string[]; note: string } // id null = Free time
  | { kind: "untimed"; items: { line: string; id: string }[]; rest: string[]; note: string };
export const NOTE_GENERIC = "Just a suggestion. Check opening times before you go.";
export const NOTE_UNTIMED = "No time set, so here's an order to try. Check opening times before you go.";
export function noteChecked(day: string): string; // `Opening hours checked for ${formatDay(day)}. They can change, so check before you go.`
export function wantsHours(setup: StoredSetup | null, matchCount: number): boolean; // setup !== null && setup.time !== null && setup.day !== null && matchCount > 0
export function resultsPlan(i: { setup: StoredSetup | null; matches: readonly PlanMatch[]; fetchedAt: Date }): ResultsPlan | null;
```
`resultsPlan` rules:
1. `setup === null` or `matches.length === 0` → `null` (R2, A1).
2. `setup.time === null` (untimed, R12, R13):
   - `spans = splitWindow(NOMINAL_EVENING.start, NOMINAL_EVENING.end)`, `fillBlocks(spans, matches, () => true)`;
   - `items` = the filled blocks in time order, `untimedLine(n, blockLabel(role, span.start))` with n = 1, 2, …;
   - `rest` from `fillBlocks`, `note: NOTE_UNTIMED`. Hours are never consulted.
3. Timed:
   - `spans = splitWindow(time.start, time.end)`;
   - `verdict(m, span) = !m.place || setup.day === null ? "unknown" : hoursVerdict(m.hours, setup.day, span, fetchedAt)`;
   - `fillBlocks(spans, matches, (id, span) => verdict(byId(id), span) !== "closed")`;
   - every fill empty → `null` (R9);
   - `items` = every block in order: `{ line: timedLine(span, id ? blockLabel(role, span.start) : FREE_TIME), id }`;
   - `note = setup.day !== null && matches.some((m) => m.place && spans.some((sp) => verdict(m, sp) !== "unknown")) ? noteChecked(setup.day) : NOTE_GENERIC`.
4. No other inputs. No counts, likes, swipes, participants, rounds or account data (R6, R20). No logging.

## Files
- Create: `src/lib/core/results-plan.ts`, `src/lib/core/results-plan.test.ts`

## Steps
1. Write the tests (below) and see them fail.
2. Implement.
3. `npx vitest run src/lib/core/results-plan.test.ts`, then `npm test`, `npm run check`.

## Tests
`src/lib/core/results-plan.test.ts`. Helpers:
- `H(regularPeriods)` = `{ current: null, regular: parseOpeningHours({ periods }, "regular") }`;
- `ALL_DAY = H([{ open: { day: 0, hour: 0, minute: 0 } }])`;
- `daily(o, c)` = the 7 periods `R(d, o, d, c)` (or `R(d, o, d+1 mod 7, c)` when c ≤ o);
- `place(id, role, hours = ALL_DAY)` → `{ id, role, place: true, hours }`;
- `curated(id, role)` → `{ id, role, place: false, hours: null }`.

Setups:
- `dinner = { occasion: "date", time: { block: "dinner", start: 1140, end: 1320 }, day: "2026-11-27" }`;
- `night = { occasion: "night_out", time: { block: "night", start: 1140, end: 60 }, day: "2026-11-27" }`;
- `nightNoDay = { …night, day: null }`;
- `untimed = { occasion: "date", time: null, day: null }`.

`T = new Date("2026-11-27T12:00:00Z")`. `lines(p)` = `p.items.map(i => i.line)`, and `ids(p)` = `p.items.map(i => i.id)`.

- **"AT1"**: `dinner`, `[place("r","meal"), place("b","activity"), place("x","drinks")]` → `kind "timed"`, `lines` `["7 PM – 8:30 PM · Dinner", "8:30 PM – 10 PM · Something fun"]`, `ids` `["r","b"]`.
- **"AT2"**: the same → `rest` `["x"]`. Every input id appears exactly once across `ids` (non-null) and `rest`.
- **"AT3"**: `night`, `[r meal, a activity, x1 drinks, x2 drinks]` → `ids` `["r","a","x1","x2"]`, last line `"11:30 PM – 1 AM · Late-night drinks"`, third `"10 PM – 11:30 PM · Drinks"`, `rest` `[]`.
- **"AT4"**: `{ occasion: "solo", time: { block: "custom", start: 840, end: 1020 }, day: "2026-11-27" }`, `[m activity, c treat]` → lines `["2 PM – 3:30 PM · Something fun", "3:30 PM – 5 PM · Coffee & sweets"]`.
- **"AT5: curated"**: `dinner`, `[curated("nr","meal"), curated("bw","activity")]` → plan built (`ids` `["nr","bw"]`), `note === NOTE_GENERIC` (a curated session never claims hours were checked).
- **"AT6"**: for windows (start 1140) of 60, 150, 180, 240, 270, 330, 360 and 720 minutes (`end = (1140 + L) % 1440`), with one curated activity → `items.length` 1, 1, 2, 2, 3, 3, 4, 4.
- **"AT7 lines"**:
  - window 1080–1380 with three curated activities → lines start `"6 PM – 8 PM"`, `"8 PM – 9:30 PM"`, `"9:30 PM – 11 PM"`;
  - window 1260–180 ("What's a curfew?") with 4 curated activities → line starts `"9 PM – 10:30 PM"`, `"10:30 PM – 12 AM"`, `"12 AM – 1:30 AM"`, `"1:30 AM – 3 AM"`.
- **"AT8"**: `night`, `[place("x","drinks")]` → lines `["7 PM – 8:30 PM · Free time", "8:30 PM – 10 PM · Free time", "10 PM – 11:30 PM · Drinks", "11:30 PM – 1 AM · Free time"]`, `ids` `[null, null, "x", null]`.
- **"AT9"**: `night`, `[r1 meal, r2 meal]` → `ids` `["r1", null, null, null]`, `rest` `["r2"]`.
- **"AT12: all Free time → no plan"**: `night`, `[place("m","activity", daily("10:00","18:00"))]` → `null`.
- **"AT13: swipes don't matter"**:
  - deck `["r","a","x"]`, 5 people;
  - likes A: everyone likes all three; likes B: each card has exactly one pass, `[["r","a","x"],["r","a","x"],["r","a"],["a","x"],["r","x"]]` (each card liked by 4 of 5, the threshold for 5);
  - `computeGroupResults(deck, A, 5).matches` equals that of B (assert it), and `resultsPlan` with those matches (mapped through fixed roles and the same hours) gives deep-equal plans;
  - `JSON.stringify(plan)` doesn't match `/everyone|unanimous|all of you|\d+ of \d+|liked|count/i`.
- **"AT16"**: `night`, `[place("r","meal"), place("m","activity", daily("10:00","18:00")), place("x","drinks", daily("21:00","03:00"))]` → `ids` `["r", null, "x", null]`, `rest` `["m"]`, `note` starts `"Opening hours checked for Fri 27 Nov."`. No string in the plan contains `closed`, `museum`, `hours` or `open`, except the note's own "Opening hours" wording: check `items[*].line` only.
- **"AT17"**: `night` (Fri 27 Nov):
  - `[x1 drinks (Fri 17:00→Sat 00:00), x2 drinks (Fri 17:00→Sat 02:00)]` → `ids[2] === "x1"`, `ids[3] === "x2"`, line 4 `"11:30 PM – 1 AM · Late-night drinks"`;
  - order `[x2, x1]` → `ids[2] === "x2"`, `ids[3] === null`, `rest` `["x1"]`;
  - `fetchedAt` `2026-11-27T20:00Z` vs `2026-11-30T09:00Z` with the same regular fixtures → deep-equal plans;
  - note `"Opening hours checked for Fri 27 Nov. They can change, so check before you go."`.
- **"AT19: failed fetch fits"**: `night`, `[place("r","meal", null)]` → `ids[0] === "r"`, `note === NOTE_GENERIC` (the only place's hours are unknown).
- **"AT20: no stored day"**: `nightNoDay`, `[place("r","meal",null), place("m","activity",null), place("x","drinks",null)]` → `ids` `["r","m","x",null]`, `note === NOTE_GENERIC`. The **same** result when `m` carries `daily("10:00","18:00")` (with no day, hours are ignored even if present).
- **"AT20a"**: the same three with `nightNoDay` equals AT20's plan deep-equal. `note` doesn't contain `"checked for"`.
- **"AT21: wantsHours"**: false for `(null, 3)`, `(untimed, 3)`, `(nightNoDay, 3)` and `(night, 0)`; true for `(night, 1)`.
- **"AT24: viewers differ only by hours"**:
  - `night` with `[r meal, x drinks]`: fixture A `x` = `daily("21:00","03:00")`, fixture B `x` = `null` (failed fetch). Both place x at 22:00;
  - fixture C `x` = `daily("23:00","03:00")` (closed at 10 PM) → `ids[2] === null`, and x is placed at 23:30 instead (`ids[3] === "x"`);
  - A vs C differ only in entries involving `x`: compare `items` with x's entries nulled and the rest arrays without x;
  - source: `results-plan.ts` text doesn't match `/\blikes?\b|liked|swipe|participant|\bcounts?\b|\brounds?\b|caller|token/i`, and the exported `resultsPlan` signature line is exactly `export function resultsPlan(i: { setup: StoredSetup | null; matches: readonly PlanMatch[]; fetchedAt: Date }): ResultsPlan | null {`.
- **"AT25: untimed order"**: `untimed`, `[place("x","drinks", daily("23:00","23:30")), place("bw","activity"), place("c","treat")]` → `kind "untimed"`, `lines` `["1 · Something fun", "2 · Coffee & sweets", "3 · Drinks"]`, `ids` `["bw","c","x"]`, `note === NOTE_UNTIMED`. The x hours (closed most of the evening) are ignored.
- **"AT26"**:
  - `untimed`, `[r1 meal, r2 meal, bw activity, ar activity, x drinks, c treat]` → `items.length === 4`, exactly one meal among the placed ids, `ids` `["r1","bw","x","ar"]`, `rest` `["r2","c"]`;
  - a single match `[c treat]` → one item `"1 · Coffee & sweets"`.
- **"AT27"**: `setup: null` with 3 matches → `null`.
- **"AT28"**: `night` with `[]` → `null`; `untimed` with `[]` → `null`.
- **"note rules"**: `night` with only curated matches → `NOTE_GENERIC`. `night` with a place whose hours are `{ current: null, regular: null }` → `NOTE_GENERIC`. `night` with one known-hours place → `noteChecked("2026-11-27")`. `noteChecked("2026-11-28") === "Opening hours checked for Sat 28 Nov. They can change, so check before you go."`.
- **"AT31: no account data"**: for each of `planner.ts`, `results-plan.ts`, `opening-hours.ts` and `plan-day.ts` (read as text), no match for `/lib\/auth|interests|account/i`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/results-plan.test.ts` passes; `npm test` passes
- [ ] One commit on the feature branch: `T08: Core: results plan composition and notes`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Fetching hours (T09) and rendering (T10).

## Notes / blocked reason
Deviation: the AT17 test spec said that with order `[x2, x1]`, `rest` is `["x1"]`. `fillBlocks` (T03) puts x1 in the empty 7 PM block on a later pass (it's open from 5 PM), so `rest` is `[]` and `ids[0] === "x1"`. The test asserts that instead; `ids[2] === "x2"` and `ids[3] === null` still hold. No other files touched.
