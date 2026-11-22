# Plan setup (occasion, group size, time window; sessions of 1 to 6): implementation plan

Spec: ./spec.md (`Status: approved`)
Status: building <!-- draft → approved (user only) → building → done -->

Two PRs from one spec (D16, D17, R44):
- **PR 1** (branch `feat/plan-setup`): T01–T08. Occasion and When before Where, the summary line, the occasion on the join screen, Swipe again opening the pre-filled setup. Every session is a pair; Who's coming is not shown; a create request with any `groupSize` field is rejected.
- **PR 2** (branch `feat/plan-setup-groups`, cut from `main` after PR 1 merges): T09–T20. Who's coming, sessions of 1 to 6, the 70% rule, counts, N-person rounds and places.

PR 1 alone is shippable. PR 2's design is fixed here too, so PR 1 doesn't paint it into a corner (the setup lists, flow reducer and create flow are built so PR 2 only adds a step and a field).

## Design summary
The setup is one client component (`SetupLauncher` → `SetupFlow`) that holds every answer in React state, with no URL, history or storage change. It's mounted on the landing page (behind Start), on the not-found, expired and full screens ("Start a new one", empty), and on results ("Swipe again" / "Start a new one", pre-filled by the server from the old session). The fixed lists, time rules, summary text and form-field parsing are pure functions in `src/lib/core/setup.ts`. A pure reducer in `src/lib/core/setup-flow.ts` drives the steps. The last step is today's `CreateForm` (the Where field), which posts the answers as hidden inputs to the existing `createSession` action. The server re-validates them with `parseSetup` *before* any Google call (R6). The answers are stored in new `sessions` columns (`occasion`, `time_block`, `time_start`, `time_end`), which a trigger makes immutable. They're read back into `SessionRow.setup`, and `/s/[code]/page.tsx` renders the summary line on the six allowed views and the occasion on the join view only. PR 2 adds `sessions.group_size` (default 2) and a capacity trigger on `participants` that locks the session row, which makes joins race-safe. It replaces the pair-only core rules with N-person versions that are proven equal for pairs (`computeGroupResults`, `round2CardsFor`, `hasRound1MatchIn`, `isLastFinisherAmong`). It generalises `resolveView` and `deriveSessionState` to "full = N joined" and "everyone finished", and derives a `Progress` count object for groups only. Live match runs only when N = 2. The places pipeline delegates to today's exact pair code when N = 2, and uses newly specified N-person rules otherwise.

## Data model

### PR 1, migration `plan_setup` (T02)
```sql
alter table public.sessions
  add column occasion   text check (occasion in ('date','night_out','birthday','solo','family','hanging_out')),
  add column time_block text check (time_block in ('brunch','afternoon','dinner','night','late','custom')),
  add column time_start smallint check (time_start between 0 and 1410 and time_start % 30 = 0),
  add column time_end   smallint check (time_end   between 0 and 1410 and time_end   % 30 = 0);
alter table public.sessions
  add constraint sessions_time_all_or_none check (num_nulls(time_block, time_start, time_end) in (0, 3)),
  add constraint sessions_time_needs_occasion check (time_block is null or occasion is not null),
  add constraint sessions_time_window check (time_start is null or ((time_end - time_start + 1440) % 1440) between 60 and 720);
```
- Minutes since local midnight, no date, no zone (R5, D14). `time_end < time_start` means the next day.
- `occasion is null` marks a pre-deploy session (R35). New sessions always have an occasion (R3). "Not sure yet" = all three time columns null.
- Predefined blocks store their block id *and* their fixed times (copied from `TIME_BLOCKS` by `parseSetup`). The DB doesn't cross-check block against times: `parseSetup` is the only writer.
- **Immutability (R8, AT12):** trigger function `sessions_setup_immutable()` (`before update of occasion, time_block, time_start, time_end on sessions`, `for each row`). It raises `'session setup is immutable'` with errcode `23514` when any of those columns `is distinct from` its old value. `security invoker`, `set search_path = ''`, execute revoked from `public, anon, authenticated`.
- Deleted with the session row by today's cleanup (R42). No new cleanup step.

### PR 2, migration `plan_setup_groups` (T09)
```sql
alter table public.sessions add column group_size smallint not null default 2 check (group_size between 1 and 6);
alter table public.participants drop constraint participants_session_id_role_key;
create unique index participants_one_creator on public.participants (session_id) where role = 'creator';
create index participants_session_id_idx on public.participants (session_id);  -- the dropped unique constraint was the session_id index
```
- Existing rows get `group_size = 2` from the default (R35). No data rewrite.
- **Capacity trigger** `participants_capacity()` (`before insert or update of session_id on participants`, `for each row`, `security invoker`, `set search_path = ''`):
  1. `select group_size into v_size from public.sessions where id = new.session_id for update;` If not found, `return new` and let the FK reject it.
  2. `select count(*) into v_count from public.participants where session_id = new.session_id;`
  3. If `v_count >= v_size`, `raise exception 'session_full' using errcode = '23514';`
  The row lock serialises concurrent joins. Under READ COMMITTED, the count statement takes a fresh snapshot after the lock is granted, so it sees the winner's committed row (R11, AT15).
- `sessions_setup_immutable()` is replaced (`create or replace function`) to also cover `group_size`. The trigger is dropped and re-created as `before update of occasion, time_block, time_start, time_end, group_size`.
- **Join order** = `order by (role = 'creator') desc, created_at, id`. There's no seat column. The creator is always first, and guests follow in insert order.
- `decide_pool_built`, `decide_pool_fallback`, `erase_expired_pick_texts` and `fill_pick` already act on every participant of the session, so they're unchanged for N people (R34).

## Access control
| Resource | Visitor (no cookie / other session) | Participant (own session) | admin | enforced by |
|---|---|---|---|---|
| `sessions.occasion` | join view only, while not full: emoji + label | summary line on share, picks, waiting_picks, waiting_pool, waiting, results; pre-fill on results | SQL | `resolveView` + `page.tsx` passes `occasion` only to `JoinView` |
| `sessions.time_*`, `group_size` | never (they learn only join vs full) | summary line, pre-fill on results; PR 2 counts | SQL | as above; `FullView` gets only `pair: boolean` |
| update of setup columns | – | – (no code path) | blocked by trigger | `sessions_setup_immutable` |
| `participants` insert beyond N | blocked | blocked | blocked | `participants_capacity` trigger |
| joined / finished / picked counts | never | groups (N ≥ 3) only, on swipe, waiting, waiting_pool | – | `groupProgress` returns null otherwise; `loadSessionView` passes it only on those views |
| others' swipes in a swipe request | – | pairs only, one card, likes only (today's rule) | – | `handleSwipe` reads nothing when `groupSize !== 2` |

RLS stays on with no policies or grants. The new functions have execute revoked from `public, anon, authenticated`.

## Core rules (pure, `src/lib/core/`)

### `setup.ts` (T01; PR 2 changes in T16)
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
export type SetupAnswers = { occasion: OccasionId; time: TimeWindow | null };        // PR 2 adds groupSize: number
export type WhenAnswer = { kind: "none" } | { kind: "block"; id: TimeBlockId } | { kind: "custom"; start: number; end: number };
export type SetupPrefill = { occasion: OccasionId | null; when: WhenAnswer | null; area: string }; // PR 2 adds who

export function windowMinutes(start: number, end: number): number;    // (end - start + 1440) % 1440
export function isValidWindow(start: number, end: number): boolean;   // both ints, % 30 === 0, 0..1410; 60 <= minutes <= 720
export function formatTime(min: number): string;      // 0→"12 AM", 660→"11 AM", 720→"12 PM", 1290→"9:30 PM"
export function formatWindow(start: number, end: number): string;     // `${formatTime(start)} – ${formatTime(end)}` (U+2013, spaces)
export const TIME_OPTIONS: readonly number[];          // 0, 30, …, 1410 (48 values)
export function summaryLine(setup: SetupAnswers, groupSize: number): string;
//   `${emoji} ${label} · ${size}` + (time ? ` · ${formatWindow(start, end)}` : "")
//   size: 1 → "Just you", n → `${n} people`; separator is " · " (U+00B7 with spaces)
export function occasionInfo(id: OccasionId): { emoji: string; label: string };
export function parseSetup(raw: { occasion: unknown; when: unknown; timeStart: unknown; timeEnd: unknown; groupSize: unknown }): SetupAnswers | null;
export function prefillFrom(row: { setup: SetupAnswers | null; areaText: string | null }): SetupPrefill;
```
`parseSetup` rules (the values are `FormData.get` results: `string | File | null`):
- `occasion`: a string equal to an `OCCASIONS` id, else null.
- `when`:
  - `"none"` → `time: null`;
  - a `TIME_BLOCKS` id → that block's `{ block, start, end }`;
  - `"custom"` → `timeStart` and `timeEnd` must each match `/^\d{1,4}$/`, parse to ints, and pass `isValidWindow` → `{ block: "custom", start, end }`;
  - anything else → null.
  For `"none"` and block ids, `timeStart` and `timeEnd` must both be `null` (absent), else null.
- **PR 1:** `groupSize` must be `null` (absent). Any other value, including `""`, → null (R44, AT67).
- **PR 2 (T16):** `groupSize` absent → 2 (temporary, removed in T17), or a string matching `/^[1-6]$/` → that int. Otherwise null. **T17:** absent → null (required).

`prefillFrom`:
- `setup === null` (pre-deploy) → `{ occasion: null, when: null, area: areaText ?? "" }` (AT59).
- Otherwise occasion from the setup, and `when` from `time`: null → `{kind:"none"}`, `block "custom"` → `{kind:"custom", start, end}`, else `{kind:"block", id}`.
- `area = areaText ?? ""`.

### `setup-flow.ts` (T03; PR 2 adds the Who step in T17)
```ts
export const SETUP_STEPS = ["occasion", "when", "where"] as const;   // PR 2: ["occasion", "who", "when", "where"]
export type FlowState = { step: number; occasion: OccasionId | null; when: WhenAnswer | null; area: string };
export type FlowAction =
  | { type: "occasion"; id: OccasionId } | { type: "when"; when: WhenAnswer }
  | { type: "area"; text: string } | { type: "back" };
export function initialFlow(prefill?: SetupPrefill): FlowState;   // step 0, answers from prefill or empty
export function setupReducer(s: FlowState, a: FlowAction): FlowState;
//   occasion/when: set that answer and step + 1 (later answers kept); area: set text (no step change);
//   back: step - 1 (never below 0); answers untouched
export function stepIndicator(step: number): string;   // `${step + 1} of ${SETUP_STEPS.length}`
export function setupFormFields(s: FlowState): Record<string, string> | null;
//   null unless occasion and when are set; else { occasion, when: "none" | blockId | "custom",
//   and for custom only: timeStart: String(start), timeEnd: String(end) }
```

### PR 2 core (T10–T12)
- `group.ts`:
  - `MATCH_SHARE = 0.7`; `MAX_GROUP = 6`;
  - `isValidMatchShare(x)`: `Number.isFinite(x) && x > 0.5 && x <= 1`;
  - `matchThreshold(n, share = MATCH_SHARE) = Math.ceil(share * n - 1e-9)`;
  - `groupKind(n): "solo" | "pair" | "group"` (1 / 2 / 3–6).
- `results.ts`: `computeGroupResults(deck, likes: readonly Iterable<string>[], n)`.
  - `count(id)` = number of people whose like set has `id`.
  - `matches = deck.filter(count ≥ T(n))`. When there are matches, `nearMisses = []`.
  - Otherwise `top = max count over the deck`. If `top === 0`, nearMisses is `[]`. Else `nearMisses = deck.filter(count === top)`.
  - `computeResults(deck, a, b)` stays as `computeGroupResults(deck, [a, b], 2)`.
- `rounds.ts`, with all decks in join order:
  - `round2CardsFor(i, decks)`: concatenate `decks[j]` for j ≠ i in order, drop ids in `decks[i]`, keep the first occurrence.
  - `hasRound1MatchIn(decks, likes, n)`: some id has `#{p : id ∈ decks[p] ∧ id ∈ likes[p]} ≥ T(n)`. Counting only own-deck likes isolates round 1 from round-2 likes.
  - `unionAll(decks)`: concatenate and dedupe, first occurrence.
  - `isLastFinisherAmong(callerIndex, people: FinishTimes[], round1Match, round2Empty: boolean[])`. `round2Start = max finishedAt` over everyone. `final(p)` is as today. The caller is last iff `(final, finishedAt)` of the caller ≥ that of every other person, compared lexicographically.
  - The pair functions stay as wrappers.
- `view.ts` (`resolveView`):
  - `ViewParticipant = { id, role, finishedAt, round2FinishedAt, round2Empty }`.
  - `ViewInput` drops `caller`, `callerRound2Empty` and `otherRound2Empty`. It gains `callerId: string | null`, and `session` becomes `{ expiresAt; groupSize }`. `participants` is everyone, in join order.
  - Rules, in order:
    1. no session → `not_found`;
    2. `now ≥ expiresAt` → `expired`;
    3. `caller = participants.find(p => p.id === callerId) ?? null`; `full = participants.length >= groupSize`;
    4. no caller → `full ? "full" : "join"`;
    5. `poolPending`: picks submitted → `waiting_pool`; else creator and not full and not skipShare → `share`; else `picks`;
    6. no deck: picks submitted → `waiting_picks`; else creator and not full and not skipShare → `share`; else `picks`;
    7. `caller.finishedAt === null`: shared deck and creator and not full and swipe count 0 and not skipShare → `share`; else `swipe`;
    8. not (`full` and everyone has `finishedAt`) → `waiting`;
    9. `round1Match === null` → `waiting`; `true` → `results`;
    10. caller's round 2 not done (`round2FinishedAt === null && !round2Empty`) → `swipe`;
    11. everyone's round 2 done → `results`, else `waiting`.
  - For pairs, "full" ⇔ "guest exists", so every existing case keeps its view.
- `session-state.ts` (`deriveSessionState`, `needsLikes`, `groupProgress`). `session` gains `groupSize`, `participants` are in join order, and `likes` covers every participant.
  - `needsLikes`: session alive, caller exists, `participants.length === groupSize`, and everyone has `finishedAt`.
  - `round1Match`: needsLikes holds, every deck is built and `likes` is non-null → `hasRound1MatchIn(decks, likes, N)`, else null.
  - `round2Empty[p] = round2CardsFor(p, decks).length === 0` when every deck is built; else true (today's behaviour).
  - `finishedLast`: false when N = 1 (no solo nudge, R22).
  - `results` = `computeGroupResults(unionAll(decks), likes, N)`.
  - `SessionState` gains `progress: Progress | null`.
- `Progress = { size: number; here: number; count: number; kind: "finished" | "picked" }`. `groupProgress` returns null unless `groupSize ≥ 3` and the view is `swipe`, `waiting` or `waiting_pool`.
  - `here = participants.length`.
  - `waiting_pool` → `kind "picked"`, `count = #participants with a picks row`.
  - Otherwise `kind "finished"`. The round is 2 iff full, everyone has `finishedAt`, and `round1Match === false`. In round 1, count = `#finishedAt`. In round 2, count = `#(round2FinishedAt !== null || round2Empty)` (D18, AT24).
- `pool-state.ts`: `isPoolStuck(submittedAt, groupSize, now)` is false unless `submittedAt.length === groupSize`. Otherwise it's today's 20 s rule from the latest time (R28, AT47).
- Places (T11):
  - `PersonKey = string`, used for `servedBy` and `SearchPerson.key`.
  - `planGroupSearches(people, sessionId)` (join order) delegates to today's `planSearches(people[0], people[1], sessionId)` when `people.length === 2`. Otherwise the N rule below applies.
  - `collectCandidates(searches, results, bounds, order = ["creator","guest"])`.
  - `fairTarget(n) = Math.min(3, Math.floor(8 / n))`.
  - `enforceFairness(order, people = ["creator","guest"], k = FAIR_MIN)`, generalised (below).
  - `labelOrder(keys, sessionId)`: for 2 keys, today's `labelPeople` mapped by position; else `shuffle(keys, seededRandom(sessionId + ":labels"))`.
  - `selectPool(candidates, validRefs, sessionId, people = ["creator","guest"])` skips fairness when `people.length === 1`.

**N-person search plan (N ≠ 2, R29, D8)**. `rngK = seededRandom(sid + ":kinds")`, `rngP = seededRandom(sid + ":people")`, `count(k)` = number of people who chose kind k, `min2 = Math.min(2, N)`.
1. `order = shuffle(people, rngP)` (the fixed random person order).
2. `popular` = for c from N down to `min2`: `shuffle(PLACE_KINDS.filter(count = c), rngK)`, concatenated.
3. `own[p]`, for each person in **join order**: `shuffle(PLACE_KINDS.filter(k ∈ p.kinds && count(k) < min2), rngK)`. This is empty when N = 1.
4. Searches are added in this order until there are 3:
   1. `popular[0]`;
   2. each person's query in `order`, skipping null, empty or already-used normalised queries. `servedBy` is every person with the same normalised query, in join order;
   3. `popular.slice(1)`;
   4. a round-robin over `order` taking the next kind from each `own[p]`, skipping kinds already used and exhausted lists.
5. A kind search's `servedBy` is every person who chose that kind, in join order.

**Fairness, generalised (R31, D8).** People are processed in join order. For each person p, while `served(p) < target(p)`, where `target(p) = min(k, #candidates serving p)`:
- add the most-preferred card not in the pool that serves p;
- remove the least-preferred pool card that does **not** serve p and whose removal keeps every q it serves at `served(q) − 1 ≥ target(q)`;
- stop if either is missing.

This always terminates with everyone at target when Σ targets ≤ 8, which holds for k = fairTarget(N). Proof sketch: a pool where no card is removable would need ≤ (target(p) − 1) + Σ_{q≠p} target(q) ≤ 7 cards, but it has 8. For pairs this equals today's rule, because while one person is below target the other always has ≥ 6 cards.

## Server logic

### `createSession` (`src/app/actions.ts`) → `handleCreateSession` (`src/lib/flows/create-session.ts`) (T07; PR 2: T16)
- **Input:** `FormData` fields `area`, `fromCode`, `occasion`, `when`, `timeStart`, `timeEnd`, `groupSize`, and PR #12's `placeId` (PR #12 merges first, user decision 2026-11-21).
- **Steps:**
  1. `setup = parseSetup(...)`. If null, return `{ ok: false, error: "failed" }` before any other dependency is called: no area lookup, no `loadResultsSession`, no insert and **no log** (R6, AT8, AT62).
  2. If `fromCode` is present, it must pass `isValidCode`, and `loadResultsSession` must return the old session (the caller is its participant on results); else `failed`. Then `stored = getAreaForCopy(old)`, `p = parseArea(area)`.
     - If `stored && p.ok && p.area === stored.text`, run today's copy path: copy the bounds if `canCopyBounds`, else re-resolve `stored.text` (R37, D23, AT56).
     - Otherwise run the **typed path** below (R37 "edited", AT57).
  3. Without `fromCode`, run the typed path: today's landing logic (`parseArea` errors `area_empty` / `area_invalid`, `resolveArea`, `classifyArea`, and PR #12's `placeId` / `resolveAreaById` branch).
  4. `insertSession({ code, area, setup })` with today's 3-attempt code retry, then `insertCreator`. On failure, delete the session and log `session_create_failed`, as today.
- **Response:** `{ ok: true, sessionId, code, token }`. The action sets the cookie and redirects to `/s/<code>`. For PR 2 solo sessions, `resolveView` then gives `picks`, because the session is full.
- **Errors:** the existing `CreateError` values. Setup errors use `failed`, whose copy is today's `"Something went wrong. Try again?"`.

### `insertSession` (`src/lib/db/create-session.ts`)
Writes `occasion`, `time_block`, `time_start` and `time_end` from `setup` (T07), and in PR 2 also `group_size` (T16).

### `getSessionByCode` (`src/lib/db/sessions.ts`) (T02; PR 2: T09)
- Also selects the four setup columns (PR 2: `group_size`).
- `SessionRow.setup: SetupAnswers | null`, null when `occasion` is null. An unknown occasion or block throws `Error("unknown occasion")` / `Error("unknown time_block")`, like `chip_set` today.
- PR 2: `SessionRow.groupSize: number`.

### PR 2 server (T09, T13–T15)
- `getParticipantsAndCaller` orders by join order (`role = 'creator'` first, then `created_at`, then `id`). It does the ordering in TypeScript after the select, so no DB view is needed.
- `insertGuest` returns `"taken"` when `error.code === "23514" && error.message === "session_full"`. Any other error throws. `joinSession` is otherwise unchanged: it acts only on the `join` view, so an existing participant never re-joins (AT16).
- `loadSessionView`:
  - passes `groupSize`;
  - loads likes for **all** participants only when `needsLikes`;
  - calls `isPoolStuck(times, groupSize, now)`;
  - returns `groupSize` and `progress` (the core already nulls it outside groups and outside the three views);
  - drops `SessionView.decks` (unused).
- `handleSwipe`:
  - `SwipeContext` gains `groupSize: number` and `progress: Progress | null`. `otherId` is set only when `groupSize === 2`.
  - The live-match block runs only when `liked && ctx.groupSize === 2`, and is unchanged. Otherwise `match = false` and `getSavedAnswers` is **not called** (R27, AT43).
  - When `ctx.progress` is non-null, the reply is `{ ok: true, finished, match, progress: { ...ctx.progress, count: ctx.progress.count + (finished ? 1 : 0) } }`. Otherwise the reply has **no `progress` key**, so pair replies are byte-identical (D24, AT23, AT23b).
- `getPoolBuildInputs`:
  - reads `group_size`;
  - takes the participants in join order and returns null unless their count `=== group_size` and every one has a complete pick (`matched_ids` not null);
  - returns `{ bounds, people: PoolPerson[] }` with `PoolPerson = { key: participantId, chips, freeText, query }` (R28).
- `buildPool` uses `planGroupSearches`, `collectCandidates(…, keys)`, `labelOrder(keys)`, ranking people labelled `person 1` … `person N`, and `selectPool(…, keys)` (R29–R32).
- `rank.ts`:
  - `RankPerson.label` is `` `person ${number}` ``, and `buildRankRequest` / `rankPlaces` take `readonly RankPerson[]`.
  - The prompt is `rankPrompt(n)`: n = 2 → today's `RANK_PROMPT`, byte-identical.
  - n = 1 lines:
    1. `"You pick 8 places for one person who will choose one."`;
    2. today's line 2;
    3. `"Return the reference numbers of the 8 candidates that best suit this person, best first. Use only reference numbers from the candidates."`
  - n ≥ 3 lines:
    1. `` `You pick 8 places for a group of ${n} people who will choose one together.` ``;
    2. today's line 2;
    3. `"Return the reference numbers of the 8 candidates that best suit the group together, best first, including places that suit each person. Use only reference numbers from the candidates."`

## Integrations
- **None new.**
- The setup answers are never sent to OpenAI, Google or analytics (R9). A source scan (T01) checks that `src/lib/llm/`, `src/lib/places/`, `src/lib/flows/build-pool.ts`, `src/lib/core/place-search.ts` and `src/lib/core/pool.ts` contain none of `occasion`, `time_block`, `timeBlock`, `time_start`, `timeStart`, `time_end`, `timeEnd` or `summaryLine` (AT13).
- PR 2's ranking call grows to N people with the same fields per person (chip names, stored raw text). The prompt wording is as above (R30, AT49).

## UI
All new components use design tokens only, and are "use client" when they set `on*` props.

### Setup (PR 1: T03, T04, T06; PR 2: T17)
- `src/app/setup/setup-flow.tsx` (client) exports `SetupLauncher({ label, variant, prefill?, fromCode?, children })`.
  - Closed: renders `children`, then a `PrimaryButton` / `SecondaryButton` (`type="button"`) with `label`.
  - Open: renders only `SetupFlow`, which hides `children`.
  - No `router`, `history`, `searchParams`, `localStorage`, `sessionStorage` or `document.title` (R7, AT9, AT10, AT58).
- `SetupFlow` uses `useReducer(setupReducer, prefill, initialFlow)` and renders the current step:
  - Occasion: `ChoiceScreen` with the six `OCCASIONS`;
  - When: `WhenStep`;
  - Where: `CreateForm`.
- `src/app/setup/choice-screen.tsx` (client): `ChoiceScreen({ stepLabel, question, options: {key, emoji, label}[], selectedKey, onChoose, onBack? , children? })`.
  - Layout:
    - `<p class="text-body-sm text-ink-muted">{stepLabel}</p>`;
    - `<h1 tabIndex={-1} ref class="text-title">{question}</h1>`, focused on mount (AT3);
    - a 2-column grid of today's `PickTile`s (`aria-pressed` = selected, label = option label);
    - `children` slot (Pick my own panel);
    - a `SecondaryButton` "Back" when `onBack` is set.
  - The tiles are `<button>`s, so Enter and Space work. Each tile's accessible name is its label, since the emoji is `aria-hidden` (AT3).
- `src/app/setup/when-step.tsx` (client): `ChoiceScreen` with 7 tiles:
  - the five blocks, labelled `"Brunch o'clock · 11 AM – 2 PM"` (`label + " · " + formatWindow`);
  - `"Not sure yet"`;
  - `"Pick my own"`.
  - Tapping a block or Not sure yet dispatches at once.
  - "Pick my own" opens the panel instead of moving on. The panel has:
    - two native `<select>`s labelled "From" / "Until", each with the 48 `TIME_OPTIONS` rendered by `formatTime`, styled like `TextInput`. Defaults are 1140 / 1320, or the pre-filled custom times;
    - a `PrimaryButton` "Lock it in".
  - Lock it in with `!isValidWindow` shows `<p role="alert" class="text-body-sm text-danger">Pick between 1 and 12 hours.</p>` and stays on the step (AT6).
  - The selected tile is the one matching `state.when` (Pick my own for custom).
- `CreateForm` (`src/app/create-form.tsx`, kept as the Where step to keep the PR #12 conflict small):
  - props `{ stepLabel, fields: Record<string,string>, area, onAreaChange, onBack, fromCode? }`;
  - renders the step label, today's Where field (unchanged attributes), hidden inputs for every `fields` entry and `fromCode`, today's `PrimaryButton` "Start" / "Starting…", and a "Back" `SecondaryButton`;
  - an error from `useActionState` shows in the field, with every answer kept, because state lives in `SetupFlow` (R6).
- Landing `src/app/page.tsx`: `<SetupLauncher label="Start" variant="primary">` wraps today's hero `ScreenHeader`.
- Dead ends (`dead-end.tsx`): "Start a new one" becomes `<SetupLauncher label="Start a new one" variant="primary">` wrapping the header, with no prefill (AT60).
- Results (`results.tsx`): both start buttons become `SetupLauncher` with `fromCode={code}` and `prefill`, wrapping everything above them. "Start a new one" is secondary and "Swipe again" is primary, as today (R37).
- PR 2 Who step (`who-step.tsx`):
  - tiles 🙋 Just me (1), 👯 The two of us (2), 💑💑 Double date (4), 🎉 A group;
  - A group reveals − / number / + (3–6, starting at 3, or at the pre-filled size when it's 3, 5 or 6). − is disabled at 3 and + at 6. The number is `aria-live="polite"`. A `PrimaryButton` "That's us" confirms;
  - flow state `who: { tile: "me" | "two" | "double" | "group"; size: number } | null`;
  - the pre-fill maps a stored N of 1 → me, 2 → two, 4 → double, and 3, 5 or 6 → group (AT56).

### Session screens
- PR 1 (T05):
  - `src/app/s/[code]/views/summary-line.tsx`: `SummaryLine({ text })` → `<p class="rounded-pill bg-surface-sunken px-3 py-1 text-body-sm text-ink">`.
  - `page.tsx` computes `summary = state.session.setup ? summaryLine(state.session.setup, 2) : null` (PR 2: `state.session.groupSize`). It renders `{summary && <SummaryLine …/>}` before the view **only** for `share`, `picks`, `waiting_picks`, `waiting_pool`, `waiting` and `results`.
  - `JoinView({ code, occasion })`, where `occasion: { emoji; label } | null`. When it's non-null, a `<p class="text-row-title text-ink">{emoji} {label}</p>` comes before today's `ScreenHeader`. Null renders today's JSX unchanged (AT19).
- PR 2 (T18, T19):
  - `GroupProgress({ progress })`: "x of N here" (only when here < size), then "y of N finished" or "y of N picked". Text only, with no names;
  - group and solo copy on share, waiting, waiting_pool, join, full and results;
  - the counts on the swipe screen, updated from the swipe reply, with no poller (D24).

**Copy.** All copy is in the spec's *Proposed copy*. The PR 2 group strings below were adopted as written in D28 (spec amendment of 2026-11-21) and are tested by AT68:

| Screen (group N ≥ 3 unless noted) | Spec copy (D28) |
|---|---|
| Start (share) title | "Send this to the people you're deciding with." (subtitle unchanged) |
| Done, not full, title | "You're done. Now send this to the people you're deciding with." |
| Done, not full, subtitle / done, full, body | "Come back to this link on this browser to see the results." |
| Places waiting, not full, title | "Nice, you've picked. Now send this to the people you're deciding with." |
| Places waiting, body (both states) | "Your cards appear once everyone has picked. Come back to this link on this browser." |
| Full screen, N ≠ 2 | title "This session is full." (R10), subtitle unchanged |
| Near-miss footnote | "Some of you liked each of these." |
| Solo places waiting | reuse "Getting your cards ready…" (today's waiting_picks screen) |

Spec-given PR 2 copy:
- "Not everyone has finished yet."
- "Not everyone has picked yet."
- "Your group said yes to:"
- "Tell everyone the results are in"
- "Your picks"
- "Nothing grabbed you this time."
- the group join line
- the counts

## Privacy enforcement
1. **No personal data:** the answers come only from fixed ids, validated by `parseSetup` on the server and by DB checks. There's no text input in the setup besides today's Where field (AT61, which is a source test).
2. **No individual swipes:** results only ever come from `computeGroupResults`, which returns id lists with no counts. Near-misses are the top count with no number shown. Results copy never says how many people liked a card. Live match reads others only for pairs.
3. **Results after everyone finishes:**
   - `resolveView` rule 8 requires full and everyone finished;
   - counts come only from `groupProgress` (null outside groups and the three views), built from finish markers and picks rows, never swipes;
   - the swipe reply carries counts only for groups.
4. **Exactly N people:** the `participants_capacity` trigger with a row lock; `resolveView` `join` / `full` by count; the one-creator partial unique index.
5. **Retention:** the new columns are deleted with the session, and the pre-fill lives only in React state.
6. **Server-only:**
   - the pre-fill is rendered by the server only into the results view (participants only);
   - `JoinView` receives only `occasion`;
   - `FullView` receives only `pair: boolean` (PR 2);
   - source tests check the props passed in `page.tsx`.
7. **Analytics:**
   - the setup changes no URL;
   - `layout.tsx` metadata stays static, and there's no `generateMetadata` under `src/app/s/[code]/` (AT10, AT18; source tests);
   - nothing logs answers: `parseSetup` failures log nothing, and `logEvent` names are fixed (AT62).

## Ops & config
- **No new dependency, env var, hosted service, cookie or analytics event** (R38).
- **PR 1:** a new migration `plan_setup`. Deploy order: `npx supabase db push` against the hosted project **before merging**, because `getSessionByCode` selects the new columns.
- **PR 2:** a new migration `plan_setup_groups`. Run `npx supabase db push` **immediately before merging**. In the gap, PR 1 code is live on the new schema. If two browsers race for a pair's guest spot then, the loser gets a server error instead of the full screen: the trigger's `session_full` isn't the constraint name PR 1's `insertGuest` matches. The effect is rare and short-lived; reloading shows "full".
- Pool build cost grows with N exactly as the spec's cost table says. Google quotas and the OpenAI budget are unchanged, but should be reviewed before PR 2 is used by groups (R40).

## Decisions & risks
- **P1** Answers live only in React state inside one component, with no route per step, because R7 forbids URL-encoded answers and separate page views, and D14 accepts losing them on reload.
- **P2** **User decision (2026-11-21): PR #12 merges first**, and `feat/plan-setup` is rebased on `main` before T04 and T07. `CreateForm` stays as the Where step, keeping PR #12's `AreaCombobox` and its `placeId` hidden input. The setup adds only props and hidden fields around it.
- **P3** Time is stored as block id + minutes. The block id lets Swipe again re-select the tile the person tapped (AT56), and lets the planner (#3) read it later.
- **P4** The setup columns are made immutable by a trigger, not only by having no code path, which gives AT12 a real test.
- **P5** PR 1 adds no `group_size` column. N is the constant 2 in PR 1 code, so PR 1's schema stays minimal.
- **P6** PR 1's task order puts the UI tasks (T03–T06) **before** the server switch (T07). Until T07, the server ignores the extra form fields, so the landing page, dead ends and Swipe again keep working on the branch after every task.
- **P7** Setup validation failures reuse today's `failed` copy ("Something went wrong. Try again?") and log nothing, rather than adding a near-duplicate string or a new log name.
- **P8** Swipe again pre-fills `area_text` whenever it's stored, including after a pool fallback (when real-places hides it on screens). Both participants saw it on the picks screen while the pool was pending, and D23 asks for it. **User decision 2026-11-21: confirmed.**
- **P9** There's no seat column: join order is creator first, then `created_at`. Capacity is enforced by count under a row lock, which avoids rewriting existing rows.
- **P10** Pair-equivalence:
  - the pure results and rounds rules are generalised and **property-tested** against a verbatim copy of today's pair functions;
  - the places pipeline **delegates** to today's pair code when N = 2 (search plan, labels), because its RNG use would otherwise drift;
  - fairness is generalised in place, which is proven identical for pairs.
- **P11** The finished count and the round come from markers only. An empty round 2 counts as finished (async-swipe R10).
- **P12** Risk: `resolveView` / `deriveSessionState` reshaping is the security boundary, so T12 is `opus`. The existing view and session-state tests are reshaped mechanically (input shape only). No case or expected view may change.
- **P13** The PR 2 group copy is now the spec's (D28), and T18/T19 are unblocked. The spec amendment also adopted P7 (create error), P15 (AT58 reworded), P16 (R8/R16 name `waiting_picks` vs `waiting_pool`), the R29 min(2, N) reading (with new AT69), and the PR 1/PR 2 split of AT1.
- **P18** **User decision 2026-11-21:** the time-block tiles use one label each ("Brunch o'clock · 11 AM – 2 PM") in today's `PickTile`, with no design-system change.
- **P14** In PR 2, T16 temporarily treats an absent `groupSize` as 2, so the landing page keeps working until T17 adds the Who step and makes it required.
- **P15** AT58 as built: reloading the pre-filled setup returns to the results screen, and tapping Swipe again pre-fills again. The pre-fill is re-read from the server for that participant, and nothing is kept in the browser or the URL. Literally "starting empty at Occasion" after a reload would need the open setup encoded in the URL, which R7 forbids. The amended AT58 says exactly this.
- **P16** R16's "waiting-for-picks screen shows the share link" is read as the places waiting screen (`waiting_pool`). Today's "Getting your cards ready…" (`waiting_picks`) has no share link, and R16 says pairs are unchanged. The amended R8/R16 now say so explicitly.
- **P17** Join order is creator first, then `created_at`. Round-2 card order, the union order and the fairness processing order follow it. The ranking labels and the search person order are random per session (R29, R30).

## Acceptance test mapping
| AT | Task | Test type | Test location / manual steps |
|----|------|-----------|------------------------------|
| AT1 | T07, T04 (PR 1 variant, without the Double date tap); T17 (full, PR 2) | unit + manual | `create-session.test.ts` "AT1: stores occasion and time"; manual M1 (T04), M10 (T17) |
| AT2 | T03 | unit + manual | `setup-flow.test.ts` "AT2: back keeps answers"; manual M2 |
| AT3 | T03 | source + manual | `setup-copy.test.ts` "AT3: tiles are buttons, heading focus"; manual M3 (keyboard, VoiceOver) |
| AT4 | T17 | unit + manual | `setup-flow.test.ts` "AT4: group stepper bounds"; manual M11 |
| AT5 | T01, T03 | unit + manual | `setup.test.ts` "AT5: 9 PM–2 AM is 5 h"; manual M4 |
| AT6 | T01, T03 | unit + manual | `setup.test.ts` "AT6: window bounds"; manual M4 |
| AT7 | T01, T07 | unit | `setup.test.ts` "AT7: summary without time"; `create-session.test.ts` "AT7: not sure yet" |
| AT8 | T07 (PR 1 cases), T16/T17 (group size) | unit + manual | `create-session.test.ts` "AT8: invalid setup"; manual M5 (answers kept) |
| AT9 | T04 | source + manual | `setup-copy.test.ts` "AT9/AT58: no storage or URL"; manual M6 |
| AT10 | T04, T05 | source + manual | `setup-copy.test.ts` "AT10: no router/history/title"; `setup-summary.test.ts` "AT10/AT18: static metadata"; manual M7 (production analytics) |
| AT11 | T05 | source + manual | `setup-summary.test.ts` "AT11: summary on six views only"; manual M8 |
| AT12 | T02, T09 | DB | `supabase/tests/plan_setup.test.sql`, `plan_setup_groups.test.sql` |
| AT13 | T01 | source | `src/lib/setup-privacy.test.ts` |
| AT14 | T09, T12 | DB + unit + manual | `plan_setup_groups.test.sql` capacity; `view.test.ts` "AT14"; manual M12 (T14) |
| AT15 | T09 | DB + manual | `plan_setup_groups.test.sql` (sequential); manual M13 (two psql sessions) |
| AT16 | T12 | unit + manual | `view.test.ts` "AT16: a participant never sees join"; manual M12 |
| AT17 | T12, T19 | unit + source | `view.test.ts` "AT17: solo is full"; `group-copy.test.ts` "AT17: full gets no occasion" |
| AT18 | T05, T19 | source + manual | `setup-summary.test.ts`, `group-copy.test.ts` "AT18"; manual M14 |
| AT19 | T05 | source + manual | `setup-summary.test.ts` "AT19: null occasion = today's join JSX"; manual M9a |
| AT20 | T05 | source + manual | `setup-summary.test.ts` "AT20"; manual M9a |
| AT21 | T12, T18 | unit + manual | `session-state.test.ts` "AT21"; manual M15 |
| AT22 | T18 | manual | M15 (poller updates within 5 s) |
| AT23 | T14, T19 | unit + manual | `record-swipe.test.ts` "AT23: reply carries counts"; manual M16 |
| AT23a | T19 | source + manual | `group-copy.test.ts` "AT23a: no poller on swipe"; manual M16 |
| AT23b | T12, T14 | unit | `session-state.test.ts` "AT23b"; `record-swipe.test.ts` "AT23b: pair reply has no progress key" |
| AT24 | T12 | unit | `session-state.test.ts` "AT24: round-2 count" |
| AT25 | T12 | unit + manual | `view.test.ts` "AT25"; manual M15 |
| AT26 | T12, T14 | unit + manual | `session-state.test.ts` "AT26: solo flow"; `record-swipe.test.ts` "AT43"; manual M17 |
| AT27 | T12, T18 | unit + source | `session-state.test.ts` "AT27"; `group-copy.test.ts` "AT27" |
| AT28 | T10 | unit | `group.test.ts` "AT28" |
| AT29 | T10 | unit | `group.test.ts` "AT29" |
| AT30 | T12 | unit | `view.test.ts` "AT30" |
| AT31 | T10 | unit | `results.test.ts` "AT31" |
| AT32 | T10 | property | `results.test.ts` "AT32: pairs equal legacy" |
| AT33 | T10, T19 | unit + source | `results.test.ts` "AT33"; `group-copy.test.ts` |
| AT34 | T10, T19 | unit + source | `results.test.ts` "AT34"; `group-copy.test.ts` "AT34" |
| AT35 | T10, T19 | unit + source | `results.test.ts` "AT35"; `group-copy.test.ts` "AT35" |
| AT36 | T10, T12, T19 | unit + source | `rounds.test.ts` "AT36"; `group-copy.test.ts` "AT36" |
| AT37 | T10, T12 | unit | `rounds.test.ts` "AT37"; `session-state.test.ts` "AT37" |
| AT38 | T10, T12 | unit | `rounds.test.ts` "AT38"; `session-state.test.ts` "AT38" |
| AT39 | T12 | unit | `session-state.test.ts` "AT39" |
| AT40 | T10 | property | `rounds.test.ts` "AT40: pairs equal legacy" |
| AT41 | T12, T18 | unit + source | `session-state.test.ts` "AT41"; `group-copy.test.ts` |
| AT42 | T14 | unit | `record-swipe.test.ts` "AT42" |
| AT43 | T14 | unit | `record-swipe.test.ts` "AT43" |
| AT44 | T14 | unit (existing) + manual | existing live-match tests in `record-swipe.test.ts` stay green; manual M18 |
| AT45 | T12, T15, T18 | unit + manual | `session-state.test.ts` "AT45"; `build-pool.test.ts` "AT45: not ready"; manual M19 |
| AT46 | T12, T15 | unit + manual | `session-state.test.ts` "AT46"; `build-pool.test.ts` "AT46: solo"; manual M17 |
| AT47 | T13, T09 | unit + DB | `pool-state.test.ts` "AT47"; `plan_setup_groups.test.sql` fallback erases 4 |
| AT48 | T11, T15 | unit | `place-search.test.ts` "AT48"; `build-pool.test.ts` "AT48" |
| AT49 | T15 | unit | `rank.test.ts` "AT49" |
| AT50 | T11 | unit | `pool.test.ts` "AT50" |
| AT51 | T10, T12 | unit | `results.test.ts` "AT51" |
| AT52 | T12, T18 | unit + manual | `session-state.test.ts` "AT52"; manual M19 |
| AT53 | T09 | DB | `plan_setup_groups.test.sql` "AT53" |
| AT54 | T08, T20 | manual | M20 (regression on a pre-deploy session) |
| AT55 | T08, T20 | manual | M21 (new pair end to end) |
| AT56 | T07, T06, T17 | unit + manual | `create-session.test.ts` "AT56"; manual M9 (PR 1), M10 (PR 2) |
| AT57 | T07, T16 | unit + manual | `create-session.test.ts` "AT57"; manual M10 |
| AT58 | T04, T06 | source + manual | `setup-copy.test.ts`; manual M9 step 4 (T06), M6 |
| AT58a | T06, T01 | unit + manual | `setup.test.ts` "AT59" (`prefillFrom` uses `areaText` whatever the pool status) + `setup-copy.test.ts` "AT58a: the raw stored area, not the visible one"; manual M9 steps 5–6 (T06) |
| AT59 | T01, T06 | unit + manual | `setup.test.ts` "AT59"; manual M9 |
| AT60 | T04 | source + manual | `setup-copy.test.ts` "AT60"; manual M6 |
| AT61 | T08, T20 | review | PR checklist: `git diff main --stat -- package.json .env.example` empty; no new `logEvent` names |
| AT62 | T07, T09, T14 | unit | `create-session.test.ts` "AT62"; `record-swipe.test.ts` (no logs) |
| AT63 | T15, T20 | unit + manual | `build-pool.test.ts` "AT63"; manual M22 |
| AT64 | T14 | unit + existing | `record-swipe.test.ts` "AT64"; existing `photo-access.test.ts`, `places-photo-privacy.test.ts` |
| AT65 | T02 | DB | `plan_setup.test.sql` "AT65" |
| AT66 | T08, T20 | review | CLAUDE.md and spec history diff |
| AT68 | T18, T19 | source + manual | `group-copy.test.ts` "AT68: …" cases (T18: start, done, places waiting, solo pool wait; T19: near-miss, full); manual M15, M19, M14 |
| AT69 | T11 | unit | `place-search.test.ts` "AT69: no shared kind" and "AT69: solo" |
| AT67 | T07, T03 | unit + source | `create-session.test.ts` "AT67"; `setup-flow.test.ts` "AT67: 3 steps" |

Manual checks M1–M22 are written out in the task that owns them. They all go in the PR description.

## Tasks
### PR 1: setup questions (pairs only)
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 | Core setup rules: lists, time window, summary, parse, pre-fill | sonnet | none | A | todo |
| T02 | Schema: setup columns, immutability trigger, read into SessionRow | sonnet | T01 | B | todo |
| T03 | Setup flow reducer, choice screen and When step | sonnet | T01 | B | todo |
| T04 | Setup launcher: landing, Where step, dead ends | sonnet | T03 (+ PR #12 merged and branch rebased) | C | todo |
| T05 | Summary line and occasion on the join screen | sonnet | T01, T02 | C | todo |
| T06 | Swipe again opens the pre-filled setup | sonnet | T02, T04, T05 | D | todo |
| T07 | Create validates and stores the setup (server) | sonnet | T01, T02, T04, T06 (+ rebased on PR #12) | E | todo |
| T08 | PR 1 docs: CLAUDE.md, earlier-spec history, manual checks | sonnet | T01–T07 | F | todo |

### PR 2: sessions of 1 to 6 (branch from main after PR 1 merges)
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T09 | Schema: group size, capacity trigger, join order | sonnet | T08 (PR 1 merged) | G | todo |
| T10 | Core: match threshold, group results and rounds | sonnet | T08 | G | todo |
| T11 | Core: place searches and fairness for N people | sonnet | T08 | G | todo |
| T12 | Core: resolveView, deriveSessionState and progress for N | opus | T09, T10 | H | todo |
| T13 | loadSessionView for N: likes, progress, stuck rule | sonnet | T09, T12 | I | todo |
| T14 | Swipe and join server for N: pair-only live match, reply counts | sonnet | T13 | J | todo |
| T15 | Pool build for N: inputs, labels, ranking prompt | sonnet | T09, T11 | H | todo |
| T16 | Create accepts a group size (server) | sonnet | T09 | H | todo |
| T17 | Who's coming step; group size required | sonnet | T16 | I | todo |
| T18 | Group and solo start, done and places-waiting screens | sonnet | T13, T16 | J | todo |
| T19 | Swipe-screen counts; group and solo results, join and full | sonnet | T14, T18 | K | todo |
| T20 | PR 2 docs: principles 2–4, Roles, architecture, history | sonnet | T09–T19 | L | todo |

Tasks in the same parallel group touch disjoint files and may run concurrently, but only in separate worktrees or cloud sessions. Otherwise, run in ID order.

## Questions for the user
Answered by the user on 2026-11-21:
1. PR #12 merges first. `feat/plan-setup` is rebased on `main` before T04 and T07 (P2).
2. The PR 2 copy gaps and spec problems went to the product-manager, and the spec was amended on 2026-11-21 (D25–D28, AT58a, AT68, AT69). T18/T19 are unblocked (P13).
3. Time blocks get one label per tile in today's `PickTile` (P18).
4. Swipe again after a pool fallback pre-fills the stored area text (P8).

Still open: none.
