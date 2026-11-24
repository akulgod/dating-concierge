# T04: Core: opening-hours parse and open-for-block verdict

Feature: planner
Status: done <!-- todo → in-progress → done | blocked -->
Model: opus
Depends on: T02 (plan.md question 1 answered 2026-11-24: risk accepted, so this task goes ahead).
Covers: AT14, AT15, AT17 (verdicts), AT18, AT19 (parse and unknown)

**Why opus:** this is correctness-sensitive date and minute arithmetic against Google's external format: truncation, week wrap, coverage inference without a time zone, merging. The algorithm is pinned below, but the implementer must reason about edge cases the tests may not enumerate. A wrong "closed" silently drops a real match from the plan.

## Goal
`src/lib/core/opening-hours.ts` parses Google's `currentOpeningHours` / `regularOpeningHours` JSON defensively and answers "is this place open for this whole block on this plan day?" with `open`, `closed` or `unknown`.

## Context to read first
- `CLAUDE.md` (`src/lib/core/`, principle 5: Google content never stored)
- `src/lib/core/plan-day.ts` (T02: `dayNumber`, `weekdayOf`, `utcDate`, `isCalendarDate`, `fromDayNumber`)
- `.claude/features/planner/plan.md` *Step 0* V2 (Google's documented representation, with quotes) and *opening-hours.ts*
- `.claude/features/planner/spec.md` R14, R16, R17

## Design (copied from plan.md)
```ts
export type HoursPoint = { date: string | null; day: number; minute: number; truncated: boolean }; // minute = hour*60 + minute; date only in current hours
export type HoursPeriod = { open: HoursPoint; close: HoursPoint | null };
export type OpeningHours = { periods: HoursPeriod[] };
export type PlaceHours = { current: OpeningHours | null; regular: OpeningHours | null }; // null = absent or unreadable
export type HoursVerdict = "open" | "closed" | "unknown";
export function parseOpeningHours(raw: unknown, kind: "current" | "regular"): OpeningHours | null;
export function currentCoverage(current: OpeningHours, fetchedAt: Date): { first: number; last: number } | null; // day numbers, inclusive
export function hoursVerdict(hours: PlaceHours | null, planDay: string, span: { start: number; end: number }, fetchedAt: Date): HoursVerdict;
```
Google's shape (REST reference, quoted in plan.md Step 0):
- `{ periods: [{ open: Point, close?: Point }], … }`, place-local.
- `Point = { day 0–6 (0 = Sunday), hour 0–23, minute 0–59, date?: { year, month, day }, truncated?: boolean }`.
- Empty `periods` = never open.
- Regular 24 hours = one period `open {day 0, hour 0, minute 0}` with no `close`.
- Current hours cover place-local midnight of the request date to 23:59 six days later, with hours outside it truncated.

**parseOpeningHours** returns null unless all of these hold:
- `raw` is a non-null, non-array object whose `periods` is an array of length ≤ 100. Other keys are ignored. `[]` is valid → `{ periods: [] }`.
- Each element is a non-null object with an `open` point. `close` is either absent/undefined (→ null) or a point.
- Point: `day`, `hour` and `minute` are integers within 0–6, 0–23, 0–59. `truncated` is a boolean or absent (→ false). `minute` stored = hour × 60 + minute.
- `kind === "current"`: every point has `date` with integer `year`, `month` and `day` forming a real date (build `YYYY-MM-DD` and check it with `isCalendarDate`), and `weekdayOf(date) === point.day`. When both `open` and `close` exist and neither is truncated, `abs(close) > abs(open)`.
- `kind === "regular"`: `date` is ignored (→ `date: null`). A period with `close === null` is allowed only if `open` is day 0, 00:00 (24 hours).

**Absolute minutes:** `abs(p) = dayNumber(p.date) * 1440 + p.minute`. Block: `s = dayNumber(planDay) * 1440 + span.start`, `e = dayNumber(planDay) * 1440 + span.end`. Touched dates: `firstT = Math.floor(s / 1440)` to `lastT = Math.floor((e - 1) / 1440)`.

**currentCoverage(current, fetchedAt):**
1. `u = dayNumber(utcDate(fetchedAt))`; `lo = u - 1`, `hi = u + 1` (the place-local request date D0 is in this range for UTC−12…UTC+14).
2. For every period whose `open.truncated === false`, with `x = dayNumber(open.date)`: `lo = max(lo, x - 6)`, `hi = min(hi, x)`. Close points and truncated points are not used.
3. `lo > hi` → null. Otherwise `{ first: hi, last: lo + 6 }` (the dates covered whichever D0 is true).

**Spans** (half-open semantics don't matter; compare with `<=` / `>=`):
- **current:** for each period, `[open.truncated ? -Infinity : abs(open), close === null || close.truncated ? Infinity : abs(close)]`.
- **regular:**
  - if any period has `close === null` (the 24-hour form) → `[[-Infinity, Infinity]]`;
  - otherwise for each day number `d` from `firstT - 7` to `lastT`, and each period with `open.day === weekdayOf(fromDayNumber(d))`: `start = d * 1440 + open.minute`, `end = (d + ((close.day - open.day + 7) % 7)) * 1440 + close.minute`, and `if (end <= start) end += 7 * 1440`.
- **covers(spans, s, e):** sort by start, merge while `next.start <= cur.end` (`cur.end = max(cur.end, next.end)`), and return true if any merged span has `start <= s && end >= e`.

**hoursVerdict(hours, planDay, span, fetchedAt):**
1. `hours === null` → `"unknown"`.
2. If `hours.current` is set, `cov = currentCoverage(...)` is non-null, and `cov.first <= firstT && lastT <= cov.last` → `covers(currentSpans) ? "open" : "closed"`.
3. Else if `hours.regular` is set → `covers(regularSpans) ? "open" : "closed"`.
4. Else → `"unknown"`.

Pure, with no imports beyond `./plan-day`. No logging and no `Date.now()` (callers pass `fetchedAt`). Unknown is never treated as closed.

## Files
- Create: `src/lib/core/opening-hours.ts`, `src/lib/core/opening-hours.test.ts`

## Steps
1. Write the tests (below) with small fixture builders, run them, see them fail.
2. Implement. Keep `covers`, `currentSpans` and `regularSpans` as unexported helpers.
3. `npx vitest run src/lib/core/opening-hours.test.ts`, then `npm run check`.

## Tests
`src/lib/core/opening-hours.test.ts`. Builders:
- `R(openDay, "HH:MM", closeDay, "HH:MM")` → a raw regular period `{ open: { day, hour, minute }, close: { day, hour, minute } }`;
- `C("YYYY-MM-DD", "HH:MM", "YYYY-MM-DD", "HH:MM", { openTrunc?, closeTrunc? })` → a raw current period with `date` objects and `day = weekdayOf(date)`;
- `reg(...periods)` = `{ current: null, regular: parseOpeningHours({ periods }, "regular") }`;
- `cur(...periods)` = `{ current: parseOpeningHours({ periods }, "current"), regular: null }`.

Constants: `FRI = "2026-11-27"`, `SAT = "2026-11-28"`, `SUN = "2026-11-29"`, `MON = "2026-11-30"`, `TUE = "2026-12-01"`, `T27 = new Date("2026-11-27T12:00:00Z")`, `T30 = new Date("2026-11-30T12:00:00Z")`. Blocks: `B22 = {start:1320,end:1410}` (10–11:30 PM), `B2330 = {start:1410,end:1500}` (11:30 PM–1 AM), `B19 = {start:1140,end:1230}`.

- **"AT14: closing and opening edges"** (regular, Fri = day 5, plan day FRI, `T27`):
  - `R(5,"18:00",5,"23:30")` with B22 → "open"; `R(5,"18:00",5,"23:00")` → "closed";
  - `R(5,"22:00",6,"02:00")` → "open"; `R(5,"22:30",6,"02:00")` → "closed".
- **"AT15: crossing midnight, two periods, 24 hours"**:
  - `R(5,"18:00",6,"02:00")` with B2330 on FRI → "open";
  - `R(5,"18:00",6,"00:00")` plus `R(6,"00:00",6,"02:00")` with B2330 → "open";
  - 24 hours `{ periods: [{ open: { day: 0, hour: 0, minute: 0 } }] }` → "open" for B19, B2330 and `{start:300,end:390}` on FRI, MON and SUN.
- **"AT17: Friday plan day"** (plan day FRI):
  - `R(5,"17:00",6,"02:00")` with B2330 → "open";
  - `R(5,"17:00",6,"00:00")` with B2330 → "closed" and with B22 → "open";
  - the same regular fixtures with `fetchedAt` T27 and T30 give identical verdicts;
  - "stale current falls back": current periods dated FRI 17:00 → SAT 02:00 (not truncated) together with regular `R(5,"17:00",5,"23:00")`, fetched at T30 → `currentCoverage` is null (D0 ∈ [Nov 29, Dec 1] ∩ [Nov 21, Nov 27] is empty), so the regular hours decide: B2330 → "closed".
- **"AT18: weekday and fallback"**:
  - regular `R(d,"12:00",d,"23:00")` for d ∈ {0,2,3,4,5,6} (closed Mondays), B19: plan day MON → "closed"; TUE → "open";
  - current covers and decides (holiday): current periods for every date Nov 28 to Dec 3 at 12:00–23:00 but none on FRI, plus an untruncated period dated Nov 27 at 00:00–00:30 (pins D0 = Nov 27), and regular open Fridays `R(5,"12:00",5,"23:00")`, fetched T27, B19 on FRI → "closed" (current wins inside its coverage);
  - current doesn't cover, regular does: the same current fixture, plan day `2026-12-04` (Fri, beyond Dec 3), B19 → "open" (from regular);
  - neither: the same current fixture with `regular: null`, plan day `2026-12-04` → "unknown".
- **"currentCoverage"** (fetched T27):
  - `{ periods: [] }` → `{ first: dayNumber("2026-11-28"), last: dayNumber("2026-12-02") }`;
  - with an untruncated open dated Nov 27 → `{ first: dn(Nov 27), last: dn(Dec 2) }`;
  - with untruncated opens dated Nov 27 and Dec 3 → `{ first: dn(Nov 27), last: dn(Dec 3) }`;
  - a truncated open dated Nov 26 is ignored (same as `[]`);
  - an untruncated open dated Nov 20 → null.
- **"current truncation"** (fetched T27, D0 pinned to Nov 27 by an untruncated Nov 27 open):
  - period open Dec 3 18:00, close Dec 3 23:59 `truncated: true`, block `{1320,1440}` on `2026-12-03` → "open";
  - the same block shifted to `{1410,1500}` on Dec 3 touches Dec 4 (uncovered), so with `regular: null` → "unknown";
  - 24/7 current: open Nov 27 00:00 truncated, close Dec 3 23:59 truncated, plus the pinning period → "open" for B2330 on SAT;
  - from yesterday: open Nov 27 00:00 truncated, close Nov 27 06:00 → `{300,360}` on FRI → "open".
- **"empty periods = closed"**: regular `{ periods: [] }` → "closed" for B19 on any day; current `{ periods: [] }` fetched T27, plan day SAT → "closed".
- **"regular week wrap"**: `R(6,"22:00",0,"02:00")`: B2330 on SAT → "open"; `{start:30,end:90}` on SUN → "open"; `{start:90,end:150}` on SUN → "closed". `R(1,"09:00",1,"09:00")` (a full week) → "open" for B19 on any day.
- **"AT19: unknown and unreadable"**:
  - `hoursVerdict(null, FRI, B19, T27)` → "unknown"; `{ current: null, regular: null }` → "unknown";
  - `parseOpeningHours(x, kind)` is null for each x of: `undefined`, `null`, `"x"`, `[]`, `{}`, `{ periods: "x" }`, `{ periods: [null] }`, `{ periods: [{}] }`, a point with `hour: 24`, `minute: 60`, `day: 7`, `day: 1.5`, `day: "1"`, and 101 valid periods;
  - for kind current, also null for: a point without `date`; date `{ year: 2026, month: 2, day: 30 }`; a date whose weekday ≠ `day`; untruncated close at or before its open;
  - for kind regular, also null for: a period without `close` whose open isn't day 0 00:00;
  - regular ignores `date` (a regular point with a mismatching date still parses, `date: null`);
  - `parseOpeningHours({ periods: [] }, "regular")` deep-equals `{ periods: [] }`.
- **"never closed when unknown"**: for 50 random spans and plan days (seeded loop, no `Math.random`), `hoursVerdict(null, …)` and `hoursVerdict({current:null,regular:null}, …)` are always "unknown".
- **"purity"**: read the source as text: no `Date.now`, `console.`, `logEvent`, `Intl`; the only import is from `./plan-day`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/opening-hours.test.ts` passes; `npm test` passes
- [ ] One commit on the feature branch: `T04: Core: opening-hours parse and open-for-block verdict`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Requesting the fields from Google (T10); using verdicts in a plan (T09).
- `specialDays`, `weekdayDescriptions`, `openNow`, `nextOpenTime`, secondary hours: not read.
- Time zones or DST correction (plan D-P5).

## Notes / blocked reason
- Built as designed; only the two listed files were created.
- Defensive additions beyond the pinned design (all fail to "unknown"/null, never "closed"): `hoursVerdict` returns "unknown" for a plan day that isn't a calendar date or a span with non-finite bounds or `end <= start` (otherwise NaN arithmetic would read as "closed"); `currentCoverage` returns null for an invalid `fetchedAt` (`utcDate` would throw); a non-boolean `truncated` or a non-point `close` makes the hours unreadable. Each has a test.
- Extra tests beyond the list: 100 periods still parse, current points parse to ISO dates, a string date field is rejected, and an untruncated close equal to its open is rejected.
- Mutation-checked: making the merge strict (`<`) fails AT15's abutting case; swapping the coverage bounds fails the currentCoverage tests.
- For T08/T09: `planDay` + block minutes are what `hoursVerdict` wants; `fetchedAt` should be the time of the details fetch (the results request time).
