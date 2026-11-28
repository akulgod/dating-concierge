# My Plans: implementation plan

Spec: ./spec.md (`Status: approved`, 2026-11-27)
Status: building <!-- draft → approved (user only) → building → done -->

## Base
- Branch `feat/my-plans`, cut from `main` after bottom-nav (merged, f9c3b2d). One PR with all 19 tasks (user decision 2026-11-27).
- Order inside the branch: save, list, Invite, Remove, snapshot, Show matches and the landing link first (T01–T13), then "Open here" and the moved screen (T14–T18; D4, D8, D9, D12–D14; R21–R27, R37), then one docs and scans task (T19).

## Design summary
Saving is an explicit tap on four session screens. The session's Server Action (posted from `/s/<code>`, so the participant cookie is sent) checks the caller's view, creates a one-time **save code** (random, stored hashed in `plan_handoffs`, 10 per seat per hour) and puts it in an httpOnly cookie `plan_save` scoped to `/account`. The browser then navigates to the Route Handler `GET /account/plans/save`, which checks the sign-in, redeems the code in one SQL function (`redeem_plan_save`: the seat, the session live, at most one account per seat) and creates a `saved_plans` row: the auth user ID, the participant ID (set null when the session is deleted), the saved time and a copy of the setup. Signed out, the code waits in its cookie through sign-in, then the same route finishes the save. Matches are copied into the row (`match_source`, `match_ids`, `match_kinds`) only when results are final: at save, or in an `after()` job scheduled by the swipe that finishes the session, run by a session-neutral recorder that derives the results with the same pure rules as the results screen. My Plans (`/account/plans`, proxy-covered by name) lists the holder's rows: live rows read status through a read-only seat loader (`deriveSessionState` for that seat, no writes, no Google or OpenAI), ended rows read the snapshot; "Show matches" fetches Place Details fresh for snapshot place IDs (no photos, no hours, 20 per account per hour). "Open here" creates a one-time **move code** (60 s, 5 per seat per hour) in an httpOnly cookie scoped to `/s/<code>`; the session's Route Handler `GET /s/<code>/open` redeems it in one SQL function (`redeem_seat_move`) which replaces the seat's token hash and keeps the old hash in `moved_tokens`; `resolveView` gains `moved` for a cookie that matches only a replaced hash. Session code never imports account code; the only things crossing are the two codes, each in its own cookie, and two path constants in a neutral core module.

## Data model
All new tables: RLS on, no policies, `revoke all … from anon, authenticated`; every function `security invoker set search_path = ''`, `revoke execute … from public, anon, authenticated`, `grant execute … to service_role`. Inputs are validated inside each function (`raise exception … using errcode = '22023'` on a bad hash, null id, or unknown participant).

### Migration 1 (T01): `my_plans_handoffs`
```sql
plan_handoffs (
  code_hash      text primary key check (code_hash ~ '^[0-9a-f]{64}$'),   -- SHA-256 hex of the code
  kind           text not null check (kind in ('save','move')),
  participant_id uuid not null references participants(id) on delete cascade,
  created_at     timestamptz not null default now()
)  -- indexes: (participant_id), (created_at)
plan_handoff_taps (                       -- rate-limit record only; purged after 1 hour
  id bigint generated always as identity primary key,
  participant_id uuid not null references participants(id) on delete cascade,
  kind text not null check (kind in ('save','move')),
  created_at timestamptz not null default now()
)  -- index: (participant_id, kind, created_at)
```
- `begin_plan_save(p_participant uuid, p_code_hash text) returns text`: `'ok' | 'limited'`.
  1. Validate (`p_participant` not null, hash matches the regex).
  2. `perform 1 from participants where id = p_participant for update`; not found → raise 22023. (The row lock serialises taps of one seat.)
  3. If `count(*)` of `plan_handoff_taps` for this participant, kind `'save'`, `created_at > now() - interval '1 hour'` is `>= 10` → return `'limited'` (nothing inserted).
  4. Insert the tap, insert `(p_code_hash, 'save', p_participant)` into `plan_handoffs`, return `'ok'`.
- `purge_plan_handoffs() returns integer`: deletes `plan_handoffs` where (`kind='save'` and `created_at <= now() - interval '10 minutes'`) or (`kind='move'` and `created_at <= now() - interval '60 seconds'`), and `plan_handoff_taps` where `created_at <= now() - interval '1 hour'`; returns the total rows deleted. (T02 replaces it to also purge `plan_match_requests`.)
- `scripts/db-cleanup.mjs` calls `purge_plan_handoffs` (always runs, own error message, like the other purges).

### Migration 2 (T02): `my_plans_saved`
```sql
plan_match_ids_ok(a text[]) returns boolean immutable  -- 1-D or empty, ≤ 30 items, each non-null and ~ '^[A-Za-z0-9_-]{1,255}$'

saved_plans (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  participant_id uuid unique references participants(id) on delete set null,   -- one account per seat; null once the session is deleted
  saved_at       timestamptz not null default now(),
  occasion   text check (occasion in ('date','night_out','birthday','solo','family','hanging_out')),
  time_block text check (time_block in ('brunch','afternoon','dinner','night','late','custom')),
  time_start smallint check (time_start between 0 and 1410 and time_start % 30 = 0),
  time_end   smallint check (time_end   between 0 and 1410 and time_end   % 30 = 0),
  plan_day   date,
  group_size smallint not null check (group_size between 1 and 6),
  match_source text check (match_source in ('catalogue','places')),
  match_ids    text[] check (match_ids is null or public.plan_match_ids_ok(match_ids)),
  match_kinds  text[] check (match_kinds is null or match_kinds <@ array['restaurant','bar','cafe','bowling_alley','arcade','escape_room','park','museum']),
  check (num_nulls(time_block, time_start, time_end) in (0, 3)),
  check ((match_source is null and match_ids is null and match_kinds is null)
      or (match_source = 'catalogue' and match_ids is not null and match_kinds is null)
      or (match_source = 'places' and match_ids is not null and match_kinds is not null
          and cardinality(match_kinds) = cardinality(match_ids)))
)  -- index: (user_id, saved_at desc)
plan_match_requests (                     -- Show matches / Try again limit; purged after 1 hour
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
)  -- index: (user_id, created_at)
```
`match_ids` null = results not final yet (never "ended before everyone finished" until the session has ended). `match_ids = '{}'` = everyone finished, no match. `match_kinds` is our own place kind per place ID (not Google content; spec D15, user decision 2026-11-27).
- `redeem_plan_save(p_code_hash text, p_user uuid) returns table(result text, session_id uuid)`; `result` ∈ `'saved' | 'already' | 'invalid'`.
  1. Validate.
  2. `delete from plan_handoffs where code_hash = p_code_hash and kind = 'save' and created_at > now() - interval '10 minutes' returning participant_id` → none → `('invalid', null)`. (Used once, even when the rest refuses.)
  3. Read the participant's session (`id, expires_at, occasion, time_block, time_start, time_end, plan_day, group_size`); `expires_at <= now()` → `('invalid', null)`.
  4. `select user_id from saved_plans where participant_id = v_pid for update`: found → `('already', s.id)` if it is `p_user`, else `('invalid', null)`.
  5. Insert the row (setup copied from the session) `on conflict (participant_id) do nothing returning id`; nothing inserted (a race) → re-read the owner and answer as in step 4. Return `('saved', s.id)`.
- `plan_snapshot_pending(p_session uuid) returns boolean`: exists a `saved_plans` row whose participant is in that session and `match_ids is null`.
- `record_plan_matches(p_session uuid, p_source text, p_ids text[], p_kinds text[]) returns integer`: `update saved_plans sp set match_source, match_ids, match_kinds from participants p where sp.participant_id = p.id and p.session_id = p_session and sp.match_ids is null`; returns the row count. Never overwrites a recorded snapshot.
- `begin_plan_match_request(p_user uuid) returns boolean`: `pg_advisory_xact_lock(hashtextextended(p_user::text, 0))`; if rows for `p_user` with `created_at > now() - interval '1 hour'` `>= 20` → `false`; else insert and `true`.
- `create or replace purge_plan_handoffs()`: as in migration 1, plus `delete from plan_match_requests where created_at <= now() - interval '1 hour'`.

### Migration 3 (T14): `my_plans_move`
```sql
moved_tokens (
  session_id uuid not null references sessions(id) on delete cascade,
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  primary key (session_id, token_hash)
)  -- no time, no seat, no account: deleted only with the session
```
- `begin_seat_move(p_user uuid, p_plan uuid, p_code_hash text) returns table(result text, session_id uuid, code text)`; `result` ∈ `'ok' | 'limited' | 'invalid'`.
  1. Validate.
  2. Join `saved_plans sp` → `participants p` → `sessions s` where `sp.id = p_plan and sp.user_id = p_user`; not found, `participant_id` null, or `s.expires_at <= now()` → `('invalid', null, null)`.
  3. `select … from participants where id = v_pid for update`.
  4. Taps of kind `'move'` in the last hour `>= 5` → `('limited', null, null)`.
  5. Insert tap and `(p_code_hash, 'move', v_pid)`; return `('ok', s.id, s.code)`.
- `redeem_seat_move(p_session uuid, p_code_hash text, p_caller_hash text, p_new_hash text) returns text`; `'moved' | 'same' | 'own_seat' | 'invalid'`. `p_caller_hash` may be null.
  1. Validate (`p_session` not null; `p_code_hash`, `p_new_hash` and a non-null `p_caller_hash` match the hash regex).
  2. `delete from plan_handoffs h using participants p where h.code_hash = p_code_hash and h.kind = 'move' and h.participant_id = p.id and p.session_id = p_session and h.created_at > now() - interval '60 seconds' returning h.participant_id` → none → `'invalid'`.
  3. Session `p_session` missing or `expires_at <= now()` → `'invalid'`.
  4. `select token_hash into v_old from participants where id = v_pid for update`.
  5. `p_caller_hash = v_old` → `'same'` (nothing changes).
  6. `p_caller_hash` is the `token_hash` of another participant of `p_session` → `'own_seat'` (nothing moves; the code stays used).
  7. `insert into moved_tokens values (p_session, v_old) on conflict do nothing`; `update participants set token_hash = p_new_hash where id = v_pid`; return `'moved'`. Picks, swipes, `finished_at`, `round2_finished_at`, role and `created_at` are untouched, so join order, counts and every other view are unchanged.

## Access control
| Resource | anonymous / visitor | participant (own seat, cookie) | account holder (own rows) | other account | owner (dashboard) | enforced by |
|---|---|---|---|---|---|---|
| `plan_handoffs`, `plan_handoff_taps` | none | creates a save code for own seat only, through `begin_plan_save` | creates a move code only for own saved plan (`begin_seat_move`) | none | all | RLS deny-all; functions take the participant from `loadSessionView` (cookie) or the plan from `user_id = getUser().id` |
| `saved_plans` | none | none (session code never reads it; only `plan_snapshot_pending` / `record_plan_matches` by session id) | select / delete `where user_id = <getUser().id>`; insert only by `redeem_plan_save` | none, by any request (every query filters `user_id`) | all (D6) | RLS deny-all; server filters |
| `plan_match_requests` | none | none | counted by `begin_plan_match_request(<own id>)` | none | all | RLS deny-all |
| `moved_tokens` | none | written by `redeem_seat_move`, read by `loadSessionView` for the caller's own cookie hash | never | never | all | RLS deny-all; session code only |
| Participant token | n/a | replaced only by `GET /s/<code>/open` with a valid move code | never sees or sets it | never | all | route handler under `/s/<code>`; scans |

Rules, exactly:
- Save code: created only when `loadSessionView(code)` returns a caller and `canSave(view, kind)`; one code row is bound to `caller.id`.
- Saved plan read: `select … from saved_plans where user_id = $uid [and id = $plan]`. Remove: `delete … where id = $plan and user_id = $uid`.
- Move code: created only by `begin_seat_move($uid, $plan, …)`, which joins on `sp.user_id = $uid`.
- Moved view: `resolveView` returns `moved` only when the session exists and isn't expired, the cookie hash matches no participant of that session, and `moved_tokens` has `(session_id, cookie hash)`.

## Fixed values
`src/lib/core/plan-handoff.ts` (T03; neutral and client-safe: no `node:` imports; both sides may import it):
- `SAVE_COOKIE = "plan_save"`, `SAVE_COOKIE_PATH = "/account"`, `SAVE_HANDOFF_PATH = "/account/plans/save"`
- `SAVE_CODE_TTL_S = 600` (enforced in SQL), `SAVE_COOKIE_MAX_AGE_S = 900` (longer than the code, so an expired code reaches the server and shows the failure copy, AT21), `SAVE_TAPS_PER_HOUR = 10`
- `MOVE_CODE_TTL_S = 60`, `MOVE_COOKIE_MAX_AGE_S = 60`, `MOVES_PER_HOUR = 5`
- `moveCookieName(sessionId) = "mv_" + sessionId`; `movePath(code) = "/s/" + code + "/open"`; `OWN_SEAT_PARAM = "seat"`, `OWN_SEAT_VALUE = "own"`, `ownSeatPath(code) = "/s/" + code + "?seat=own"`
- `canSave(view, kind)`: true for `share`, `waiting`, `results`; for `waiting_pool` only when `kind !== "solo"` (solo renders "Getting your cards ready…" there); false for every other view.
- `type SaveStartState = { kind: "idle" | "ok" | "limited" | "failed" | "not_allowed" }`
- `type PlanStatus = "your_turn" | "waiting" | "results"`; `planStatus(view)`: `share | picks | waiting_picks | swipe` → `your_turn`; `waiting | waiting_pool` → `waiting`; `results` → `results`; anything else (`default`) → `null`.
- `type SeatStatus = { code: string; areaText: string | null; status: PlanStatus; joined: number; groupSize: number }`

`src/lib/core/my-plans.ts` (T03; account side, client-safe):
- `PLANS_PATH = "/account/plans"`, `MATCH_REQUESTS_PER_HOUR = 20`, `NEXT_FIELD = "next"`, `NEXT_PLANS = "plans"`, `NEXT_COOKIE = "acct_next"`, `NEXT_COOKIE_MAX_AGE_S = 600`
- Notices (values of the existing `acct_notice` cookie): `PLAN_SAVED = "plan_saved"`, `PLAN_ALREADY = "plan_already"`, `PLAN_SAVE_FAILED = "plan_save_failed"`; `type PlansNotice = "plan_saved" | "plan_already" | "plan_save_failed" | "google_failed" | null`; `parsePlansNotice(value)`.
- `snapshotSetup(row: { occasion; time_block; time_start; time_end; plan_day }): StoredSetup | null`: null when `occasion` is null; throws `Error("unknown occasion" | "unknown time_block")` like `getSessionByCode`.
- `planTitle(setup, groupSize)`: `summaryLine(setup, groupSize)` when setup is non-null; else `"A plan · Just you"` (size 1) or `` `A plan · ${n} people` ``.
- `endedOutcome(matchIds: readonly string[] | null)`: null → `"unfinished"`, `[]` → `"none"`, else `"matches"`.
- `type SavedPlanRecord = { id; participantId: string | null; savedAt: Date; setup: StoredSetup | null; groupSize: number; matchSource: "catalogue" | "places" | null; matchIds: string[] | null; matchKinds: PlaceKind[] | null }`
- `type PlanRowData = { id: string; title: string; day: string | null; savedAt: string /* ISO */; live: { area: string | null; status: PlanStatus; inviteCode: string | null } | null; ended: "matches" | "none" | "unfinished" | null }` (exactly one of `live` / `ended` is null).
- `toPlanRow(rec, seat: SeatStatus | null): PlanRowData`: `live` when `seat` is non-null (`inviteCode = seat.code` only when `seat.groupSize > 1 && seat.joined < seat.groupSize`), else `ended = endedOutcome(rec.matchIds)`. Never copies match ids, counts or the participant id.
- `splitPlans(rows, today: string)`: Past = `live === null` or (`day !== null && day < today`); Upcoming = the rest. Upcoming: `day` ascending, null days last, ties by `savedAt` descending. Past: key `day ?? localDate(new Date(savedAt))` descending, ties by `savedAt` descending.
- `inviteFor(row, section)`: `row.live?.inviteCode` when section is `"upcoming"`, else null.
- `afterSignInPath({ pendingSave: boolean; next: unknown })`: `SAVE_HANDOFF_PATH` if `pendingSave`; else `PLANS_PATH` if `next === "plans"`; else `"/account"`.
- `PlansActionInputSchema = z.object({ op: z.enum(["remove", "open"]), id: z.uuid() })`; `type PlansActionState = { kind: "idle" } | { kind: "removed"; live: boolean } | { kind: "failed" } | { kind: "limited" } | { kind: "open"; href: string }`.

New `logEvent` names (T03, `src/lib/core/log-event.ts`): `my_plans_save_failed`, `my_plans_load_failed`, `my_plans_move_failed`, `my_plans_matches_failed`, `my_plans_snapshot_failed`.

## Server logic
### Session side (never imports `@/lib/auth`, `core/account`, `core/my-plans`, `flows/my-plans*`, `db/my-plans`, `auth/my-plans`)
- **`handleStartSave(deps, code)`** (T06, `src/lib/flows/plan-save.ts`): deps `{ loadView(code) → { view, kind, callerId }, newCode() → { token, hash }, beginSave(participantId, hash) → "ok" | "limited", setSaveCookie(token), log }`. Invalid code → `not_allowed`. `!callerId || !canSave(view, kind)` → `not_allowed` (no DB write). `beginSave` `limited` → `limited`. `ok` → `setSaveCookie(token)` (only after the DB said ok) → `ok`. Any throw → `log("my_plans_save_failed")`, `failed`.
- **`startSave(code, prev, formData)`** (T06, `src/app/s/[code]/save-action.ts`, `"use server"`): wires `handleStartSave` with `loadSessionView(code, { skipShare: false })`, `generateToken`/`hashToken`, `beginPlanSave` (`src/lib/db/plan-save.ts`), `setSaveCookie` (`src/lib/plan-handoff.ts`: `cookies().set(SAVE_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: NODE_ENV === "production", path: SAVE_COOKIE_PATH, maxAge: SAVE_COOKIE_MAX_AGE_S })`), `logEvent`. Returns `SaveStartState`; the client navigates on `ok`.
- **Seat status and final matches** (T04, `src/lib/flows/plan-seat.ts`, DI, read-only): shared helper `stateFor(deps, session, callerOf, now)` loads participants, treats a pending pool that `isPoolStuck` as not pending (what the seat sees once it falls back), loads the shared deck (`session.deck ?? pool ids when built`), pick decks (only when no shared deck), the caller's swipes, and everyone's likes only when `needsLikes`; returns `{ state: deriveSessionState(…), participants }`.
  - `seatStatus(deps, participantId, now): SeatStatus | null`: no session, or `now >= expiresAt`, or `planStatus(view) === null` → null.
  - `finalMatches(deps, sessionId, now): "nothing_pending" | "gone" | "not_final" | "recorded"`: first `snapshotPending(sessionId)` (false → `nothing_pending`, no other read); session missing/expired → `gone`; state for `participants[0]`; `view !== "results"` or no results → `not_final`; pool built → `getPoolCards(sid, matches)` → `{ source: "places", ids: placeIds, kinds }`; else `getActivitiesInCatalogueOrder(matches)` → `{ source: "catalogue", ids }` (the results screen's order); `record(sessionId, m)` → `recorded`.
- **Wiring** (T05, `src/lib/plan-seat.ts`, `server-only`): `loadSeatStatus(pid)` (throws on DB errors), `isSeatLive(pid)`, `recordFinalMatches(sessionId)` (never throws; logs `my_plans_snapshot_failed`). New in `src/lib/db/sessions.ts`: `getSessionById(id)` (same mapping as `getSessionByCode`, shared private mapper) and `getSeatSessionId(pid)`. New `src/lib/db/plan-snapshot.ts`: `snapshotPending(sessionId)`, `recordPlanMatches(sessionId, m)` (fixed `Error("plan_snapshot")` on failure).
- **After the last finisher** (T05): `SwipeContext` gains `sessionId: string | null`; `RecordSwipeDeps` gains optional `onFinished(sessionId)`, called (inside try/catch) only when this swipe set `finished`; the reply is byte-identical with or without it. `actions.ts` wires `onFinished: (sid) => after(() => recordFinalMatches(sid))`, and `finishSwiping` calls `after(() => recordFinalMatches(state.session.id))` after `markFinished`.
- **Moved view** (T15/T16): `ViewInput.callerMoved?: boolean`; rule right after the expired check: `if (!caller) return input.callerMoved ? "moved" : full ? "full" : "join"`. `SessionStateInput.callerMoved?: boolean` passes through. `loadSessionView` calls `isMovedToken(session.id, tokenHash)` (`src/lib/db/sessions.ts`) only when `caller === null && tokenHash !== null && now < expiresAt`. Join, picks, swipe, finishSwiping, card and photo already act only on their own view or on participant checks, so a moved browser is refused everywhere and redirected/refreshed into `moved`.
- **`handleRedeemMove(deps, code)`** (T17, `src/lib/flows/seat-move.ts`) → `{ to: string }`: invalid code → `"/"`; no session → `/s/<code>`; always `clearMoveCookie`; no well-formed move cookie or `now >= expiresAt` → `/s/<code>`; `redeem(sessionId, hash(moveToken), callerHash, newHash)`: `moved` → `setParticipant(session, newToken, ceil((expiresAt − now) / 1000))` → `/s/<code>`; `own_seat` → `ownSeatPath(code)`; `same` / `invalid` → `/s/<code>`; throw → `log("my_plans_move_failed")` → `/s/<code>`. Route `GET /s/[code]/open` returns `303` with `Cache-Control: private, no-store` and `Referrer-Policy: no-referrer`.

### Account side
- **`loadMyPlans(deps)`** (T08, `src/lib/flows/my-plans.ts`) → `PlansView`: `{ kind: "unavailable" } | { kind: "unreachable" } | { kind: "load_failed" } | { kind: "signed_out"; pendingSave: boolean; googleFailed: boolean } | { kind: "signed_in"; rows: PlanRowData[]; notice: "plan_saved" | "plan_already" | "plan_save_failed" | null }`. Like `loadInterests`: not available → unavailable; `proxyCheck !== "ok"` or `getUser` unreachable → `account_check_failed`, unreachable; no user → signed_out; `list(userId)` or any `seat(pid)` throws → `my_plans_load_failed`, load_failed; rows = `toPlanRow(rec, rec.participantId ? await seat(rec.participantId) : null)`.
- **`handleRemovePlan(deps, input)`** (T08) → `PlansActionState | { kind: "signed_out" }`: parse `PlansActionInputSchema` with `op: "remove"`; user; `remove(userId, id)` → `{ removed, live }`; not removed → failed; throw → failed.
- **`handleSaveRedeem(deps)`** (T08) → `{ kind: "no_code" | "unavailable" | "signed_out" | "unreachable" } | { kind: "done"; notice: "plan_saved" | "plan_already" | "plan_save_failed" }`: no token → `no_code` (before any auth call); then user check; `redeem(hash(token), userId)`: `saved` → `await recordMatches(sessionId)` → `plan_saved`; `already` → `plan_already`; `invalid` → `plan_save_failed`; throw → `my_plans_save_failed`, `plan_save_failed`.
- **`GET /account/plans/save`** (T09): `done` → clear `plan_save`, set `acct_notice` to the notice, `303 → /account/plans`; every other result → `303 → /account/plans` keeping the cookie (the page then shows sign-in with "Sign in to save this plan.", couldn't-check or unavailable). Not in the proxy matcher (it refreshes its own tokens, like the Google callback).
- **Proxy** (T09): matcher exactly `["/account", "/account/interests", "/account/plans"]`; the one-shot notice is expired on a GET of `/account` or `/account/plans`.
- **Sign-in returns** (T10): password success → `redirect(afterSignInPath({ pendingSave, next: formData.get("next") }))`; `POST /account/google` with form field `next=plans` sets `acct_next=plans` (`accountCookieOptions`, 600 s); the callback reads and always clears it: signed in → `afterSignInPath({ pendingSave, next })`; failed → `/account/plans` when `next === "plans"` or a save is pending, else `/account` (with the `google_failed` notice as today).
- **`plansAction(prev, formData)`** (T11, `src/app/account/plans/actions.ts`): `op: "remove"` → `handleRemovePlan`; on `removed` call `refresh()` (`next/cache`); `signed_out` → `redirect(PLANS_PATH)`. `op: "open"` → `{ kind: "failed" }` until T18.
- **`handleShowMatches(deps, planId)` / `handleRetryMatch(deps, planId, index)`** (T12, `src/lib/flows/my-plans-matches.ts`) → `{ kind: "ok"; items: MatchItem[] } | { kind: "ok_one"; item: MatchItem } | { kind: "limited" } | { kind: "failed" } | { kind: "signed_out" }`, `MatchItem = { kind: "activity"; activity: DeckActivity } | { kind: "place"; index: number; view: PlaceView }`. Steps: uuid (and `index` integer 0–29); user; `getPlan(userId, id)` null → failed; `participantId && await seatLive(participantId)` → failed (live plans never show matches); no matches → failed; catalogue → `activities(ids)` (ids order) with no limit; places → `beginRequest(userId)` false → limited (no Google call); `details(placeId)` per ID (Try again: only that index) → `toPlaceView({ id: `${plan.id}:${i}`, placeId, kind }, details, { photo: "none", photoUrl: () => null })`; each unavailable view → `log("my_plans_matches_failed")`.
- **`handleStartMove(deps, formData)`** (T18, `src/lib/flows/my-plans-move.ts`) → `PlansActionState | { kind: "signed_out" }`: parse with `op: "open"`; user; `begin(userId, planId, hash)`: `invalid` → failed; `limited` → limited; `ok` → `setMoveCookie(sessionId, code, token)` → `{ kind: "open", href: movePath(code) }`; throw → `my_plans_move_failed`, failed. Move cookie: `moveCookieName(sessionId)`, `{ httpOnly: true, sameSite: "lax", secure: accountEnv().secure, path: "/s/" + code, maxAge: MOVE_COOKIE_MAX_AGE_S }`.

## Integrations
- **Google Places:** only Place Details for "Show matches" / "Try again", with `DETAILS_FIELD_MASK` via `getPlaceDetailsWithEnv(placeId, { hours: false })`: the snapshot's place ID only, no identifiers, no photos (`photo: "none"`), no hours. Place Details stays out of places-call-log (existing rule), so nothing of it reaches the server log. Failure → couldn't-load row + `my_plans_matches_failed`. Capped at 20 taps per account per hour (`begin_plan_match_request`), on top of the existing `GetPlace` quota.
- **OpenAI:** none.
- **Supabase Auth:** unchanged; `getUser()` on every account request.

## UI
- **Session screens** (T07): `SaveButton` (`src/app/s/[code]/views/save-button.tsx`, client): a `SecondaryButton` "Save to My Plans" in a form using `useActionState(startSave.bind(null, code), { kind: "idle" })`, ref-guarded; `ok` → `window.location.assign(SAVE_HANDOFF_PATH)`; `not_allowed` → `router.refresh()`; `limited` → "Too many tries. Try again in a while."; `failed` → "Something went wrong. Try again?". Placed on `ShareView` (after `ShareControls`), all three `WaitingView` branches and all three `WaitingPoolView` branches (before `RefreshPoller`), and both `ResultsView` branches (before the nudge). Never on join, picks, waiting_picks (including solo waiting_pool), swipe, dead ends or moved. It never says "account" or "sign in".
- **Landing** (T13): `MyPlansLink` (`src/app/shell/my-plans-link.tsx`, server): `<Link href={PLANS_PATH} prefetch={false}>My Plans</Link>`, ≥ 48 px tap target, tokens only; passed as `SetupLauncher`'s new `after` prop so it sits below Start and hides with the setup.
- **My Plans** (T11, `src/app/account/plans/`): `page.tsx` = `<AppShell current="/">` (Plans tab current) → `<main>` → `<Suspense>`; title "My Plans · Swipe it out". Views by `PlansView.kind`: unavailable → `UnavailableView`; unreachable → `UnreachableView retryHref="/account/plans"`; load_failed → "We couldn't load your plans. Try again." + "Try again" link; signed_out → `SignedOutView` with `extra` ("Sign in to save this plan." when a save is pending, else "Sign in to see plans you've saved.") and `next="plans"`; signed_in → `PlansList` (client).
  - `PlansList`: `ScreenHeader title="My Plans"`, the privacy line, the cookie notice or the latest action notice, then Upcoming / Past (`h2`) from `splitPlans(rows, today)` with `today` from `useSyncExternalStore(…, () => localDate(new Date()), () => null)` ("Loading…" until hydrated). No rows → empty state + "Start a plan" (`/`).
  - Live row: title, area, status text; Invite (Upcoming with `inviteCode` only: toggles `ShareControls code showStart={false}`); Remove (one tap). Open (T18): inline confirmation, "Open here" (`PrimaryButton`, submits `op=open`) and "Cancel"; on `{ kind: "open" }` → `window.location.assign(href)` once.
  - Ended row: title, outcome ("No matches this time." / "This plan ended before everyone finished." / Show matches (T12)); Remove → inline "Remove this plan? You can't get it back." with `DangerButton` "Remove" and "Cancel".
  - Show matches (T12, `past-matches.tsx`, client): loading "Loading…", then rows: `ActivityRow` / `PlaceRow` (exported from `results.tsx`, `photos={false}`); an unavailable place row plus a "Try again" `SecondaryButton`; limited → "Too many tries. Try again in a while."; failed → "That didn't work. Try again.".
- **Moved screen** (T16, `src/app/s/[code]/views/moved.tsx`): the occasion line exactly as `JoinView` renders it (when the session has a setup), `ScreenHeader title="This plan is now open on another phone or browser."`, `PrimaryLink href="/" prefetch={false}` "Start a plan". Nothing else. `OwnSeatNotice`: `<p role="status">This browser already has its own place in this plan.</p>`, rendered above any participant view when `searchParams.seat === "own"`.

## Privacy enforcement
1. **No personal data:** saved_plans holds only the R28 columns (pgTAP column list, AT31); no email/name column; queries filter `user_id`; session code never names `user_id`/`saved_plans` (scans). Save only on tap.
2. **Swipes:** snapshot = results-screen matches only (`computeGroupResults` through `deriveSessionState`); live rows carry status only (`PlanRowData` has no counts/ids; unit test).
3. **Results after everyone finishes:** `finalMatches` records only when the derived view is `results`; Show matches refuses live plans.
4. **Links and size:** save needs a seat (`canSave` + caller); a move replaces a token and never inserts a participant; moved browsers get `moved` (no join).
5. **Retention:** `participant_id on delete set null`; codes purged daily and deleted on use; `moved_tokens` cascade with the session; `saved_plans` and `plan_match_requests` cascade with the auth user.
6. **Server-only:** RLS deny-all, `service_role` grants only, `npm run auth:check` proves the data API is denied (T19).
7. **Analytics:** no custom events; codes only in httpOnly cookies; redirect targets carry no code; `?seat=own` is dropped by `maskAnalyticsUrl`; `/account/:path*` and `/s/:code/:path*` are already `private, no-store` (`next.config.ts`).
- Logs: only the five fixed names, never with ids or text.

## Ops & config
- No new dependencies, env vars, hosted services or scheduled jobs. The daily `db:cleanup` gains `purge_plan_handoffs()`.
- **Deploy order (one PR):** `npx supabase db push` (`my_plans_handoffs`, `my_plans_saved`, `my_plans_move`) **before merge**, since the daily cleanup from `main` calls `purge_plan_handoffs` → `npm run auth:check` against hosted (env vars in the shell; new saved-plans checks) → merge. No Vercel or dashboard step; the proxy matcher deploys with the code.
- Before sharing with testers: tell password testers in person that the owner can see their My Plans and move their seats (D6, D10).
- Add to the before-leaving-beta legal review list (T19): owner access to testers' plans and seats (D6, D10); snapshots of the group's matches kept without the others' consent; long-held place IDs (refresh?); the place kind stored beside each ID (spec D15).

## Decisions & risks
- **P1 One PR** (user decision 2026-11-27): all 19 tasks on `feat/my-plans`, Open here after the rest so the save path is reviewable first in the commit history; one docs and scans task at the end.
- **P2 Codes travel in cookies, one per direction:** `plan_save` (path `/account`, set by the session action) and `mv_<sessionId>` (path `/s/<code>`, set by the account action). The browser crosses between areas with `window.location.assign` (a full navigation, so Route Handlers run as real requests and set cookies on 303 responses).
- **P3 A neutral core module** (`core/plan-handoff.ts`) holds the paths, cookie names and limits both sides need, so `src/app/s` never spells "account" (the existing scan) and session code imports nothing from the account area.
- **P4 Read-only seat loader** reuses `deriveSessionState` instead of refactoring `loadSessionView` (the security boundary stays untouched); a stuck pool reads as its fallback.
- **P5 One recorder for both moments** (`recordFinalMatches`): called after the save insert and from `after()` on every finishing swipe; idempotent (`where match_ids is null`), so the save/finish race records exactly once.
- **P6 Our place kind stored with each place ID** (`match_kinds`), so a past place row has its label, art and Maps link when Google can't load it. Confirmed by the user (spec D15).
- **P7 The own-seat notice uses `?seat=own`**, because a Server Component can't clear a cookie; the param carries no secret, shows only to a browser that holds a seat, and analytics drops queries.
- **P8 The save cookie outlives the code** (15 vs 10 minutes) so an expired code shows the failure copy instead of nothing.
- **P9 Sign-in from My Plans returns to My Plans** (`next=plans`, `acct_next` cookie for Google); a pending save always wins. Confirmed by the user (spec D17).
- **P9a Sign-in subtitle:** "Optional. Save things for next time. We keep your email and name, and a plan only when you save it." (user decision, spec D16; T10).
- **P10 Title for pre-setup sessions** is "A plan · N people" (no occasion; spec copy, AT47). Pre-setup sessions were all pairs; a size of 1 can't occur there, but `planTitle(null, 1)` says "A plan · Just you" to match `summaryLine`'s wording.
- **P11 The ended couldn't-load row** is today's results-row couldn't-load state plus a "Try again" button (the spec says "today's couldn't-load state with Try again"; only the card state has Try again today).
- Risk: a swipe already in flight from the old browser when the move commits can still be saved to the seat (it was read as `swipe` before the token changed). It's the seat's own swipe; accepted.
- Risk: a save started on a non-canonical host loses its cookie on the Google canonical redirect; the save then fails with the generic copy. Production has one host; accepted.
- Risk: My Plans load cost grows with live saved plans (≈ 6 queries per live row). Fine for beta.

## Acceptance test mapping
| AT | Task | Test type | Test location / manual steps |
|----|------|-----------|------------------------------|
| AT1 | T06, T08, T11 | unit + manual | `plan-save.test.ts` "share view creates a code"; `my-plans.test.ts` "save redeemed signed in"; M1 |
| AT2 | T04, T07 | unit + manual | `plan-seat.test.ts` "group done, others not → waiting"; `save-copy.test.ts`; M2 |
| AT3 | T03, T08, T10 | unit + manual | `my-plans.test.ts` (core) `afterSignInPath`; `sign-in-return.test.ts`; M3 (password, local), M4 (Google, production) |
| AT4 | T13, T11 | source + manual | `landing-shell.test.ts`, `shell-pages.test.ts`; M5 |
| AT5 | T03 | unit | `src/lib/core/my-plans.test.ts` "splitPlans orders by device date" |
| AT6 | T04 | unit | `plan-seat.test.ts` "results → results", "round 2 with cards → your_turn" |
| AT7 | T14, T17, T18 | DB + unit + manual | `my_plans_move.test.sql` "same leaves the token"; `seat-move.test.ts` "same"; `plans-copy.test.ts`; M13 |
| AT8 | T14, T15, T16, T17 | DB + unit + manual | pgTAP "moved"; `view.test.ts` "moved"; M14 |
| AT9 | T03, T11 | unit + manual | `my-plans.test.ts` (core) `toPlanRow` / `inviteFor`; M6 |
| AT10 | T08, T11 | unit + manual | `my-plans.test.ts` (flows) remove; M7 |
| AT11 | T11 | source + manual | `plans-copy.test.ts` empty state; M8 |
| AT12 | T03, T12 | unit + manual | `endedOutcome`; `my-plans-matches.test.ts`; M9 |
| AT13 | T02, T04, T05 | DB + unit | `my_plans_saved.test.sql` record; `plan-seat.test.ts` finalMatches cases; `record-swipe.test.ts` onFinished |
| AT14 | T08, T12, T02 | unit + DB | flows tests "another account's plan → failed"; db source test `.eq("user_id"`; pgTAP |
| AT15 | T03, T06, T07 | unit + source | `canSave` table; `plan-save.test.ts` not_allowed; `save-copy.test.ts` placement |
| AT16 | T08, T09, T13, T19 | source | `accounts-separation.test.ts` new scans |
| AT17 | T06 | unit | `plan-save.test.ts` "visitor: no code" |
| AT18 | T02, T08 | DB + unit | pgTAP redeem other account → invalid, same → already |
| AT19 | T14, T17 | DB + unit | pgTAP non-owner `begin_seat_move` → invalid; `seat-move.test.ts` forged/absent cookie |
| AT20 | T14, T16, T17 | DB + unit + manual | pgTAP own_seat / replaced-secret; `seat-move.test.ts` own_seat → `?seat=own`; M15 |
| AT21 | T02 | DB | pgTAP 9 min 59 s vs 10 min 1 s |
| AT22 | T02 | DB | pgTAP replay → invalid |
| AT23 | T01, T06 | DB + unit | pgTAP 10/11th/after the hour; `plan-save.test.ts` limited |
| AT24 | T14 | DB | pgTAP 59 s / 61 s / replay |
| AT25 | T14, T18 | DB + unit | pgTAP 5/6th; `my-plans-move.test.ts` limited |
| AT26 | T02, T12 | DB + unit | pgTAP 20/21st; `my-plans-matches.test.ts` limited → no details call |
| AT27 | T04, T02, T14 | unit + DB | `seatStatus` expired → null; pgTAP set null; pgTAP redeem after expiry |
| AT28 | T01, T02, T14 | DB | pgTAP purge and cascades; moved marker survives purge |
| AT29 | T02, T19 | DB + script + manual | pgTAP delete auth user; `auth:check`; M20 |
| AT30 | T02 | DB | pgTAP purge and session delete leave saved_plans |
| AT31 | T02 | DB | pgTAP exact column list |
| AT32 | T05, T19, T16 | unit + source + manual | `record-swipe.test.ts` identical replies; scans; M12 |
| AT33 | T03, T11 | unit + source | `toPlanRow` shape; `plans-copy.test.ts` |
| AT34 | T08, T12, T19 | unit + source | flows deps have no places/LLM; scans; M9 step 4 |
| AT35 | T11, T13 | source + manual | prefetch false; M10 |
| AT36 | T06, T17, T18 | unit + manual | redirect targets in tests; M11 |
| AT37 | T05, T08, T18 | unit | load_failed / save failed / move failed / snapshot failed cases |
| AT38 | T15, T16 | unit + manual | `view.test.ts`; existing `record-swipe.test.ts` not_allowed; M16 |
| AT39 | T12 | unit | `my-plans-matches.test.ts` one failure |
| AT40 | T14 | DB | pgTAP counts and markers unchanged |
| AT41 | T15, T16 | unit + source + manual | `view.test.ts`; `moved-copy.test.ts`; M19 |
| AT42 | T15, T16 | unit + source | `view.test.ts` visitor cases; `moved-copy.test.ts` (marker read only when caller null) |
| AT43 | T15, T16 | unit + manual | `view.test.ts`; M17 |
| AT44 | T15 | unit | `view.test.ts` expired/not_found before moved |
| AT45 | T14 | DB | pgTAP A→B→A, A→B→C |
| AT46 | T19 | source | `accounts-separation.test.ts` |
| AT47 | T03, T11 | unit | `my-plans.test.ts` (core) "titles without a setup" (`planTitle(null, 2)`, `toPlanRow` live and ended) |
| AT48 | T03, T10 | unit + source + manual | `my-plans.test.ts` (core) "after sign-in"; `sign-in-return.test.ts`; M3b (password, local), M4b (Google, production) |
| AT49 | T10 | source | `account-copy.test.ts` subtitle; `sign-in-return.test.ts` "the old subtitle is gone everywhere" |
| AT50 | T06, T09, T17, T18 | unit + manual | `plan-save.test.ts`, `plans-routes.test.ts`, `seat-move.test.ts`, `my-plans-move.test.ts` redirect/href targets (no `?` except `seat=own`); M11 |

### Manual checks (for the PR; run locally with `scripts/cloud-supabase.sh` or local Supabase, a password tester from the dashboard, two browsers or profiles)
- **M1 (AT1):** signed in on browser A, create a pair plan (Dinner and a bit, Tue 1 Dec, Shoreditch), tap "Save to My Plans" on the share screen → `/account/plans` shows "Saved to My Plans." and an Upcoming row "💘 Date · 2 people · Tue 1 Dec · 7 PM – 10 PM", "Shoreditch", "Your turn".
- **M2 (AT2):** group of 4; guest on browser B signed in finishes swiping while others haven't; Save on the done screen → row "Waiting for the others", no number anywhere.
- **M3 (AT3, password):** signed out, finish a pair plan, Save on results → sign-in screen with "Sign in to save this plan."; sign in with password → My Plans "Saved to My Plans.".
- **M4 (AT3, Google, production after deploy):** same with Google.
- **M3b (AT48, password):** signed out, open `/account/plans` → sign in with password → lands on `/account/plans` (the list or the empty state). Sign out, open `/account` → sign in → lands on `/account`. Both sign-in screens show the subtitle "Optional. Save things for next time. We keep your email and name, and a plan only when you save it." (AT49).
- **M4b (AT48, Google, production after deploy):** the same two sign-ins with Google.
- **M5 (AT4):** `/` shows "My Plans" below Start; `curl -s localhost:3000/ > a` with and without the account cookies → `diff a b` empty; tapping it opens `/account/plans` with the Plans tab `aria-current="page"`.
- **M6 (AT9):** plan of 4 with 2 joined: Invite shows the same link and share text as the share screen; after filling the group, reload → no Invite; solo, full pair and Past rows have none.
- **M7 (AT10):** Remove a live row → notice, other browser's session unchanged, Save again works. Remove an ended row → confirmation; Cancel keeps, Remove deletes.
- **M8 (AT11):** new account → empty state and "Start a plan".
- **M9 (AT12, AT34):** with psql delete two saved sessions (one places with 2 matches, one curated with 1); Past rows show title, no area/status/Open/Invite, "Show matches"; tapping shows title+art / names with "Google Maps" and "Open in Google Maps", no photo; devtools network: My Plans load makes no request to Google from the server log (`[places-call]` lines absent), Show matches makes only Place Details calls (not logged, so check the request count in Google Cloud metrics or add a temporary breakpoint).
- **M10 (AT35, production):** Vercel Analytics shows only `/account/plans` and `/s/[code]`; `curl -I` on `/account/plans` → `private, no-store`; hovering the landing link and nav makes no request.
- **M11 (AT36, AT50):** browser history and Vercel request logs after a save, an Open here, a Show matches and a Remove contain no save or move code, seat secret, account ID or setup answer, and no session code under `/account`; the only query parameter anywhere is `seat=own` on a session link.
- **M12 (AT32):** browser B (not saving) records the page HTML and the swipe replies before/after A saves; identical.
- **M13 (AT7):** Open shows the confirmation each time; Cancel does nothing; "Open here" on the seat's own browser opens the same view; another tab keeps working.
- **M14 (AT8):** group of 4, 3 joined, holder done on phone A (browser profile 1); laptop B (profile 2) signed in → Open → Open here → done screen; profile 1 reload → moved screen (occasion, the line, "Start a plan", no Join). Fill the group, reload profile 1 → `curl` HTML of the moved view identical to before.
- **M15 (AT20):** profile 2 already holds seat 3; Open here for seat 2 there → seat 3 view with "This browser already has its own place in this plan."; seat 2 still works on its browser.
- **M16 (AT38):** phone A at card 3 of 5; move; swipe on A → moved screen; B shows card 3.
- **M17 (AT43):** A on done / places waiting / getting-cards-ready while moved → next poll shows the moved screen and polling stops (network tab).
- **M19 (AT41):** on the moved browser, resubmit the old Join form from devtools → still moved, joined count unchanged.
- **M20 (AT29):** account with 3 saved plans and an active seat → delete the account → sessions continue on that browser.

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 | Schema: save codes and tap limits | sonnet | none | A | todo |
| T02 | Schema: saved plans and snapshot | sonnet | T01 | B | todo |
| T03 | Core rules for saving and My Plans | sonnet | none | A | todo |
| T04 | Seat status and final matches flows | sonnet | T03 | B | todo |
| T05 | Record the snapshot after the last finisher | sonnet | T02, T04 | C | todo |
| T06 | Save start on the session side | sonnet | T01, T03 | B | todo |
| T07 | Save button on four session screens | sonnet | T06 | C | todo |
| T08 | My Plans data layer and account flows | sonnet | T02, T03, T05 | D | todo |
| T09 | Proxy and the save redemption route | sonnet | T08 | E | todo |
| T10 | Sign-in returns to My Plans | sonnet | T09 | F | todo |
| T11 | My Plans screen: list, Invite, Remove | sonnet | T10 | G | todo |
| T12 | Show matches for past plans | sonnet | T11 | H | todo |
| T13 | My Plans link on the landing page | sonnet | T03, T09 | F | todo |
| T14 | Schema: moved markers and move codes | sonnet | T02 | C | todo |
| T15 | Core: the moved view | sonnet | T03 | B | todo |
| T16 | Moved screen and own-seat notice | sonnet | T03, T05, T14, T15 | D | todo |
| T17 | Move redemption route | opus | T03, T14 | D | todo |
| T18 | Open here on My Plans | sonnet | T12, T14, T17 | I | todo |
| T19 | Docs, auth:check and scans | sonnet | T01–T18 | J | todo |

Parallel notes: groups run in order A → J; tasks in one group touch no common file:
- A: T01 SQL vs T03 core.
- B: T02 SQL; T04 `flows/plan-seat.ts`; T06 session save files; T15 `core/view.ts`, `core/session-state.ts`, `core/plan-handoff.test.ts` (its `SessionStateInput` field is optional, so T04 is unaffected).
- C: T05 `record-swipe`/`actions.ts`/`db/sessions.ts`/`db/plan-snapshot.ts`; T07 view files; T14 migration, pgTAP and `database.types.ts` (the only types writer in the group; its migration timestamp is later than T02's).
- D: T08 `db/my-plans.ts`, `flows/my-plans.ts`, `auth/my-plans.ts`, `accounts-separation.test.ts`; T16 `db/sessions.ts`, `session-view.ts`, `page.tsx`, `moved.tsx` (after T05, which also edits `db/sessions.ts`); T17 `participant.ts`, the open route, `flows/seat-move.ts`, `db/seat-move.ts`.
- F: T10 account sign-in files vs T13 landing files.
- I: T18 edits `plans-view.tsx`, `actions.ts` and `plans-copy.test.ts` after T11 and T12, and `auth/my-plans.ts` / `db/my-plans.ts` after T08.
- `accounts-separation.test.ts` is edited by T08, T09, T13 and T19, in that order.
Run each in its own worktree when parallel; one at a time per checkout.

## Questions for the user
None open. Answers recorded 2026-11-27:
1. **Shipping:** one PR with all tasks on `feat/my-plans`; the two docs tasks merged into T19; one deploy sequence (`npx supabase db push` → `npm run auth:check` against hosted → merge).
2. **Place kind:** kept beside each saved place ID (`match_kinds`; spec D15).
3. **Sign-in subtitle:** "Optional. Save things for next time. We keep your email and name, and a plan only when you save it." (spec D16; T10).
4. **Sign-in started on My Plans returns to My Plans** (hidden `next` field, 10-minute `acct_next` cookie for Google; spec D17; T10).
