# T02: Core: Which day? date helpers (`plan-day.ts`)

Feature: planner
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: none
Covers: AT36 (tiles), AT38 (calendar and range rules)

## Goal
A pure module with every calendar-date rule the Which day? step, `parseSetup`, the summary line and the hours check need. It has no `Intl`, no locale and no time zones.

## Context to read first
- `CLAUDE.md` (`src/lib/core/` holds product rules; Vitest)
- `src/lib/core/setup.ts` (style: small exported functions, `as const` lists)
- `.claude/features/planner/spec.md` R28, R29, R30, *Proposed copy* (tile and summary formats)

## Design (copied from plan.md)
```ts
export const DAY_UNSURE = "unsure";                    // posted value for "Not sure yet" on Which day?
export type DayAnswer = { kind: "date"; day: string } | { kind: "unsure" };
export function isCalendarDate(s: unknown): s is string;  // /^\d{4}-\d{2}-\d{2}$/ AND a real date (Date.UTC round-trip gives back the same y, m, d)
export function dayNumber(day: string): number;          // Date.UTC(y, m - 1, d) / 86_400_000 (whole days since 1970-01-01)
export function fromDayNumber(n: number): string;        // inverse: "YYYY-MM-DD", zero-padded
export function addDays(day: string, n: number): string; // fromDayNumber(dayNumber(day) + n)
export function weekdayOf(day: string): number;          // 0 = Sunday … 6 = Saturday (new Date(dayNumber*86400000).getUTCDay())
export function utcDate(now: Date): string;              // now.toISOString().slice(0, 10)
export function localDate(now: Date): string;            // `${getFullYear()}-${pad(getMonth()+1)}-${pad(getDate())}` (device local)
export function formatDay(day: string): string;          // `${WEEKDAYS[w]} ${d} ${MONTHS[m-1]}`, d not padded: "Sat 28 Nov", "Tue 1 Dec"
export function dayTiles(today: string): { key: string; label: string }[];
//   7 entries, key = ISO date: today → "Today", today+1 → "Tomorrow", today+2 … today+6 → formatDay
export function inCreateRange(day: string, now: Date): boolean;
//   dayNumber(utcDate(now)) - 1 <= dayNumber(day) <= dayNumber(utcDate(now)) + 7
```
- `const WEEKDAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"] as const; const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"] as const;`
- `isCalendarDate` must return false for non-strings, for any other shape (`28/11/2026`, `2026-11-28T10:00`, `2026-1-05`, ` 2026-11-28`), and for impossible dates (`2026-02-30`, `2027-02-29`, `2026-13-01`, `2026-00-10`).
- The functions other than `isCalendarDate` may assume a valid date string (callers check first).
- No imports except types. No `Intl`, `toLocale*` or `Date.now()` (callers pass `now`).

## Files
- Create: `src/lib/core/plan-day.ts`, `src/lib/core/plan-day.test.ts`

## Steps
1. Write `plan-day.test.ts` (below), run it, see it fail.
2. Implement `plan-day.ts`.
3. `npx vitest run src/lib/core/plan-day.test.ts`, then `npm run check`.

## Tests
`src/lib/core/plan-day.test.ts`:
- **"isCalendarDate"**: true for `2026-11-28`, `2028-02-29`, `2026-12-31`. False for `2026-02-30`, `2027-02-29`, `2026-13-01`, `2026-00-10`, `28/11/2026`, `2026-11-28T10:00`, `2026-1-05`, `" 2026-11-28"`, `""`, `null`, `20261128`, `new Blob(["2026-11-28"])`. (AT38)
- **"dayNumber round trip"**: `fromDayNumber(dayNumber("2026-11-28")) === "2026-11-28"`; `dayNumber("1970-01-02") === 1`; `addDays("2026-11-30", 1) === "2026-12-01"`; `addDays("2026-12-31", 1) === "2027-01-01"`; `addDays("2028-02-28", 1) === "2028-02-29"`; `addDays("2026-11-27", -1) === "2026-11-26"`.
- **"weekdayOf"**: `2026-11-27` → 5 (Fri), `2026-11-29` → 0 (Sun), `2026-11-30` → 1 (Mon), `2026-11-28` → 6.
- **"formatDay"**: `2026-11-28` → `"Sat 28 Nov"`; `2026-12-01` → `"Tue 1 Dec"`; `2026-11-29` → `"Sun 29 Nov"`.
- **"utcDate and localDate"**: `utcDate(new Date("2026-11-27T23:30:00Z")) === "2026-11-27"`; `utcDate(new Date("2026-11-28T00:10:00+02:00")) === "2026-11-27"`; `localDate(new Date(2026, 10, 27, 23, 50)) === "2026-11-27"` (local constructor, so it's zone-independent); `localDate(new Date(2026, 0, 5, 0, 0)) === "2026-01-05"`.
- **"AT36: tiles from Fri 27 Nov 2026"**: `dayTiles(localDate(new Date(2026, 10, 27, 23, 50)))` deep-equals `[{key:"2026-11-27",label:"Today"},{key:"2026-11-28",label:"Tomorrow"},{key:"2026-11-29",label:"Sun 29 Nov"},{key:"2026-11-30",label:"Mon 30 Nov"},{key:"2026-12-01",label:"Tue 1 Dec"},{key:"2026-12-02",label:"Wed 2 Dec"},{key:"2026-12-03",label:"Thu 3 Dec"}]`.
- **"AT38: create range"**, with `now = new Date("2026-11-27T12:00:00Z")`: true for `2026-11-26` (−1), `2026-11-27`, `2026-12-04` (+7); false for `2026-11-25` (−2), `2026-12-05` (+8). With `now = new Date("2026-11-27T23:59:59Z")` it's still true for `2026-11-26` and false for `2026-12-05` (UTC date, not the local one).
- **"no Intl or clock"**: read `plan-day.ts` as text (`readFileSync(new URL("./plan-day.ts", import.meta.url))`) and expect it not to contain `Intl`, `toLocale` or `Date.now`.
- **"DAY_UNSURE"**: equals `"unsure"`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/plan-day.test.ts` passes; `npm test` passes
- [ ] One commit on the feature branch: `T02: Core: Which day? date helpers (plan-day.ts)`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Changes to `setup.ts`, `setup-flow.ts` or any UI (T05 to T08).
- Opening-hours logic (T04).

## Notes / blocked reason
