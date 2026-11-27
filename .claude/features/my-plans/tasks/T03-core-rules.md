# T03: Core rules for saving and My Plans

Feature: my-plans
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: none
Covers: AT3 (path rule), AT48 (path rule), AT47 (title rule), AT5, AT9 (invite rule), AT12 (outcome rule), AT15 (canSave), AT33 (row shape)

## Goal
Two pure, client-safe modules hold every fixed value and rule both sides need: `src/lib/core/plan-handoff.ts` (neutral: session and account code may import it) and `src/lib/core/my-plans.ts` (account side only). Five new fixed log event names exist.

## Context to read first
- `CLAUDE.md` (`src/lib/core/` rules; "`server-only` throws outside React Server"; log rules)
- `src/lib/core/view.ts` (`View`), `src/lib/core/group.ts` (`GroupKind`), `src/lib/core/setup.ts` (`StoredSetup`, `summaryLine`, `OCCASIONS`, `TIME_BLOCKS`), `src/lib/core/plan-day.ts` (`localDate`), `src/lib/core/places.ts` (`PlaceKind`, `PLACE_KINDS`)
- `src/lib/db/sessions.ts` `getSessionByCode` (the setup mapping `snapshotSetup` mirrors)
- `src/lib/core/interests.ts` (style of a small account core module), `src/lib/core/log-event.ts`

## Design (copied from plan.md)
Neither module may import anything with `node:` or `server-only` (client components import them). `my-plans.ts` may import `plan-handoff.ts`; `plan-handoff.ts` must not import `my-plans.ts`, `account.ts` or anything under `@/lib/auth`.

`src/lib/core/plan-handoff.ts`:
- `SAVE_COOKIE = "plan_save"`, `SAVE_COOKIE_PATH = "/account"`, `SAVE_HANDOFF_PATH = "/account/plans/save"`
- `SAVE_CODE_TTL_S = 600`, `SAVE_COOKIE_MAX_AGE_S = 900` (comment: longer than the code, so an expired code still reaches the server and gets the failure message), `SAVE_TAPS_PER_HOUR = 10`
- `MOVE_CODE_TTL_S = 60`, `MOVE_COOKIE_MAX_AGE_S = 60`, `MOVES_PER_HOUR = 5`
- `moveCookieName(sessionId: string): string` → `"mv_" + sessionId`; `movePath(code: string): string` → `` `/s/${code}/open` ``; `OWN_SEAT_PARAM = "seat"`, `OWN_SEAT_VALUE = "own"`; `ownSeatPath(code)` → `` `/s/${code}?seat=own` ``
- `canSave(view: View, kind: GroupKind): boolean`: true for `"share"`, `"waiting"`, `"results"`; `"waiting_pool"` only when `kind !== "solo"`; false otherwise.
- `type SaveStartState = { kind: "idle" | "ok" | "limited" | "failed" | "not_allowed" }`
- `type PlanStatus = "your_turn" | "waiting" | "results"`; `planStatus(view: View): PlanStatus | null`: `share | picks | waiting_picks | swipe` → `"your_turn"`; `waiting | waiting_pool` → `"waiting"`; `results` → `"results"`; implemented as a `switch` with `default: return null` (so a view added later maps to null without breaking the build).
- `type SeatStatus = { code: string; areaText: string | null; status: PlanStatus; joined: number; groupSize: number }`

`src/lib/core/my-plans.ts`:
- `PLANS_PATH = "/account/plans"`, `MATCH_REQUESTS_PER_HOUR = 20`, `NEXT_FIELD = "next"`, `NEXT_PLANS = "plans"`, `NEXT_COOKIE = "acct_next"`, `NEXT_COOKIE_MAX_AGE_S = 600`
- `PLAN_SAVED = "plan_saved"`, `PLAN_ALREADY = "plan_already"`, `PLAN_SAVE_FAILED = "plan_save_failed"`; `type PlansNotice = "plan_saved" | "plan_already" | "plan_save_failed" | "google_failed" | null`; `parsePlansNotice(value: string | undefined): PlansNotice` (exactly those four strings, else null).
- `snapshotSetup(row: { occasion: string | null; time_block: string | null; time_start: number | null; time_end: number | null; plan_day: string | null }): StoredSetup | null`: null when `occasion` is null; unknown occasion → `throw new Error("unknown occasion")`; `time_block` null → `{ occasion, time: null, day: null }`; unknown block → `throw new Error("unknown time_block")`; otherwise `{ occasion, time: { block, start, end }, day: plan_day }`.
- `planTitle(setup: StoredSetup | null, groupSize: number): string`: `summaryLine(setup, groupSize)` when setup is non-null; else `"A plan · Just you"` (1) or `` `A plan · ${groupSize} people` ``.
- `endedOutcome(matchIds: readonly string[] | null): "matches" | "none" | "unfinished"`: null → `"unfinished"`, empty → `"none"`, else `"matches"`.
- `type SavedPlanRecord = { id: string; participantId: string | null; savedAt: Date; setup: StoredSetup | null; groupSize: number; matchSource: "catalogue" | "places" | null; matchIds: string[] | null; matchKinds: PlaceKind[] | null }`
- `type PlanRowData = { id: string; title: string; day: string | null; savedAt: string; live: { area: string | null; status: PlanStatus; inviteCode: string | null } | null; ended: "matches" | "none" | "unfinished" | null }`
- `toPlanRow(rec: SavedPlanRecord, seat: SeatStatus | null): PlanRowData`: `title = planTitle(rec.setup, rec.groupSize)`, `day = rec.setup?.day ?? null`, `savedAt = rec.savedAt.toISOString()`. With a seat: `live = { area: seat.areaText, status: seat.status, inviteCode: seat.groupSize > 1 && seat.joined < seat.groupSize ? seat.code : null }`, `ended = null`. Without: `live = null`, `ended = endedOutcome(rec.matchIds)`. The result has exactly these keys (no ids of matches or participants, no counts).
- `splitPlans<T extends Pick<PlanRowData, "day" | "savedAt" | "live">>(rows: readonly T[], today: string): { upcoming: T[]; past: T[] }`: Past = `live === null` or (`day !== null && day < today`); Upcoming = the rest. Upcoming order: `day` ascending, null days last, ties by `savedAt` descending. Past order: key `day ?? localDate(new Date(savedAt))` descending, ties by `savedAt` descending. Doesn't mutate the input.
- `inviteFor(row: PlanRowData, section: "upcoming" | "past"): string | null`: `row.live?.inviteCode ?? null` for upcoming, null for past.
- `afterSignInPath(i: { pendingSave: boolean; next: unknown }): "/account" | "/account/plans" | "/account/plans/save"`: `SAVE_HANDOFF_PATH` when `pendingSave`; else `PLANS_PATH` when `next === "plans"`; else `"/account"`.
- `PlansActionInputSchema = z.object({ op: z.enum(["remove", "open"]), id: z.uuid() })`; `type PlansActionState = { kind: "idle" } | { kind: "removed"; live: boolean } | { kind: "failed" } | { kind: "limited" } | { kind: "open"; href: string }`.

`src/lib/core/log-event.ts`: add `"my_plans_save_failed" | "my_plans_load_failed" | "my_plans_move_failed" | "my_plans_matches_failed" | "my_plans_snapshot_failed"` to `LogEvent`, and to the header comment: My Plans never logs codes, tokens, session codes, seat or account ids, place ids or text.

## Files
- Create: `src/lib/core/plan-handoff.ts`, `src/lib/core/plan-handoff.test.ts`, `src/lib/core/my-plans.ts`, `src/lib/core/my-plans.test.ts`
- Modify: `src/lib/core/log-event.ts`

## Steps
1. Write both test files; see them fail.
2. Implement the modules; `npx vitest run src/lib/core/plan-handoff.test.ts src/lib/core/my-plans.test.ts`; `npm run check`.

## Tests
Test names in plain words (no spec ids).

`src/lib/core/plan-handoff.test.ts`:
- "save shows on share, done, places waiting and results": `canSave` true for `share`, `waiting`, `results` with each of `solo`, `pair`, `group`; `waiting_pool` true for `pair` and `group`, false for `solo`.
- "save never shows elsewhere": false for `join`, `full`, `expired`, `not_found`, `picks`, `waiting_picks`, `swipe`, in every kind.
- "status follows the seat's view": `share`, `picks`, `waiting_picks`, `swipe` → `your_turn`; `waiting`, `waiting_pool` → `waiting`; `results` → `results`; `join`, `full`, `expired`, `not_found` → null.
- "paths and cookie names": `movePath("AbCdEf1234")` = `/s/AbCdEf1234/open`; `ownSeatPath` = `/s/AbCdEf1234?seat=own`; `moveCookieName("x")` = `mv_x`; `SAVE_COOKIE_MAX_AGE_S > SAVE_CODE_TTL_S`; `SAVE_HANDOFF_PATH` starts with `SAVE_COOKIE_PATH + "/"`.
- "client-safe": the source file contains no `node:` and no `server-only`, and doesn't import `account`, `my-plans` or `@/lib/auth`.

`src/lib/core/my-plans.test.ts` (use 2026 dates: Thu 3 Dec 2026 is `2026-12-03`):
- "orders Upcoming and Past by the device date": today `2026-12-03`; live rows with days `2026-12-02`, `2026-12-03`, `2026-12-05`, a live row with no day, and an ended row (`live: null`) with day `2026-11-28` → upcoming days `[2026-12-03, 2026-12-05, null]`, past days `[2026-12-02, 2026-11-28]`.
- "a day moves to Past when the date passes": the same rows with today `2026-12-04` → `2026-12-03` is in Past, first (most recent).
- "an ended no-day plan is placed by its saved date": ended rows `{day: null, savedAt: "2026-11-30T10:00:00"}` (local), `{day: "2026-12-01"}`, `{day: "2026-11-29"}` → past order `2026-12-01`, the no-day row, `2026-11-29`.
- "ties go newest saved first": two upcoming rows with the same day, savedAt `…T09:00` and `…T11:00` → the 11:00 one first; two no-day rows likewise.
- "splitting doesn't change the input array".
- "live row": `toPlanRow(rec, { code: "C0de123456", areaText: "Shoreditch", status: "your_turn", joined: 1, groupSize: 2 })` deep-equals `{ id, title: "💘 Date · 2 people · Tue 1 Dec · 7 PM – 10 PM" (use the real `summaryLine` output for that setup), day: "2026-12-01", savedAt: <iso>, live: { area: "Shoreditch", status: "your_turn", inviteCode: "C0de123456" }, ended: null }` and has exactly those keys.
- "invite only while seats are open": `joined === groupSize` → `inviteCode` null; `groupSize` 1 → null; `joined 2 of 4` → the code; `inviteFor(row, "past")` → null for the open-seats row.
- "ended outcomes": no seat and `matchIds` null → `ended: "unfinished"`; `[]` → `"none"`; `["a"]` → `"matches"`; `live` null in each.
- "titles without a setup": `planTitle(null, 2)` = `"A plan · 2 people"`, `planTitle(null, 4)` = `"A plan · 4 people"`, `planTitle(null, 1)` = `"A plan · Just you"`; and `toPlanRow` for a record with `setup: null`, `groupSize: 2` gives `title: "A plan · 2 people"` both with a seat (live) and without (ended).
- "snapshot setup mapping": null occasion → null; `{ occasion: "date", time_block: null, … }` → `{ occasion: "date", time: null, day: null }`; `dinner`/1140/1320/`2026-12-01` → the window and day; `occasion: "x"` throws; `time_block: "x"` throws.
- "notices": `parsePlansNotice` accepts the four values and returns null for `"deleted"`, `""`, undefined.
- "after sign-in": `{ pendingSave: true, next: null }` → `/account/plans/save`; `{ pendingSave: true, next: "plans" }` → `/account/plans/save`; `{ pendingSave: false, next: "plans" }` → `/account/plans`; `{ pendingSave: false, next: "x" }` and `next: null` → `/account`.
- "action input": `{ op: "remove", id: <uuid> }` parses; `op: "x"` or a non-uuid id fails.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/plan-handoff.test.ts src/lib/core/my-plans.test.ts` passes; `npm test` passes
- [ ] One commit on the feature branch: `T03: Core rules for saving and My Plans`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The `moved` view (T15). Any caller of these modules.

## Notes / blocked reason
