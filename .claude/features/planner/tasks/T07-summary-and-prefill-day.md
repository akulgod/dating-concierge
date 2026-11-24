# T07: Summary line and Swipe again pre-fill show the day

Feature: planner
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T06
Covers: AT37 (summary), AT20 (summary part), AT40 (summary placement), AT41 (pre-fill part)

## Goal
A stored day appears in the summary line between the group size and the time, on every screen that already shows the summary. Swipe again's pre-filled setup carries the stored day, or "Not sure yet" for a timed session without one.

## Context to read first
- `CLAUDE.md` (*Setup answers never go in a URL*; the summary shows on six views only)
- `src/lib/core/setup.ts` (`summaryLine`, `prefillFrom`), `src/lib/core/setup.test.ts`
- `src/lib/core/plan-day.ts` (`formatDay`, `DayAnswer`)
- `src/lib/core/setup-flow.ts` (`initialFlow` already drops a passed day, T05)
- `src/app/s/[code]/page.tsx` (calls `summaryLine(state.session.setup, …)` and `prefillFrom({ setup, areaText, groupSize })`; no change needed)
- `src/app/s/[code]/views/setup-summary.test.ts`
- `.claude/features/planner/spec.md` R32, R33, *Proposed copy*

## Design (copied from plan.md)
- `summaryLine(setup, groupSize)`: `${emoji} ${label} · ${size}`, then ` · ${formatDay(setup.day)}` if `setup.day`, then ` · ${formatWindow(start, end)}` if `setup.time`. "Not sure yet" is never shown.
- `prefillFrom(row)`:
  - `setup === null` → as today plus `day: null`;
  - `setup.time === null` → `day: null`;
  - `setup.time` and `setup.day` → `day: { kind: "date", day: setup.day }`;
  - `setup.time` and no `setup.day` → `day: { kind: "unsure" }`.

  The device-date check (a passed day pre-selects nothing) happens in `initialFlow` on the device (T05, plan D-P9).
- The pre-fill is rendered by the server into results for that participant only, as today. No URL is involved.

## Files
- Modify: `src/lib/core/setup.ts`, `src/lib/core/setup.test.ts`, `src/app/s/[code]/views/setup-summary.test.ts`

## Steps
1. Tests first (below), see them fail.
2. Implement both functions.
3. `npx vitest run src/lib/core/setup.test.ts src/app/s/[code]/views/setup-summary.test.ts`, then `npm test`, `npm run check`.

## Tests
`src/lib/core/setup.test.ts`:
- **"AT37: summary with a day"**: `summaryLine({ occasion: "date", time: { block: "dinner", start: 1140, end: 1320 }, day: "2026-11-28" }, 2) === "💘 Date · 2 people · Sat 28 Nov · 7 PM – 10 PM"`.
- **"AT37/AT20: summary without a day"**: the same with `day: null` → `"💘 Date · 2 people · 7 PM – 10 PM"`. The result doesn't contain `"Not sure"`.
- **"AT37: untimed summary"**: `{ occasion: "date", time: null, day: null }`, 2 → `"💘 Date · 2 people"`.
- **"solo with a day"**: `{ occasion: "solo", time: { block: "afternoon", start: 840, end: 1080 }, day: "2026-12-01" }`, 1 → `"🧭 Solo adventure · Just you · Tue 1 Dec · 2 PM – 6 PM"`.
- **"AT41: pre-fill the day"**:
  - `prefillFrom({ setup: { occasion: "date", time: dinner, day: "2026-11-28" }, areaText: null, groupSize: 2 }).day` → `{ kind: "date", day: "2026-11-28" }`;
  - `day: null` with a time → `{ kind: "unsure" }`;
  - `time: null` → `null`;
  - `setup: null` → `null`.
- **"AT41: end to end pre-fill"**: `initialFlow(prefillFrom({ … day: "2026-11-28" … }), "2026-11-27").day` → the date; with today `"2026-11-29"` → `null`; for a timed setup with `day: null` → `{ kind: "unsure" }`.
- Existing summary and pre-fill tests keep passing with `day: null` added to their literals.

`src/app/s/[code]/views/setup-summary.test.ts`:
- **"AT40: the day only via the summary"**: `page.tsx` contains no `formatDay`, `plan_day` or `.day` access other than through `summaryLine(`/`prefillFrom(`: `expect(page).not.toMatch(/formatDay|plan_day|setup\.day/)`. `join.tsx` doesn't contain `day`. The existing "AT11: summary on the six allowed views only" keeps passing unchanged (it proves the day never shows on join, full, expired, not-found or swipe).

Manual check **M10** (PR; AT37, AT40): create a session with Date, 2 people, a date tile and "Dinner and a bit".
- Expected on the share screen: the summary line shows "💘 Date · 2 people · <Wkd> <d> <Mon> · 7 PM – 10 PM".
- Open the link in a private window (visitor). Expected: the join screen shows only the occasion, and no weekday, date or time appears anywhere in the page (view source too).
- Check the URL bar and tab title on every screen. Expected: no date.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T07: Summary line and Swipe again pre-fill show the day`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The plan note (T08, T10).
- Any change to which views show the summary.

## Notes / blocked reason
