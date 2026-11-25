# T06: Create validates, stores and reads the day

Feature: planner
Status: done
Model: sonnet
Depends on: T01, T05
Covers: AT37 (store), AT38, AT40 (privacy scan), AT42

## Goal
`createSession` requires a Which day? answer with a time window and refuses one without. It validates the date against the server's UTC date −1…+7, stores it in `sessions.plan_day` and reads it back into `SessionRow.setup.day`. The day never reaches Google or OpenAI code.

This task touches 8 files, but 5 of them change by 1 to 3 lines (the action, two db functions, the flow's call site and a privacy-scan needle list). It's kept as one commit so the server never rejects what the UI posts.

## Context to read first
- `CLAUDE.md` (*Setup answers never go in a URL*; `createSession` rejects invalid answers with `parseSetup` before any Google call and logs nothing; Server Action input validated)
- `src/lib/core/setup.ts`, `src/lib/core/setup.test.ts`
- `src/lib/core/plan-day.ts` (T02: `isCalendarDate`, `inCreateRange`, `DAY_UNSURE`)
- `src/lib/flows/create-session.ts`, `src/lib/flows/create-session.test.ts`
- `src/app/actions.ts` (`createSession`)
- `src/lib/db/create-session.ts` (`insertSession`), `src/lib/db/sessions.ts` (`getSessionByCode`)
- `src/lib/setup-privacy.test.ts`
- `src/lib/database.types.ts` (T01 added `plan_day: string | null`)
- `.claude/features/planner/spec.md` R29, R30, R34

## Design (copied from plan.md)
- **`setup.ts`:**
  - `export type StoredSetup = { occasion: OccasionId; time: TimeWindow | null; day: string | null }` (`day` non-null only with `time`). `SetupAnswers = StoredSetup & { groupSize: number }` is unchanged in form.
  - `parseSetup(raw: { occasion; when; timeStart; timeEnd; groupSize; day?: unknown }, now: Date): SetupAnswers | null`. After today's checks have produced `time`:
    - `time === null`: if `raw.day !== null && raw.day !== undefined` → return null. Otherwise `day: null`;
    - `time !== null`: `typeof raw.day !== "string"` → null. `raw.day === DAY_UNSURE` → `day: null`. Otherwise `isCalendarDate(raw.day) && inCreateRange(raw.day, now)` → `day: raw.day`, else null.
  - `summaryLine` and `prefillFrom` are untouched here (T07); they accept the wider type.
- **`flows/create-session.ts`:**
  - the input type gains `day?: unknown`;
  - move `const now = deps.now();` above `parseSetup` and call `parseSetup({ …existing…, day: input.day }, now)`;
  - a null result stays `return { ok: false, error: "failed" }`, with no log and before any dep call (R30).
- **`app/actions.ts`:** add `day: formData.get("day"),` to the input object.
- **`db/create-session.ts` `insertSession`:** inside the existing `setup.time ? { … } : {}` spread, add `plan_day: setup.day`.
- **`db/sessions.ts` `getSessionByCode`:** add `plan_day` to the select string. The setup is `{ occasion, time: null, day: null }` when `time_block` is null, else `{ occasion, time: { … }, day: data.plan_day }`. The DB check guarantees no day without a time.
- **`src/lib/setup-privacy.test.ts`:** add the needles `"plan_day"`, `"planDay"`, `"core/plan-day"` and `"setup.day"` (R34). Don't add a bare `".day"`: it's too broad.

## Files
- Modify: `src/lib/core/setup.ts`, `src/lib/core/setup.test.ts`, `src/lib/flows/create-session.ts`, `src/lib/flows/create-session.test.ts`, `src/app/actions.ts`, `src/lib/db/create-session.ts`, `src/lib/db/sessions.ts`, `src/lib/setup-privacy.test.ts`

## Steps
1. Update the tests (below) and see them fail.
2. Implement in the order setup.ts → create flow → action → db.
3. `npx vitest run src/lib/core/setup.test.ts src/lib/flows/create-session.test.ts src/lib/setup-privacy.test.ts`, then `npm test`, `npm run check`.
4. With local Supabase running, `npm run dev`, create a timed session with a date, then do manual M9 (below).

## Tests
`src/lib/core/setup.test.ts`:
- The `raw()` helper gains `day: "unsure"` by default, and every `parseSetup(...)` call passes `NOW = new Date("2026-11-27T12:00:00Z")`. Existing expected objects gain `day: null`. `raw({ when: "none" })` must then also pass `day: undefined` (or null) to stay valid; write that explicitly in those cases.
- **"AT38: day required with a time"**: `parseSetup(raw({ day: undefined }), NOW)` → null; `raw({ day: null })` → null; `raw({ day: new Blob(["2026-11-28"]) })` → null.
- **"AT38: no day without a time"**: `raw({ when: "none", day: "2026-11-28" })` → null; `raw({ when: "none", day: "unsure" })` → null; `raw({ when: "none", day: "" })` → null; `raw({ when: "none", day: null })` → `{ …, time: null, day: null }`.
- **"AT38: bad dates"**: each of `2026-02-30`, `28/11/2026`, `2026-11-28T10:00`, `2026-11-25`, `2026-12-05`, `""`, `"Unsure"` → null.
- **"AT38: accepted dates"**: `2026-11-26` → `day: "2026-11-26"`; `2026-12-04` → `day: "2026-12-04"`; `"unsure"` → `day: null` with the time kept; custom window `{ when: "custom", timeStart: "1260", timeEnd: "120", day: "2026-11-28" }` → `{ occasion, time: { block: "custom", start: 1260, end: 120 }, day: "2026-11-28", groupSize: 2 }`.
- Update the `prefillFrom` / `summaryLine` test literals to include `day: null`, with no behaviour change.

`src/lib/flows/create-session.test.ts`:
- `SETUP_FIELDS` gains `day: "unsure"`, and `SETUP` gains `day: null`. Every existing test must still pass unchanged otherwise. `NOW` stays `2026-11-16T12:00:00Z`, so date-bearing tests use dates in range of it, or override `now`.
- **"AT37: stores the chosen day"**: with `setupOverrides { when: "dinner", day: "2026-11-18" }` → `insertSession` called with `setup` deep-equal to `{ occasion: "birthday", time: { block: "dinner", start: 1140, end: 1320 }, day: "2026-11-18", groupSize: 2 }`.
- **"AT37: Not sure yet stores no day"**: `{ when: "dinner", day: "unsure" }` → `setup.day === null`, with the time kept.
- **"AT38: refused before anything"**: for each of `{ day: undefined }` (with when night), `{ when: "none", day: "2026-11-17" }`, `{ when: "none", day: "unsure" }`, `{ day: "2026-02-30" }`, `{ day: "28/11/2026" }`, `{ day: "2026-11-17T10:00" }`, `{ day: "2026-11-14" }` (−2) and `{ day: "2026-11-24" }` (+8): the outcome is `{ ok: false, error: "failed" }`, `resolveArea`, `resolveAreaById`, `loadResultsSession`, `insertSession` and `log` are **not** called, and the console spies saw nothing. That last part is already enforced by `afterEach`; also assert `deps.log` has no calls.
- **"AT38: range edges accepted"**: `{ day: "2026-11-15" }` (−1) and `{ day: "2026-11-23" }` (+7) → `ok: true`.
- **"AT42: the day changes no outgoing call"**: run twice with the same area, once with `day: "2026-11-17"` and once with `day: "2026-11-18"`. `resolveArea`'s and `resolveAreaById`'s call arguments are deep-equal across the runs, and the only difference in `insertSession`'s argument is `setup.day`.

`src/lib/setup-privacy.test.ts`:
- **"AT42: the day never reaches OpenAI or Google code"**: extend `needles` with `"plan_day"`, `"planDay"`, `"core/plan-day"`, `"setup.day"`. Also add `"src/lib/db/pool.ts"` and `"src/lib/ensure-pool.ts"` to `paths`. They contain none of the existing needles today (checked when planning).

Manual check **M9** (PR; AT37), with local Supabase:
1. Create a session with Date, 2 people, a date tile 1 day ahead and "Dinner and a bit".
2. `psql "postgresql://postgres:postgres@127.0.0.1:55322/postgres" -c "select plan_day, time_start, time_end from sessions order by created_at desc limit 1"`. Expected: the date as `YYYY-MM-DD`, 1140, 1320.
3. Repeat with "Not sure yet" on Which day?. Expected: `plan_day` empty, times set.
4. Repeat with "Not sure yet" on When. Expected: all three empty.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes (the action and db types compile against the regenerated types)
- [ ] One commit on the feature branch: `T06: Create validates, stores and reads the day`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Showing the day (summary line) and pre-filling it (T07).
- Any DB range check (plan D-P2).
- Logging anything about a refused answer.

## Notes / blocked reason
No deviations. M9 (manual psql check) not run here; the db write is covered by types and build only. Test helper `callsOf` added in create-session.test.ts for typed mock access.
