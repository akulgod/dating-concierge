# Planner (turn the matches into a plan): implementation plan

Spec: ./spec.md (`Status: approved`, commit b2c4d03)
Status: draft <!-- draft → approved (user only) → building → done -->
Branch: `feat/planner`

## Step 0: verify before building (spec V1 to V3)
Checked by the senior-developer on 2026-11-24 against Google's live docs. V1 and V2 need no further work. V3 needs the user's acceptance (question 1). Until the user answers, **T04, T09 and the hours parts of T08 and T10 are blocked**; everything else can start.

- **V1 price tier: verified, no price change.**
  - Places API (New) *Place Data Fields* (https://developers.google.com/maps/documentation/places/web-service/data-fields, page "Last updated 2026-11-09 UTC", read 2026-11-24): `currentOpeningHours` → "Place Details Enterprise", `regularOpeningHours` → "Place Details Enterprise". `rating`, `userRatingCount`, `priceLevel` and `priceRange` are also "Place Details Enterprise", so today's request already bills at Enterprise and stays there. Neither field is "Enterprise + Atmosphere".
  - Pricing (https://developers.google.com/maps/billing-and-pricing/pricing, read 2026-11-24): "Places API Place Details Enterprise", SKU 2D9A-3DE0-3766, $20.00 per 1,000 in the first tier (same as real-places T01b). Request count unchanged (R15), so the `GetPlace` quota is unchanged.
  - For question 2: `timeZone` and `utcOffsetMinutes` are "Place Details Pro", so adding either wouldn't change the price either.
- **V2 representation: verified from the REST reference** (https://developers.google.com/maps/documentation/places/web-service/reference/rest/v1/places, read 2026-11-24):
  - `OpeningHours.periods[]`: `{ open: Point, close: Point }`, "in chronological order, in the place-local timezone". "An empty (but not absent) value indicates a place that is never open, e.g. because it is closed temporarily." The start day of the array is not fixed.
  - `Point`: `day` 0–6 (0 = Sunday), `hour` 0–23, `minute` 0–59, `date` ("Date in the local timezone for the place"), `truncated` ("Truncation occurs when the real hours are outside the times we are willing to return … at most 24 * 7 hours from midnight of the day of the request").
  - **Crossing midnight:** a period's `close` is on a later `day` (and `date`) than its `open`.
  - **24 hours:** regular hours: "if a place is always open (24 hours), the close field will not be set. Clients can rely on always open (24 hours) being represented as an open period containing day with value 0, hour with value 0, and minute with value 0." Current hours: not documented. They're handled by treating a missing or truncated `close` as "open past the end of the range".
  - **Special days and holidays:** `currentOpeningHours` "incorporat[es] any special opening hours" into its periods. `specialDays[]` only flags the dates. Regular hours never include them.
  - **Date range:** `currentOpeningHours` = "the next seven days (including today) … starts at midnight on the date of the request and ends at 11:59 pm six days later", place-local. So it covers today to today + 6 and **not** the morning of today + 7. Hours outside the range are truncated ("open from 10pm yesterday to 6am today … truncated to 12am today to 6am today").
  - **No hours:** the field is absent (`weekdayDescriptions` "will be empty if the hours are unknown").
  - Consequences, designed in *Opening hours* below:
    - our server can't know the place-local "date of the request" exactly (no time zone field, spec R15), so current hours are used only for dates they surely cover, and otherwise regular hours (R16's fallback);
    - a block on today + 6 that runs past midnight, and any plan viewed after its day, uses regular hours;
    - empty `periods` means closed, not unknown.
- **V3 terms: no explicit prohibition found. One unclear item needs the user's acceptance (question 1).**
  - Google Maps Platform Terms (https://cloud.google.com/maps-platform/terms, current version listed as last modified August 26, 2026, read 2026-11-24), §3.2.3(b) "No Caching. Customer will not cache Google Maps Content except as expressly permitted under the Maps Service Specific Terms." Using the hours in server memory for one response, never stored, is the same pattern real-places already uses for every details view (principle 5). **Meets the no-caching rule.**
  - §3.2.3(c) "No Creating Content From Google Maps Content. Customer will not create content based on Google Maps Content." A plan arranged by Google's hours, and the note "Opening hours checked for Sat 28 Nov", is arguably content based on Google Maps Content. The examples given (tracing roads, 3D models, ML training, point-in-polygon) don't cover it. **Unclear**, like the accepted §3.2.3(g) item for OpenAI ranking.
  - Places policies (https://developers.google.com/maps/documentation/places/web-service/policies, "Last updated 2026-11-09 UTC"): "When displaying Places API data without a Google Map, you must include the Google logo … You must retrieve and display attributions for place details". Hours are never displayed. Every place row, planned or not, keeps today's attribution ("Google Maps" text). The note sits in the plan section above attributed rows, and nothing extra is required.
  - If the user accepts, T11 records it in the real-places *Accepted terms breaches and risks* list and in CLAUDE.md principle 5's open-risks line (no principle wording changes otherwise).
- **Live check (manual, for the user, after T09, with a real key):** see M-V2 in T11. It confirms real payloads for an overnight bar, a 24-hour place and a place with a holiday match the shapes above. It isn't a blocker; any mismatch makes the hours "can't be read" (unknown, R17), never wrong-closed.

## Design summary
Two strands meet on the results screen.

**(1) A Which day? setup step** (`src/lib/core/plan-day.ts` date helpers; `setup-flow.ts` gets a fifth step; `src/app/setup/day-step.tsx`):
- It offers 7 date tiles from the device date plus "Not sure yet". It posts a `day` field (`YYYY-MM-DD` or `unsure`), and nothing when When is "Not sure yet".
- `parseSetup(raw, now)` validates it against the server's UTC date −1…+7.
- The day is stored in a new nullable `sessions.plan_day date`. A check needs a time window, and the immutability trigger covers it.
- It's read back into `SessionRow.setup.day`, shown by `summaryLine`, and pre-filled by `prefillFrom` / `initialFlow`.

**(2) A plan computed on every results load** by pure core functions:
- `planner.ts`: roles, split, passes, labels.
- `opening-hours.ts`: parse Google hours, open-for-block verdict.
- `results-plan.ts`: compose with the setup, choose the note.
- In a places session with a stored day and a time window, the existing results-row details fetch adds `currentOpeningHours,regularOpeningHours` to its mask (`loadPlaceDetailsViews`, `hours: true`). The parsed hours stay in `page.tsx`'s results branch: they're turned into a `ResultsPlan` (ids, lines, note) and dropped.
- `ResultsView` renders a `PlanSection` (ordered list of time line + existing row, or Free time) and "Also a match" rows, using today's row components.

Nothing new is logged, stored (except the day), cached, sent to a browser or to a third party.

## Data model
Migration `npx supabase migration new planner_day` (T01):
```sql
alter table public.sessions add column plan_day date;
alter table public.sessions
  add constraint sessions_day_needs_time check (plan_day is null or time_block is not null);

create or replace function public.sessions_setup_immutable() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.occasion is distinct from old.occasion
    or new.time_block is distinct from old.time_block
    or new.time_start is distinct from old.time_start
    or new.time_end is distinct from old.time_end
    or new.group_size is distinct from old.group_size
    or new.plan_day is distinct from old.plan_day then
    raise exception 'session setup is immutable' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.sessions_setup_immutable() from public, anon, authenticated;

drop trigger sessions_setup_immutable on public.sessions;
create trigger sessions_setup_immutable
  before update of occasion, time_block, time_start, time_end, group_size, plan_day on public.sessions
  for each row execute function public.sessions_setup_immutable();
```
- `date` has no time or zone (R29, A5). A null `plan_day` means either "Not sure yet" on Which day?, an untimed session, or a session created before this ships. They can't be told apart and don't need to be (A4).
- `time_block is not null` implies the occasion and the whole window (existing checks), so "a day needs a time window" is one check.
- There's no DB range check against `created_at`. `parseSetup` is the only writer, as for the existing setup columns.
- `is distinct from` rejects both changing a day and adding one later (R31, AT39).
- It's deleted with the session row by today's cleanup (R35). No cleanup change.
- `npm run db:types` regenerates `src/lib/database.types.ts`.

No other table, column or index. Opening hours and plans are never stored.

## Access control
| Resource | Visitor (no cookie / other session) | Participant (own session) | admin | enforced by |
|---|---|---|---|---|
| `sessions.plan_day` read | never (join, full, expired, not-found get no setup beyond the occasion) | summary line on share, picks, waiting_picks, waiting_pool, waiting, results; plan note; results pre-fill | SQL | `page.tsx` passes `summary` only on those views (existing `setup-summary.test.ts`), `JoinView` gets only `occasionInfo` |
| `sessions.plan_day` write | – | only at create, through `parseSetup` | blocked by trigger after insert | `sessions_setup_immutable`, `sessions_day_needs_time` |
| The plan | never | results view only | – | computed only inside `case "results"` of `page.tsx`, which `resolveView` grants only when everyone has finished |
| Opening hours | never | never (server memory, one response) | – | they stay inside `page.tsx`'s results branch; `PlaceViewSchema` is strict and has no hours key |

RLS stays on with no policies or grants. The replaced trigger function keeps execute revoked from `public, anon, authenticated`.

## Core rules (pure, `src/lib/core/`)

### `plan-day.ts` (T02)
```ts
export const DAY_UNSURE = "unsure";                    // the posted value for "Not sure yet" on Which day?
export type DayAnswer = { kind: "date"; day: string } | { kind: "unsure" };
export function isCalendarDate(s: unknown): s is string;  // /^\d{4}-\d{2}-\d{2}$/ and a real date (round-trip through Date.UTC)
export function dayNumber(day: string): number;          // whole days since 1970-01-01 (Date.UTC(y, m-1, d) / 86_400_000)
export function fromDayNumber(n: number): string;        // inverse, "YYYY-MM-DD"
export function addDays(day: string, n: number): string;
export function weekdayOf(day: string): number;          // 0 = Sunday … 6 = Saturday
export function utcDate(now: Date): string;              // now.toISOString().slice(0, 10)
export function localDate(now: Date): string;            // getFullYear/getMonth/getDate of the device, zero-padded
export function formatDay(day: string): string;          // "Sat 28 Nov": WEEKDAYS[w] + " " + d (no pad) + " " + MONTHS[m-1]
export function dayTiles(today: string): { key: string; label: string }[]; // 7 tiles: today "Today", +1 "Tomorrow", +2…+6 formatDay; key = ISO date
export function inCreateRange(day: string, now: Date): boolean; // dayNumber(utcDate(now)) - 1 <= dayNumber(day) <= dayNumber(utcDate(now)) + 7
```
Fixed English arrays: `WEEKDAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]`, `MONTHS = ["Jan",…,"Dec"]`. There's no `Intl` or locale, so the server and every device format the same.

### `setup.ts` changes (T05 type only, T06, T07)
```ts
export type StoredSetup = { occasion: OccasionId; time: TimeWindow | null; day: string | null }; // day only when time (T06)
export type SetupPrefill = { occasion; when; area; groupSize; day?: DayAnswer | null };         // optional: absent = null (T05)
export function parseSetup(raw: { …existing…; day?: unknown }, now: Date): SetupAnswers | null; // T06
export function summaryLine(setup: StoredSetup, groupSize: number): string;                     // T07: day part
export function prefillFrom(row): SetupPrefill;                                                // T07: day part
```
- `parseSetup`, day rules (T06), applied after today's checks:
  - `time === null`: `raw.day` must be `null` or `undefined`, else null (AT38: "Not sure yet" on When plus a day, or plus `unsure`). Then `day: null`.
  - `time !== null`: `raw.day` must be a string, else null (AT38: no answer at all).
    - `"unsure"` → `day: null`;
    - otherwise `isCalendarDate(raw.day) && inCreateRange(raw.day, now)` → `day: raw.day`;
    - else null.
- `summaryLine` (T07): `${emoji} ${label} · ${size}` + (`day` ? ` · ${formatDay(day)}` : "") + (`time` ? ` · ${formatWindow}` : ""). "Not sure yet" is never shown.
- `prefillFrom` (T07): `setup === null` → no `day` key change (`day: null`). With `time === null` → `day: null`. With `time` and `day` → `{ kind: "date", day }`. With `time` and no `day` → `{ kind: "unsure" }`.

### `setup-flow.ts` (T05)
- `SETUP_STEPS = ["occasion", "who", "when", "day", "where"]`. `stepIndicator(i)` = `${i + 1} of 5`.
- `FlowState.day: DayAnswer | null`. New action `{ type: "day"; day: DayAnswer }` sets `day` and `step = 4`.
- `when` action:
  - `kind === "none"` → `when`, `day: null`, `step: 4` (skips Which day?, R27, R28);
  - otherwise → `when`, keeps `day`, `step: 3`.
- `back`: from step 4 → `when?.kind === "none" ? 2 : 3`; otherwise `max(step - 1, 0)`. Answers are kept.
- `initialFlow(prefill?: SetupPrefill, today: string = localDate(new Date()))`: `day` = null unless `prefill.when` is a block or custom. Then it's `prefill.day ?? null`, except a `{ kind: "date" }` with `day < today` (ISO string compare) becomes null (R33: a passed day pre-selects nothing).
- `setupFormFields`: null unless occasion, who and when are set, **and** (`when.kind === "none"` or `day !== null`). Timed answers add `day: day.kind === "unsure" ? "unsure" : day.day`. "Not sure yet" on When adds no `day` key.

### `planner.ts` (T03)
```ts
export type PlanRole = "meal" | "drinks" | "treat" | "activity";
export const CURATED_ROLES: Readonly<Record<string, PlanRole>>; // new-restaurant, street-food, cooking-together → meal; cocktail-bar → drinks; coffee-walk, dessert-run → treat
export const KIND_ROLES: Readonly<Record<PlaceKind, PlanRole>>; // restaurant meal; bar drinks; cafe treat; bowling_alley, arcade, escape_room, park, museum activity
export function roleForSlug(slug: string): PlanRole;            // Object.hasOwn(CURATED_ROLES, slug) ? CURATED_ROLES[slug] : "activity"
export function roleForKind(kind: PlaceKind): PlanRole;
export type Span = { start: number; end: number };             // minutes from midnight of the window's first day; start 0…1410; end > start, may pass 1440
export const NOMINAL_EVENING = { start: 1140, end: 60 } as const;
export function blockCount(minutes: number): number;            // clamp(floor(minutes / 90), 1, 4)
export function splitWindow(start: number, end: number): Span[];
export function rolePreference(startMinute: number): readonly [PlanRole, PlanRole, PlanRole, PlanRole];
export function blockLabel(role: PlanRole, startMinute: number): string;
export const FREE_TIME = "Free time";
export const FREE_TIME_SUBLINE = "Nothing you matched fits here. Wander, rest or improvise.";
export type PlanItem = { id: string; role: PlanRole };
export type Fill = { span: Span; id: string | null; role: PlanRole | null };
export function fillBlocks(spans: readonly Span[], items: readonly PlanItem[], fits: (id: string, span: Span) => boolean): { fills: Fill[]; rest: string[] };
export function timedLine(span: Span, label: string): string;   // `${formatWindow(span.start % 1440, span.end % 1440)} · ${label}`
export function untimedLine(n: number, label: string): string;  // `${n} · ${label}`
```
- `splitWindow`: `L = windowMinutes(start, end)`, `n = blockCount(L)`, `steps = L / 30`, `base = floor(steps / n)`, `extra = steps % n`. Block i has `(base + (i < extra ? 1 : 0)) * 30` minutes, back to back from `start`.
- `rolePreference(m)`, with `c = m % 1440`:
  - `300 ≤ c < 690` → meal, treat, activity, drinks;
  - `690 ≤ c < 840` → meal, activity, treat, drinks;
  - `840 ≤ c < 1050` → activity, treat, meal, drinks;
  - `1050 ≤ c < 1260` → meal, activity, drinks, treat;
  - else (21:00–04:59) → drinks, activity, meal, treat.
- `blockLabel(role, m)`, with `c = m % 1440`:
  - meal: `300 ≤ c < 690` "Brunch", `690 ≤ c < 1020` "Lunch", `1020 ≤ c < 1350` "Dinner", else "Late-night bite";
  - drinks: `c ≥ 1350 || c < 300` "Late-night drinks", else "Drinks";
  - treat: "Coffee & sweets";
  - activity: "Something fun".
- `fillBlocks`: `used = new Set`, `mealPlaced = false`. For `k = 0…3`, for each block in time order whose fill is still empty:
  1. `want = rolePreference(span.start)[k]`;
  2. if `want === "meal" && mealPlaced`, skip the block;
  3. otherwise take the first item, in `items` order, that's not used, has `role === want` and passes `fits(id, span)`. Set the fill, mark it used, and set `mealPlaced` if it's a meal.

  `rest` = the unused items' ids, in `items` order. It takes no counts, swipes, participants or rounds (R6).

### `opening-hours.ts` (T04)
```ts
export type HoursPoint = { date: string | null; day: number; minute: number; truncated: boolean }; // minute = hour*60 + minute; date only in current hours
export type HoursPeriod = { open: HoursPoint; close: HoursPoint | null };
export type OpeningHours = { periods: HoursPeriod[] };
export type PlaceHours = { current: OpeningHours | null; regular: OpeningHours | null }; // null = absent or unreadable
export type HoursVerdict = "open" | "closed" | "unknown";
export function parseOpeningHours(raw: unknown, kind: "current" | "regular"): OpeningHours | null;
export function currentCoverage(current: OpeningHours, fetchedAt: Date): { first: number; last: number } | null; // day numbers
export function hoursVerdict(hours: PlaceHours | null, planDay: string, span: { start: number; end: number }, fetchedAt: Date): HoursVerdict;
```
- **`parseOpeningHours`** returns null (unreadable or absent) unless every rule holds:
  - `raw` is a plain object whose `periods` is an array of at most 100 elements. An empty array is valid: never open.
  - Each element is an object with an `open` point. `close` is absent/undefined (→ null) or a point.
  - A point has integer `day` 0–6, `hour` 0–23 and `minute` 0–59. `truncated` is a boolean or absent (→ false).
  - `current`: every point needs `date: { year, month, day }` forming a real date with `weekdayOf(date) === point.day` (→ ISO string). A period whose open and close are both untruncated needs `close` strictly after `open` (absolute minutes).
  - `regular`: `date` is ignored (→ null). A period with no `close` is allowed only as `open = { day: 0, hour: 0, minute: 0 }` (24 hours).
- **Absolute minutes:** `abs(date, minute) = dayNumber(date) * 1440 + minute`. The block is `s = dayNumber(planDay) * 1440 + span.start`, `e = … + span.end`. The dates it touches run from `floor(s / 1440)` to `floor((e - 1) / 1440)`, so a block ending at exactly midnight touches one date.
- **`currentCoverage`** works out which dates the current hours surely cover:
  - `u = dayNumber(utcDate(fetchedAt))`. The place-local request date D0 is in `[u-1, u+1]` for UTC−12…UTC+14.
  - For every **untruncated open** point with date x, narrow to `D0 ∈ [x-6, x]`. Truncated points and close points aren't used, because their dates may lie outside `[D0, D0+6]`.
  - Let `lo`/`hi` be the resulting bounds. If `lo > hi`, the result is null (inconsistent, so current hours aren't used). Otherwise `{ first: hi, last: lo + 6 }`.
- **Spans:**
  - current: each period is `[open.truncated ? -∞ : abs(open), close === null || close.truncated ? +∞ : abs(close)]`;
  - regular, 24-hour form: one span `(-∞, +∞)`;
  - regular otherwise: for each date d from `firstTouched - 7` to `lastTouched` and each period with `open.day === weekdayOf(d)`, span `[d*1440 + open.minute, (d + ((close.day - open.day + 7) % 7))*1440 + close.minute]`, plus 7 days if that end ≤ the start.
  - Sort by start and merge overlapping or abutting spans (`next.start <= cur.end`, so 6 PM–12 AM plus 12 AM–2 AM is one span, AT15). Then `covers` = some merged span has `start <= s && end >= e`. So opening exactly at the start and closing exactly at the end count as open (R16).
- **`hoursVerdict`:**
  1. `hours === null` → "unknown".
  2. If `current` is set, `currentCoverage` is non-null and covers every touched date → verdict from current spans.
  3. Else if `regular` is set → verdict from regular spans.
  4. Else → "unknown".

  The verdict from spans is "open" if covered, else "closed". An empty `periods` gives "closed" (Google: never open).
- **DST:** all arithmetic is local wall-clock minutes, with no zone conversion (accepted, D-P5).

### `results-plan.ts` (T08)
```ts
export type PlanMatch = { id: string; role: PlanRole; place: boolean; hours: PlaceHours | null };
export type ResultsPlan =
  | { kind: "timed"; items: { line: string; id: string | null }[]; rest: string[]; note: string } // id null = Free time
  | { kind: "untimed"; items: { line: string; id: string }[]; rest: string[]; note: string };
export const NOTE_GENERIC = "Just a suggestion. Check opening times before you go.";
export const NOTE_UNTIMED = "No time set, so here's an order to try. Check opening times before you go.";
export function noteChecked(day: string): string; // `Opening hours checked for ${formatDay(day)}. They can change, so check before you go.`
export function wantsHours(setup: StoredSetup | null, matchCount: number): boolean; // setup?.time && setup.day && matchCount > 0
export function resultsPlan(i: { setup: StoredSetup | null; matches: readonly PlanMatch[]; fetchedAt: Date }): ResultsPlan | null;
```
- `setup === null` (pre-plan-setup) or no matches → null (R2, A1).
- `setup.time === null`, untimed:
  - `fillBlocks(splitWindow(1140, 60), items, () => true)`;
  - `items` = the filled blocks in time order, `untimedLine(n, blockLabel(role, span.start))` with n = 1, 2, …;
  - `note: NOTE_UNTIMED`. Hours are ignored.
- Timed:
  - `spans = splitWindow(time.start, time.end)`;
  - `verdict(m, span) = !m.place || setup.day === null ? "unknown" : hoursVerdict(m.hours, setup.day, span, fetchedAt)`, and `fits = verdict !== "closed"`;
  - if every fill is empty → null (R9);
  - `items` = every block, `timedLine(span, id ? blockLabel(role, span.start) : FREE_TIME)`;
  - `note` = `noteChecked(day)` when `day !== null` and some place match has a non-"unknown" verdict for some block; otherwise `NOTE_GENERIC`.
- It never reads likes, counts, participants or rounds. Its only inputs are the above (R6, R20, AT13, AT24).

## Server logic
- **`createSession`** (`src/app/actions.ts`, T06): it also passes `day: formData.get("day")`. `handleCreateSession` (`src/lib/flows/create-session.ts`) reads `now = deps.now()` first and calls `parseSetup({ …, day: input.day }, now)`. A failure returns `{ ok: false, error: "failed" }` before any Google call and logs nothing (R30). The input type gains `day?: unknown`.
- **`insertSession`** (`src/lib/db/create-session.ts`, T06): it adds `plan_day: setup.day` inside the existing `setup.time ? {…}` spread.
- **`getSessionByCode`** (`src/lib/db/sessions.ts`, T06): it selects `plan_day`. The setup is `{ occasion, time: null, day: null }` with no time, else `{ occasion, time, day: data.plan_day }`.
- **Place details** (T09):
  - `src/lib/places/details.ts`: `DETAILS_HOURS_FIELD_MASK = DETAILS_FIELD_MASK + ",currentOpeningHours,regularOpeningHours"`. `getPlaceDetails(placeId, o, opts: { hours: boolean } = { hours: false })` picks the mask. When `hours` is set, the result's `hours` is `{ current: parseOpeningHours(raw.currentOpeningHours, "current"), regular: parseOpeningHours(raw.regularOpeningHours, "regular") }`; otherwise the key is absent. URL, headers, redirect and cache are unchanged.
  - `PlaceDetails` (`src/lib/core/places.ts`) gains `hours?: PlaceHours`.
  - `src/lib/places/server.ts`: `getPlaceDetailsWithEnv(placeId, opts?: { hours: boolean })`.
  - `src/lib/place-view-loader.ts`: new `loadPlaceDetailsViews(i & { hours: boolean }): Promise<{ view: PlaceView; hours: PlaceHours | null }[]>` holds the single `getPlaceDetailsWithEnv(` call. `hours` = `d.ok ? d.value.hours ?? null : null`. `loadPlaceViews(i)` becomes `(await loadPlaceDetailsViews({ ...i, hours: false })).map((x) => x.view)`. The card route and the swipe page keep calling `loadPlaceViews`.
- **Results** (`src/app/s/[code]/page.tsx`, `case "results"`, T10):
  - Pool:
    - `fetchedAt = new Date()`;
    - the matches use `loadPlaceDetailsViews({ code, sessionId: sid, cards: mRefs, photo: "row", hours: wantsHours(state.session.setup, mRefs.length) })`;
    - near-misses use `loadPlaceViews({ …, cards: nRefs, photo: "none" })`, unchanged;
    - `plan = resultsPlan({ setup, fetchedAt, matches: mRefs.map((r, i) => ({ id: r.id, role: roleForKind(r.kind), place: true, hours: mLoaded[i].hours })) })`;
    - `places.matches = mLoaded.map((x) => x.view)`.
  - Curated: `getActivitiesInCatalogueOrder` also returns `slug`, and `plan = resultsPlan({ setup, fetchedAt: new Date(), matches: matchCards.map((a) => ({ id: a.id, role: roleForSlug(a.slug), place: false, hours: null })) })`.
  - `ResultsView` gets `plan`. The hours never leave this branch.
- No new route, action, job, `logEvent` name or env var.

## Integrations
- **Google Places Details (existing request):** results-screen match rows in a places session with a time window and a stored day add two fields, at the same SKU. The request has no day, time or session data (the URL is `detailsUrl(placeId)` as today). Everything else keeps today's mask:
  - swipe screen, card route (Try again), near-miss rows;
  - curated sessions, untimed sessions, timed sessions with no day.

  Failure is today's couldn't-load row plus `places_details_failed`, and the hours are unknown (fits every block).
- **OpenAI:** none. The day is never sent (R34). The pool build, searches and ranking don't read `plan_day`, enforced by the T06 privacy scan.

## UI
- **Which day?** (`src/app/setup/day-step.tsx`, T05): `ChoiceScreen` with question "Which day?". Tiles: `dayTiles(today)` (📅 emoji, labels "Today", "Tomorrow", "Sun 29 Nov" …) then `{ key: "unsure", ...NOT_SURE }` (🤷 "Not sure yet"). `today` comes from `localDate(new Date())` in a `useState` lazy initializer, so it's computed when the step mounts (R28). `selectedKey` is `"unsure"`, the ISO date, or null. One tap dispatches `{ type: "day" }`, which moves to Where. Back works as on the other steps. Step label "4 of 5".
- **Summary line:** unchanged component. The text gains the day (T07).
- **Results** (`results.tsx`, new `plan-section.tsx`, T10), only in the `hasMatches` branch when `plan !== null`:
  - order: summary line, today's `ScreenHeader` and area line, then `PlanSection`, then "Also a match" + rows of `plan.rest` (only if non-empty), then the nudge;
  - `PlanSection` (server component, no handlers): `<section aria-labelledby="plan-heading">`, `<h2 id="plan-heading">Your plan</h2>`, `<ol>`. Each `<li>` holds `<p>{line}</p>` first, then the row (curated or place row rendered as a `div`) or, for Free time, `<p>{FREE_TIME_SUBLINE}</p>`. Then `<p>{note}</p>`;
  - headings use `text-row-title text-ink`, lines `text-body-sm text-ink`, the sub-line and note `text-body-sm text-ink-muted`. Tokens only, no new component in the snapshot (D7);
  - the row components gain an `as: "li" | "div"` prop (default `"li"`) so planned rows aren't nested lists;
  - with `plan === null`, results are exactly today's markup (R2). The near-miss branch never renders a plan.
- There are no loading, error or empty states of its own: a failed row is today's couldn't-load row, and no plan means today's screen.

## Privacy enforcement
1. **No personal data:** the only new stored item is `plan_day`, an optional date from fixed tiles. Planner modules import nothing from `src/lib/auth` or interests (T08 scan, AT31).
2. **No individual swipes:** `resultsPlan`, `fillBlocks` and `hoursVerdict` take only ids, roles, the setup, hours and a timestamp. A T08 test builds the same matches from different swipe sets and gets identical plans (AT13), and a source scan forbids `like`, `swipe`, `participant`, `count` and `round` in the planner modules. Results copy stays count-free (existing `group-copy.test.ts` R20 regex also covers `plan-section.tsx` via the T10 test).
3. **Results only after everyone finishes:** the plan is computed only in `case "results"`. A T10 source test checks that no other case or view file references the planner.
4. **Links and join:** unchanged. The join view still gets only the occasion (existing test).
5. **Retention:**
   - `plan_day` is deleted with the session (T01 pgTAP).
   - Hours are never stored, cached or logged: the loader has no db import or cache (existing test), `details.ts` has no logging, and a T10 test checks `results.tsx`/`plan-section.tsx` never see `hours`.
   - The note names only the stored day.
6. **Server-only:** hours come from the server fetch. `PlaceViewSchema` is strict (no hours key, T09 test). The browser makes no Google call.
7. **Analytics:** no events, props or URLs added. The day is never in a URL: setup state stays in React (existing `setup-copy.test.ts` R7 scan covers `day-step.tsx`).

## Ops & config
- **Schema change:** `npx supabase db push` against the hosted project **before merge**. `getSessionByCode` selects `plan_day`, so without the column every `/s/[code]` page would fail. Then `npm run db:types` is already committed (CI checks staleness).
- **Deploy order:** `npx supabase db push` → merge. No env var, dependency, quota, dashboard or paid-service change. The `GetPlace` quota and price per request are unchanged (V1).
- `npm run db:test` must pass (T01).

## Decisions & risks
- **D-P1 (column name):** `sessions.plan_day date`, nullable. "day" alone is too generic for a SQL column.
- **D-P2 (validation in code, not DB):** the UTC −1…+7 range is in `parseSetup` only. A DB check against `created_at` would need a non-immutable expression, and `parseSetup` is already the only writer of setup columns.
- **D-P3 (current-hours coverage without a time zone):** current hours are used only for dates they surely cover (`currentCoverage`), else regular hours. Cost: holiday hours are missed when the coverage is uncertain (mostly today − 1 and today + 6) or the plan is viewed after its day. Alternative: question 2.
- **D-P4 (empty periods = closed):** Google documents an empty `periods` as "never open". It's treated as closed, not unknown.
- **D-P5 (DST):** wall-clock minutes. A block in a DST gap or overlap may be checked an hour off. Rare, accepted.
- **D-P6 (abutting periods merge):** AT15 counts 6 PM–12 AM plus 12 AM–2 AM as fitting, so "one period covers" (R16) is read as "one merged span covers".
- **D-P7 (date tile emoji):** 📅 on all 7 date tiles (`PickTile` needs an emoji; the spec gives none). Question 3.
- **D-P8 (truncated or missing close in current hours):** treated as open past the range end. Truncation only happens because the hours continue beyond the 7-day window.
- **D-P9 (prefill and device date):** the server can't know the creator's date, so `prefillFrom` passes the stored day and `initialFlow` drops a passed one on the device.
- **D-P10 (one opus task):** T04, because the hours evaluator is correctness-sensitive date arithmetic against an external format.
- **Risk:** §3.2.3(c) terms position (question 1). Live payload shapes beyond the docs (M-V2; a mismatch yields unknown hours, never a wrong exclusion except an empty `periods`).
- **Spec problem (to the PM, not blocking):** R19/AT23 assume a Try again on results place rows. Today results rows have none: `results.tsx`'s couldn't-load row shows "Couldn't load details." and a Maps link, and the card route serves only the `swipe` view. R19 therefore holds trivially. AT23 is mapped to source tests (no retry on results rows; card route mask unchanged) until the PM rewords it.

## Acceptance test mapping
| AT | Task | Test type | Test location / manual steps |
|----|------|-----------|------------------------------|
| AT1 | T08, T10 | unit + source + manual | `src/lib/core/results-plan.test.ts` "AT1"; `src/app/s/[code]/views/plan-copy.test.ts`; manual M1 (T11) |
| AT2 | T08, T10 | unit + source | `results-plan.test.ts` "AT2"; `plan-copy.test.ts` "AT2/R11" |
| AT3 | T08 | unit | `results-plan.test.ts` "AT3" |
| AT4 | T08 | unit | `results-plan.test.ts` "AT4" |
| AT5 | T08, T10 | unit + source | `results-plan.test.ts` "AT5"; `plan-copy.test.ts` "AT5 curated path" |
| AT6 | T03, T08 | unit | `src/lib/core/planner.test.ts` "AT6"; `results-plan.test.ts` "AT6" |
| AT7 | T03, T08 | unit | `planner.test.ts` "AT7"; `results-plan.test.ts` "AT7 lines" |
| AT8 | T08, T10 | unit + source + manual | `results-plan.test.ts` "AT8"; `plan-copy.test.ts` "AT8 Free time"; manual M2 |
| AT9 | T08 | unit | `results-plan.test.ts` "AT9" |
| AT10 | T03 | unit | `planner.test.ts` "AT10" (five cases) |
| AT11 | T03 | unit | `planner.test.ts` "AT11" |
| AT12 | T08 | unit | `results-plan.test.ts` "AT12" |
| AT13 | T08 | unit | `results-plan.test.ts` "AT13" |
| AT14 | T04 | unit | `src/lib/core/opening-hours.test.ts` "AT14" |
| AT15 | T04 | unit | `opening-hours.test.ts` "AT15" |
| AT16 | T08, T10 | unit + source | `results-plan.test.ts` "AT16"; `plan-copy.test.ts` "AT16 no reason shown" |
| AT17 | T04, T08 | unit | `opening-hours.test.ts` "AT17"; `results-plan.test.ts` "AT17 note and view dates" |
| AT18 | T04 | unit | `opening-hours.test.ts` "AT18" |
| AT19 | T04, T08, T09 | unit | `opening-hours.test.ts` "AT19"; `results-plan.test.ts` "AT19"; `src/lib/places/details.test.ts` "AT19" |
| AT20 | T07, T08, T10 | unit + source | `results-plan.test.ts` "AT20"; `setup.test.ts` "AT20 summary"; `plan-copy.test.ts` "AT21 masks" |
| AT20a | T08, T09 | unit | `results-plan.test.ts` "AT20a"; `details.test.ts` "AT20a default mask" |
| AT21 | T08, T09, T10 | unit + source + manual | `results-plan.test.ts` "AT21 wantsHours"; `details.test.ts` "AT21"; `plan-copy.test.ts` "AT21 masks"; manual M-V2 (T11) |
| AT22 | T09, T10 | unit + source + manual | `details.test.ts` "AT22 schema"; `plan-copy.test.ts` "AT22"; manual M3 (view source) |
| AT23 | T09, T10 | source (spec problem) | `src/app/places-details-privacy.test.ts` "AT23"; `plan-copy.test.ts` "AT23 no retry on results rows" |
| AT24 | T08 | unit + source | `results-plan.test.ts` "AT24" |
| AT25 | T08 | unit | `results-plan.test.ts` "AT25" |
| AT26 | T08 | unit | `results-plan.test.ts` "AT26" |
| AT27 | T08 | unit | `results-plan.test.ts` "AT27" |
| AT28 | T08, T10 | unit + source | `results-plan.test.ts` "AT28"; `plan-copy.test.ts` "AT28 near-miss branch" |
| AT29 | T10 | source + manual | `plan-copy.test.ts` "AT29"; manual M4 |
| AT30 | T10 | source + manual | `plan-copy.test.ts` "AT29" (plan only in results case); manual M5 |
| AT31 | T08 | source | `results-plan.test.ts` "AT31" |
| AT32 | T01, T10 | DB + source + manual | `supabase/tests/planner_day.test.sql`; `plan-copy.test.ts` "AT32"; manual M3 |
| AT33 | T11 | existing tests + manual | `live-match.test.ts`, `record-swipe.test.ts` unchanged; manual M6 |
| AT34 | T10 | source + manual | `plan-copy.test.ts` "AT34"; manual M7 (screen reader) |
| AT35 | T05 | unit + manual | `src/lib/core/setup-flow.test.ts` "AT35"; manual M8 |
| AT36 | T02, T05 | unit + manual | `src/lib/core/plan-day.test.ts` "AT36"; `setup-flow.test.ts` "AT36"; manual M8 |
| AT37 | T01, T06, T07 | DB + unit + manual | `planner_day.test.sql`; `src/lib/flows/create-session.test.ts` "AT37"; `setup.test.ts` "AT37"; manual M9 (psql) |
| AT38 | T02, T06 | unit | `plan-day.test.ts` "AT38"; `setup.test.ts` "AT38"; `create-session.test.ts` "AT38" |
| AT39 | T01 | DB | `planner_day.test.sql` |
| AT40 | T05, T06, T07 | source + manual | `src/app/setup/setup-copy.test.ts` R7 scan (covers `day-step.tsx`); `src/lib/setup-privacy.test.ts` "AT42"; existing `setup-summary.test.ts`; manual M10 |
| AT41 | T05, T07 | unit + manual | `setup-flow.test.ts` "AT41"; `setup.test.ts` "AT41"; manual M11 |
| AT42 | T06 | unit + source | `create-session.test.ts` "AT42"; `src/lib/setup-privacy.test.ts` "AT42" |
| AT43 | T01 | DB | `planner_day.test.sql` "AT43" |

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 | Schema: `sessions.plan_day`, check, immutability, pgTAP, types | sonnet | none | A | todo |
| T02 | Core: Which day? date helpers (`plan-day.ts`) | sonnet | none | A | todo |
| T03 | Core: planner blocks, roles, passes, labels (`planner.ts`) | sonnet | none | A | todo |
| T04 | Core: opening-hours parse and open-for-block verdict | opus | T02; user answer to question 1 | B | todo |
| T05 | Setup: the Which day? step (reducer and screen) | sonnet | T02 | B | todo |
| T06 | Create validates, stores and reads the day | sonnet | T01, T05 | C | todo |
| T07 | Summary line and Swipe again pre-fill show the day | sonnet | T06 | D | todo |
| T08 | Core: results plan composition and notes | sonnet | T03, T04, T06 | D | todo |
| T09 | Hours fields on results-row details fetches | sonnet | T04; user answer to question 1 | C | todo |
| T10 | Results screen renders the plan | sonnet | T07, T08, T09 | E | todo |
| T11 | Docs, history lines and manual check list | sonnet | T10 | F | todo |

Parallel safety:
- **A:** T01 (`supabase/`, types), T02 (`plan-day.ts`) and T03 (`planner.ts`) touch disjoint files.
- **B:** T04 (`opening-hours.ts`) and T05 (`setup-flow.ts`, one type line in `setup.ts`, `src/app/setup/`) are disjoint.
- **C:** T06 (`setup.ts`, create flow, action, `src/lib/db/`) and T09 (`src/lib/places/`, loader, `core/places.ts`, `place-view.test.ts`) are disjoint.
- **D:** T07 edits `setup.ts`; T08 only creates `results-plan.ts` and imports `setup.ts` types.
- **E:** T10. **F:** T11.

Run groups in order, and tasks in a group concurrently only in separate worktrees.

If question 1 is answered "drop the hours check": remove T04 and T09. T08 then treats every place as fitting (no `hours`, no `noteChecked`), and T10 keeps `loadPlaceViews`.

## Questions for the user
1. **Terms (V3).** Using Google's opening hours to place or leave out places in the plan, and the note "Opening hours checked for Sat 28 Nov", may count as "creating content based on Google Maps Content" (ToS §3.2.3(c)). It's unclear, not a stated ban, and caching is fine.
   - (a) Accept it as a risk, recorded with the 2026-11-16 accepted terms items (recommended).
   - (b) Drop the hours check: every place fits, and the plan is built from roles and times only.
   - (c) Pause the hours part until a legal read.
2. **How sure the "current" hours must be.** Without a time zone field, the server can't tell exactly which 7 days Google's holiday-aware hours cover, so it uses them only when sure and otherwise uses the weekly hours.
   - (a) Keep it that way, no extra field (recommended; matches the approved spec).
   - (b) Also request `timeZone` (same price, since the request is already Enterprise) for exact coverage. This is a spec change for the product-manager.
3. **Date tile emoji.** Tiles need an emoji, and the spec gives none for the date tiles.
   - (a) 📅 on every date tile, 🤷 on "Not sure yet" (recommended).
   - (b) ☀️ Today, 🌙 Tomorrow, 📅 the other five.
