# Async swipe: implementation plan

Spec: ./spec.md (must be `Status: approved`)
Status: draft <!-- draft → approved (user only) → building → done -->

## Base
Branch `feat/async-swipe`, on top of live-match (built). Everything below builds on what exists today:
`resolveView` (`src/lib/core/view.ts`), `selectDeck` (`src/lib/core/select-deck.ts`, shared two-person deck), `ensureDeck` flow + `ensureSessionDeck` wrapper (shared deck, set once on `sessions.deck`), `loadSessionView` (`src/lib/session-view.ts`, the gate shared by page and actions), `handleSwipe` (`src/lib/flows/record-swipe.ts`, live match), `handlePicksSubmission` (`src/lib/flows/submit-picks.ts`), `computeResults` (`src/lib/core/results.ts`), `ShareControls`, `RefreshPoller`, `FinishSwiping`, `SwipeDeck` (unchanged by this plan).

## Design summary
Each participant's picks build **their own** 5-card deck, stored in a new nullable `picks.deck uuid[]` (set once, `where deck is null`), seeded by the participant id, from their picks alone. A second marker `participants.round2_finished_at` sits next to `finished_at` (= round 1). `sessions.deck` stays as the legacy marker: when it is set, **both participants' decks are the shared deck**, which makes round 2 always empty, so the general rules reproduce the old behaviour without a second code path (only the share screen's button label differs). The whole state machine is pure: `src/lib/core/rounds.ts` (round-2 cards, round-1 match, union, last finisher), an extended `resolveView`, and a new `deriveSessionState` (`src/lib/core/session-state.ts`) that turns raw rows into `{ view, round, cards, remaining, decks, finishedLast }`. `loadSessionView` only fetches rows (including both participants' likes **only once both have finished round 1**), repairs the **caller's** missing deck, and calls `deriveSessionState`. `handleSwipe` checks the caller's **current round cards** and marks the right round finished; live match is otherwise unchanged. Results are computed over the union of both decks and listed in catalogue order. UI: the start screen gets "Start", `waiting_picks` becomes "Getting your cards ready…", the swipe screen gets the round-2 line, the done screen (`waiting`) shows the share link or the status line plus a **Nudge them** button, and results show a nudge to the last finisher. No new dependency, env var, cookie, event or service.

## Data model
New migration `supabase/migrations/<ts>_async_swipe.sql` (create with `npx supabase migration new async_swipe`). Additive, nullable, no defaults, no data rewrite (R22, D11): safe with the code currently running in production.

```sql
-- picks.deck: this participant's own deck, activity ids in swipe order (R3, R5, R6).
-- null = not built yet. Set once by `update ... where deck is null`. Not a FK (same reason as sessions.deck).
alter table public.picks add column deck uuid[];
alter table public.picks add constraint picks_deck_size
  check (deck is null or cardinality(deck) between 1 and 5);

-- participants.round2_finished_at: set when the participant swiped their last round-2 card (R10).
-- finished_at keeps meaning "finished round 1" (or the whole shared deck in legacy sessions).
alter table public.participants add column round2_finished_at timestamptz;
alter table public.participants add constraint participants_round2_after_round1
  check (round2_finished_at is null or finished_at is not null);
```

- `sessions.deck` is unchanged: non-null = legacy shared-deck session (25-card or preferences-era 5-card). New sessions never set it.
- "Round 1 had a match" is **not stored**: it is computed from both participants' likes on cards in both decks, and only once both have finished round 1. It is stable: round-2 swipes are never on a card in both decks.
- Round-2 cards are **not stored**: `round2Cards(ownDeck, otherDeck) = otherDeck minus ownDeck`, in the other deck's order. By the time round 2 starts the participant has swiped exactly their own deck (the server rejects anything else, R12), so this equals the spec's "other deck minus every card already swiped".
- An empty round 2 is **derived** as finished (R10); nothing is written when round 2 starts.
- Cleanup needs no change: `picks` cascades from `participants`, which cascades from `sessions` (R23).
- Regenerate `src/lib/database.types.ts` with `npm run db:types`.

## Access control
No accounts; the browser never talks to Supabase (principle 6). Every rule below is a server check in pure code that the page and every Server Action share through `loadSessionView`.

| Resource | Visitor (no matching cookie) | Caller (own) | Other participant | Enforced by |
|----------|-----------|------------|--------------|-------------|
| `picks.deck` (own deck) | none | read as the cards of round 1, one screen at a time | its cards minus the reader's own deck, **only in round 2** | RLS deny-all (no policies, no grants); `deriveSessionState` decides which cards reach `cards` |
| picks categories / matched ids | none | never read back to any view | never | only `getPickForBuild` reads them, only `buildParticipantDeck` calls it |
| `round2_finished_at`, `finished_at` | none | server only | server only | never passed to a component |
| other participant's swipes | none | — | read **only** (a) by `handleSwipe` for one card on a like in the `swipe` view (unchanged live-match rule) and (b) as liked ids by `loadSessionView` when **both `finished_at` are set**, straight into `deriveSessionState` / `computeResults` | `needsLikes()` gate in `src/lib/core/session-state.ts` |
| deck build | never | own deck only: on picks submit, or the R4 repair when the caller has picks and no deck, session not expired, session has no shared deck | never builds the other's | `loadSessionView` repair condition; `handlePicksSubmission` acts only in the `picks` view |
| swipe | never | only a card of `cards` (current round) while the view is `swipe` | — | `handleSwipe` + `checkSwipe` |

DB: RLS stays on for `picks` and `participants`, no policies, `anon`/`authenticated` have no grants (migration `harden_default_privileges` + table revokes). New columns inherit this; pgTAP proves `select deck from picks` and `select round2_finished_at from participants` fail with `42501` for `anon` and `authenticated`.

## Server logic

### Pure core (no db, Vitest)

**`src/lib/core/select-deck.ts`** (replaces the two-person version):
```ts
export const DECK_SIZE = 5;
export type DeckCandidate = { id: string; category: string; position: number; active: boolean };
export type Interest = { categories: readonly string[]; matchedIds: readonly string[] };
export function selectDeck(catalogue: readonly DeckCandidate[], interest: Interest, seed: string): string[];
```
Algorithm (R5, R6), pinned:
1. `rng = seededRandom(seed)` (existing `src/lib/core/random.ts`).
2. `eligible` = active candidates sorted by `position` (so the result never depends on input order).
3. `rank`: `shuffle(eligible, rng)` (existing Fisher–Yates helper), index = rank. Every later "best" means lowest rank.
4. `deck = []`, then three tiers, each filled with `fill(pool)` until `deck.length === DECK_SIZE` or the pool is used up:
   - tier 1 pool: eligible whose id is in `interest.matchedIds`;
   - tier 2 pool: eligible whose category is in `interest.categories`, not already in the deck;
   - tier 3 pool: every other eligible activity not already in the deck.
5. `fill(pool)`: repeat: among categories that still have a pool card not in the deck, choose the category with the **fewest cards already in the deck (counting every tier so far)**; tie → the category whose best remaining pool card has the lowest rank; add that best card.
6. Return `shuffle(deck, rng).map(a => a.id)` (same `rng`, consumed after step 3).

Seed = the participant id (`picks.participant_id`, a uuid), so the same participant always gets the same deck and two participants with identical picks get different ones.

**`src/lib/core/rounds.ts`** (new):
```ts
/** Round-2 cards for the owner of `ownDeck`: otherDeck minus ownDeck, in otherDeck's order (R9). */
export function round2Cards(ownDeck: readonly string[], otherDeck: readonly string[]): string[];
/** True when some id in BOTH decks is in both like lists (R8). Likes outside the intersection are ignored. */
export function hasRound1Match(creatorDeck: readonly string[], guestDeck: readonly string[],
  creatorLiked: Iterable<string>, guestLiked: Iterable<string>): boolean;
/** a, then b's ids not in a. Results pool (R11). */
export function unionDecks(a: readonly string[], b: readonly string[]): string[];
export type FinishTimes = { finishedAt: Date; round2FinishedAt: Date | null };
/**
 * R17: whether `caller` finished last. Only meaningful on results.
 * final(p) = round1Match ? p.finishedAt
 *          : p.round2FinishedAt ?? (pRound2Empty ? max(caller.finishedAt, other.finishedAt) : p.finishedAt)
 * Compare (final, finishedAt) lexicographically; caller is last iff callerKey >= otherKey (a full tie gives both true).
 */
export function isLastFinisher(caller: FinishTimes, other: FinishTimes, round1Match: boolean,
  callerRound2Empty: boolean, otherRound2Empty: boolean): boolean;
```

**`src/lib/core/view.ts`** (`resolveView`, extended; same `View` union, no new view names):
```ts
export type ViewParticipant = { role: Role; finishedAt: Date | null; round2FinishedAt: Date | null };
export type ViewInput = {
  session: { expiresAt: Date } | null;
  participants: readonly ViewParticipant[];
  caller: ViewParticipant | null;
  /** Swipes on the caller's own deck. Only the legacy share rule uses it. */
  callerSwipeCount: number;
  now: Date;
  skipShare: boolean;
  /** sessions.deck is set: legacy shared-deck session. */
  sharedDeck: boolean;
  /** The caller has a deck: the shared deck, or their own picks.deck. */
  callerDeckBuilt: boolean;
  /** The caller has a picks row. Never the other person's picks. */
  callerSubmittedPicks: boolean;
  /** Only non-null once both participants have finished round 1. */
  round1Match: boolean | null;
  /** Only read when round1Match === false. */
  callerRound2Empty: boolean;
  otherRound2Empty: boolean;
};
```
Rules, in order:
1. `!session` → `not_found`; `now >= expiresAt` → `expired`; no caller → `full` if a guest exists else `join` (unchanged).
2. `!callerDeckBuilt`: `callerSubmittedPicks` → `waiting_picks`; creator && no guest && !skipShare → `share`; else `picks`.
3. `caller.finishedAt === null`: `sharedDeck && creator && no guest && callerSwipeCount === 0 && !skipShare` → `share`; else `swipe` (round 1). *New sessions never return `share` once the deck is built.*
4. other missing or `other.finishedAt === null` → `waiting`.
5. `round1Match === null` → `waiting` (fail closed: the loader didn't supply likes).
6. `round1Match === true` → `results`.
7. caller round-2 done = `caller.round2FinishedAt !== null || callerRound2Empty`; not done → `swipe` (round 2).
8. other round-2 done = `other.round2FinishedAt !== null || otherRound2Empty`; done → `results`, else `waiting`.

**`src/lib/core/session-state.ts`** (new) — the pure part of `loadSessionView`:
```ts
export type StateParticipant = { id: string; role: Role; finishedAt: Date | null; round2FinishedAt: Date | null };
export type SessionStateInput = {
  session: { expiresAt: Date; sharedDeck: readonly string[] | null } | null;
  participants: readonly StateParticipant[];
  callerId: string | null;
  /** participant id → their picks.deck (null = submitted, not built). Absent key = no picks. Ignored when sharedDeck is set. */
  pickDecks: ReadonlyMap<string, readonly string[] | null>;
  /** The caller's own swiped activity ids. */
  callerSwipedIds: readonly string[];
  /** participant id → liked ids. Must be null unless needsLikes(input) is true. */
  likes: ReadonlyMap<string, readonly string[]> | null;
  now: Date;
  skipShare: boolean;
};
export type SessionState = {
  view: View;
  /** 1 while caller.finishedAt is null, else 2. */
  round: 1 | 2;
  /** The caller's whole current-round card list, in order; [] unless view === "swipe". */
  cards: string[];
  /** cards minus callerSwipedIds, in order. */
  remaining: string[];
  /** Server-only. Both decks (shared deck for both in legacy sessions). */
  decks: { creator: string[] | null; guest: string[] | null };
  /** results only: isLastFinisher for the caller; false on every other view. */
  finishedLast: boolean;
};
/** True only when session exists, not expired, caller and other both exist and both finishedAt are set. */
export function needsLikes(input: Omit<SessionStateInput, "likes">): boolean;
export function deriveSessionState(input: SessionStateInput): SessionState;
```
`deriveSessionState` steps: `deckOf(p) = session.sharedDeck ?? pickDecks.get(p.id) ?? null`; caller/other by `callerId`/role; `round1Match = (both finished && both decks && likes) ? hasRound1Match(creatorDeck, guestDeck, likes(creator), likes(guest)) : null`; `callerR2 = round2Cards(callerDeck, otherDeck)`, `otherR2 = round2Cards(otherDeck, callerDeck)` (both `[]` unless both decks exist); `callerSwipeCount` = caller's swiped ids that are in callerDeck; call `resolveView`; `round`; `cards = view === "swipe" ? (round === 1 ? callerDeck : callerR2) : []`; `remaining`; `finishedLast = view === "results" && isLastFinisher(...)`.

**`src/lib/core/nudge.ts`** (new):
```ts
export const NUDGE_DONE_MESSAGE = "I'm done, your turn:";
export const NUDGE_RESULTS_MESSAGE = "Our results are in:";
/** Clipboard text: message, one space, link. */
export function nudgeText(message: string, url: string): string;
```

### Flows (dependency-injected, Vitest with fakes)

**`src/lib/flows/build-participant-deck.ts`** (new; replaces `flows/ensure-deck.ts`):
```ts
export const PICK_STALE_MS = 30_000;
export type ParticipantPick = { categories: string[]; matchedIds: string[] | null; createdAt: Date; deck: string[] | null };
export type BuildDeckDeps = {
  getPick(participantId: string): Promise<ParticipantPick | null>;
  resolveStalePick(participantId: string): Promise<void>;
  listActiveCatalogue(): Promise<DeckCandidate[]>;
  setDeckIfUnset(participantId: string, deck: string[]): Promise<"set" | "already_set">;
  log(event: LogEvent): void;
};
export type BuildDeckResult = "built" | "already_built" | "not_ready" | "no_activities";
export async function buildParticipantDeck(deps: BuildDeckDeps, input: { participantId: string; now: Date }): Promise<BuildDeckResult>;
```
Steps: no pick → `not_ready`; `pick.deck !== null` → `already_built`; `matchedIds === null` and younger than `PICK_STALE_MS` → `not_ready`; older → `resolveStalePick`, log `deck_stale_pick_resolved`, use `[]`; empty catalogue → log `deck_no_active`, `no_activities`; `deck = selectDeck(catalogue, { categories, matchedIds }, participantId)`; `setDeckIfUnset` → `built` / `already_built`. Never reads any other participant.

**`handlePicksSubmission`** (`src/lib/flows/submit-picks.ts`): unchanged except `ensureDeck(participantId: string)` and it is called with the caller's participant id.

**`handleSwipe`** (`src/lib/flows/record-swipe.ts`):
```ts
export type SwipeContext = {
  view: View; callerId: string | null; otherId: string | null;
  round: 1 | 2;
  /** The caller's cards for the current round, in order; [] unless view is swipe. */
  cards: readonly string[];
  /** finishedAt in round 1, round2FinishedAt in round 2. */
  roundFinishedAt: Date | null;
  swipedIds: readonly string[];
};
// deps.markFinished(participantId: string, round: 1 | 2): Promise<void>
```
Logic: parse → load → `view !== "swipe" || !callerId` → `not_allowed`; `checkSwipe({ finishedAt: roundFinishedAt }, cards, activityId)`; insert; `finished = isComplete(cards, [...swipedIds, activityId])`; if finished `markFinished(callerId, round)`; live match exactly as today. Reply type `SwipeResult` unchanged.

### Data layer (`server-only`)
- `src/lib/db/picks.ts`: add `getPickDecks(participantIds): Promise<Map<string, string[] | null>>` (selects `participant_id, deck` only), `getPickForBuild(participantId): Promise<ParticipantPick | null>` (selects `categories, matched_ids, created_at, deck`), `setParticipantDeckIfUnset(participantId, deck)` (`update picks set deck where participant_id = $1 and deck is null returning participant_id`). Remove (T08) `getSubmittedParticipantIds`, `getPicksForBuild`, `getSessionDeck`, `setDeckIfUnset`.
- `src/lib/db/sessions.ts`: `ParticipantRow` gains `round2FinishedAt: Date | null` (select `round2_finished_at`).
- `src/lib/db/swipes.ts`: `markFinished(participantId, round: 1 | 2)`: round 1 → `update participants set finished_at = now where id and finished_at is null`; round 2 → `update participants set round2_finished_at = now where id and round2_finished_at is null and finished_at is not null`. Add `getActivitiesInCatalogueOrder(ids): Promise<DeckActivity[]>` (same columns as `getDeckActivities`, `.in("id", ids).order("position")`, no `active` filter).
- `src/lib/ensure-participant-deck.ts` (new wrapper, `server-only`): `ensureParticipantDeck(participantId: string): Promise<void>` wires `buildParticipantDeck` to the db functions above + `logEvent`; catches everything and logs `deck_build_failed`; never throws. Replaces `src/lib/ensure-session-deck.ts` (deleted in T08).

### `loadSessionView(code, { skipShare })` (`src/lib/session-view.ts`)
1. Invalid code / unknown session → `not_found` (unchanged).
2. `tokenHash`, `{ participants, caller }` (unchanged query, now with `round2FinishedAt`).
3. `pickDecks = session.deck === null ? await getPickDecks(ids) : new Map()`.
4. **Repair (R4, R22):** if `session.deck === null && caller && now < expiresAt && pickDecks.has(caller.id) && pickDecks.get(caller.id) === null` → `await ensureParticipantDeck(caller.id)` then re-read `pickDecks`. Only the caller's deck; never for visitors; never for shared-deck sessions.
5. `swipedIds = caller ? await getSwipedActivityIds(caller.id) : []`.
6. `likes = needsLikes(input) ? await getLikedIds([creator.id, guest.id]) : null`.
7. `state = deriveSessionState(...)`; return
```ts
{ view, session, caller, round, cards, remaining, swipedIds, participants /* server only */, decks /* server only */, finishedLast }
```
(`deck` and `callerSwipeCount` are removed from `SessionView`.)

### Server Actions (`src/app/s/[code]/actions.ts`)
- `recordSwipe`: `swipeDeps.loadView` maps `SessionView` → `SwipeContext` with `round: s.round`, `cards: s.cards`, `roundFinishedAt: caller ? (s.round === 1 ? caller.finishedAt : caller.round2FinishedAt) : null`; `markFinished` = the round-aware db function.
- `finishSwiping` (repair): acts only in `swipe` with a caller and `isComplete(state.cards, state.swipedIds)`; `markFinished(state.caller.id, state.round)`.
- `submitPicks`: `picksDeps.ensureDeck = ensureParticipantDeck`.
- `joinSession`, `createSession`: unchanged.

### Page (`src/app/s/[code]/page.tsx`)
- `share` → `<ShareView code={code} sharedDeck={state.session.deck !== null} />`
- `waiting_picks` → `<WaitingPicksView />`
- `swipe` → `cards = await getDeckActivities(state.remaining)`, `startIndex = state.cards.length - state.remaining.length`, `<SwipeView code={code} cards={cards} total={state.cards.length} startIndex={startIndex} round={state.round} />`
- `waiting` → `<WaitingView code={code} guestJoined={state.participants.some((p) => p.role === "guest")} />` (props unchanged: the done screen depends only on whether the guest joined, R15).
- `results` → creator/guest by role; `liked = await getLikedIds(ids)`; `computeResults(unionDecks(decks.creator ?? [], decks.guest ?? []), likedCreator, likedGuest)`; cards via `getActivitiesInCatalogueOrder` (A1); `<ResultsView code={code} matches={…} nearMisses={…} nudge={state.finishedLast} />`.

## Integrations
None new. The OpenAI step in picks is unchanged (at most one call per participant, preferences R25); a deck is built from the stored matched ids. Nothing new is sent anywhere.

## UI
All copy from the spec's *Proposed copy*. Mobile-first, tokens only, existing components.

| Screen | File | Content |
|--------|------|---------|
| Start (`share`) | `views/share.tsx` | `💌` "Send this to the person you're deciding with." / subtitle "Or start now. They can join whenever." / `ShareControls` with `startLabel = sharedDeck ? "Start swiping" : "Start"` (link `?swipe=1`, unchanged mechanism) |
| Getting ready (`waiting_picks`) | `views/waiting-picks.tsx` | `⏳` "Getting your cards ready…", `RefreshPoller`. No props, no share controls, nothing about the other person (R4). |
| Swipe | `views/swipe.tsx` | Round 2 only: `<p>` "No match yet. Here are a few more ideas." above the deck; counter counts the round's cards (`total = cards.length`). `swipe-deck.tsx` is unchanged. |
| Done, guest not joined (`waiting`) | `views/waiting.tsx` | `✅` "You're done. Now send this to the person you're deciding with." / subtitle "Come back to this link on this browser to see what you both liked." / `ShareControls showStart={false}` / `RefreshPoller`. No status line. |
| Done, guest joined (`waiting`) | `views/waiting.tsx` | `✅` "You're done." / subtitle "They haven't finished yet." / `<p>` "Come back to this link on this browser to see what you both liked." / `NudgeButton` primary "Nudge them", message `NUDGE_DONE_MESSAGE` / `RefreshPoller` |
| Results | `views/results.tsx` | unchanged lists and copy; when `nudge`, a secondary `NudgeButton` "Tell them the results are in", message `NUDGE_RESULTS_MESSAGE`, placed after the lists and before the Start/Swipe again button |

**`views/nudge-button.tsx`** (new, client): props `{ code: string; label: string; message: string; variant: "primary" | "secondary" }`. URL from `window.location.origin` via `useSyncExternalStore` (copy the pattern in `share-controls.tsx`). On click: if `navigator.share` exists → `navigator.share({ title: "Swipe it out", text: message, url })`; `AbortError` → do nothing; any other rejection → fall through to copy. Copy: `navigator.clipboard.writeText(nudgeText(message, url))` → show `<p role="status">Copied! Paste it in your chat.</p>` for 2 s; failure → `<p role="status" className="text-body-sm text-danger">Couldn't copy; select the link instead.</p>` plus the link in a `select-all` box (same classes as `share-controls.tsx`'s link box). No `console.*`, no `fetch`, no server action, no analytics.

States: loading = the existing `Loading…` Suspense fallback; polling screens (`waiting_picks`, `waiting`) use `RefreshPoller` (3 s, stops when hidden); error states unchanged (`FinishSwiping` retry, `SwipeDeck` save retry).

## Privacy enforcement
1. **No personal data:** no new inputs; nudge text is built in the browser from a constant and the URL (R18). pgTAP keeps `picks` free of a text column (existing test).
2. **No individual swipes shown:** results stay `computeResults` (overlap + unattributed near-misses) over the union, listed in catalogue order (A1) so neither order nor grouping reveals deck or round. The done screen's props are only `code` and `guestJoined` (source test).
3. **Results only after both finish (with the named exceptions):** the other's likes are loaded only when `needsLikes` is true (both `finished_at` set); `resolveView` fails closed to `waiting` when `round1Match` is null. Round 2 starting is the approved second exception (D10). Live match unchanged.
4. **Unguessable links, 2 people:** unchanged; visitors never trigger a deck build or a likes read.
5. **Short retention:** new data cascades with the session; cleanup unchanged.
6. **Server-only:** RLS deny-all covers new columns (pgTAP). Decks and markers never reach a client component; `SwipeView` gets only the caller's remaining cards (source test pins the page line).
7. **Analytics:** no events added; source test bans `@vercel/analytics` / `track(` in the nudge.
- **R20 copy:** a source scan over `src/app/s/[code]/` bans "their picks", "their deck", "they chose", "picked for you".

## Ops & config
- **No** new dependency, env var, cookie, analytics event, scheduled job or hosted service.
- **Schema deploy order:** run `npx supabase db push` against the hosted project **before** merging (and before testing the branch's Vercel preview, which uses the hosted database). The migration is additive (two nullable columns, two checks) and compatible with the code running in production.
- No Vercel env change. `cleanup.yml` unchanged.
- PR must regenerate `src/lib/database.types.ts` (CI stale-types check) and run `npx supabase test db`.

## Decisions & risks
- **P1 Legacy = both decks are the shared deck.** Round 2 is then always empty, so zero matches go straight to results; the only legacy-specific rule left is the share screen (`sharedDeck` in `resolveView` rule 3 and the "Start swiping" label). Sound because legacy swipes only ever hit the shared deck.
- **P2 Deck on `picks`, not `participants`.** A deck only exists once picks exist; the build reads and writes one row, set-once with `where deck is null`, deterministic seed → concurrent builds agree (R4, AT23).
- **P3 Round-2 cards and "round 1 matched" are derived, not stored.** Fewer writes, no state to get out of sync; both are stable once round 1 is finished (see Data model).
- **P4 Empty round 2 is derived as finished;** its finish time for R17 is the moment round 2 started (the later `finished_at`).
- **P5 Fail closed:** both finished but no likes supplied → `waiting`, never `results` or round 2.
- **P6 Tier rotation counts earlier tiers** (R5 "no category gets a second card before every chosen category with cards left has one"): a matched Bowling counts as Active's first card. Question 1.
- **P7 Results order** is catalogue order for every session, so preferences-era shared 5-card sessions change from deck order to catalogue order (harmless; both see the same).
- **P8 Expand/contract task order.** T02–T07 add the new pieces next to the old ones with small, explicitly specified interim adapters, and T08 deletes the old ones. Every task leaves check/tests/build green, but **the two-browser flow on this branch is only coherent from T07 on**: don't manual-test before then.
- **Risk: deploy rollover.** For a few seconds old and new code may both serve. Old code can still build a shared `sessions.deck` for an in-flight session whose participants already got per-person decks from new code; the session then behaves as legacy (no crash, no leak, possibly odd cards). Accepted: tiny window, needs both people active at that instant.
- **Risk: `round2_finished_at` and `finished_at` use server JS time** (as today); ordering for R17 compares them across requests on different instances; clock skew of milliseconds only affects which person sees the results nudge in a near-tie.
- **Risk: no-activities catalogue** leaves a participant on "Getting your cards ready…" (as today's waiting screen would). Not reachable with the seeded catalogue.

## Acceptance test mapping
"Unit" = Vitest in `src/lib/core/`; "flow" = Vitest with fakes in `src/lib/flows/`; "source" = Vitest that reads source files; "DB" = pgTAP; "manual" = two-browser check listed in the PR (local `npm run dev`, two browsers or one normal + one private window).

| AT | Task | Test type | Test location / manual steps |
|----|------|-----------|------------------------------|
| AT1 | T05, T09 | unit, source, manual | `session-state.test.ts` "AT1"; `async-swipe-copy.test.ts` "AT1"; M1 |
| AT44 | T05 | unit, manual | `session-state.test.ts` "AT44"; M1 step 4–5 |
| AT2 | T03, T05 | flow, unit, manual | `submit-picks.test.ts` "ensureDeck gets the participant id"; `session-state.test.ts` "AT2"; M1 |
| AT3 | T06, T10 | flow, source, manual | `record-swipe.test.ts` "AT3"; `async-swipe-copy.test.ts` "AT3"; M2 |
| AT4 | T02, T05 | unit | `select-deck.test.ts` "AT4"; `session-state.test.ts` "AT4" |
| AT5 | T06 | flow | `record-swipe.test.ts` "AT5" |
| AT6 | T06, T09 | flow, source, manual | `record-swipe.test.ts` "AT6"; `async-swipe-copy.test.ts` "AT6"; M3 |
| AT7 | T06 | flow | `record-swipe.test.ts` "AT7" |
| AT8 | T06 | flow, manual | `record-swipe.test.ts` "AT8"; M3 (5 s) |
| AT9 | T06 | flow | `record-swipe.test.ts` "AT9" |
| AT10 | T05, T06 | unit, flow | `session-state.test.ts` "AT10"; `record-swipe.test.ts` "AT10" |
| AT11 | T06 | flow, manual | `record-swipe.test.ts` "AT11"; M4 |
| AT12–AT16 | T02 | unit | `select-deck.test.ts` "AT12"…"AT16" |
| AT17 | T02, T05 | unit | `select-deck.test.ts` "AT17"; `session-state.test.ts` "AT17" (cards length 4) |
| AT18 | T02, T03 | unit, flow | `select-deck.test.ts` "AT18"; `build-participant-deck.test.ts` "AT18" |
| AT19 | T02 | unit | `select-deck.test.ts` "AT19" |
| AT20 | T01, T06 | DB, flow | `async_swipe.test.sql` "AT20"; `record-swipe.test.ts` "AT20" |
| AT21 | T03, T05, T07 | flow, unit, manual | `build-participant-deck.test.ts` "AT21"; `session-state.test.ts` "AT21"; M5 |
| AT22 | T03, T05 | flow, unit, manual | `build-participant-deck.test.ts` "AT22"; M6 |
| AT23 | T03 | flow | `build-participant-deck.test.ts` "AT23"; existing `submit-picks.test.ts` "AT47" (kept) |
| AT24 | T06 | flow | `record-swipe.test.ts` "AT24" |
| AT25 | T05, T06 | unit, flow | `session-state.test.ts` "AT25"; `record-swipe.test.ts` "AT25" |
| AT26 | T05, T10 | unit, source, manual | `session-state.test.ts` "AT26"; `async-swipe-copy.test.ts` "AT26"; M2 |
| AT45 | T05 | unit, manual | `session-state.test.ts` "AT45"; M7 |
| AT27 | T05, T06 | unit, flow | `session-state.test.ts` "AT27"; `record-swipe.test.ts` "AT27"; existing `submit-picks.test.ts` "AT25/AT27" |
| AT28 | T01, T05, T06 | DB, unit, flow | `async_swipe.test.sql` "AT28"; `session-state.test.ts` "AT28"; `record-swipe.test.ts` "AT28" |
| AT29 | T10 | manual | M8 |
| AT30 | T10 | unit, manual | `nudge.test.ts`; M8 |
| AT31 | T04, T05, T10 | unit, source, manual | `rounds.test.ts` "isLastFinisher"; `session-state.test.ts` "AT31"; `async-swipe-copy.test.ts` "AT31"; M3 |
| AT32 | T10 | source, review, manual | `async-swipe-copy.test.ts` "AT32"; M8 network panel |
| AT33 | T06 | flow | `record-swipe.test.ts` "AT33" |
| AT34 | T06 | flow | `record-swipe.test.ts` "AT34" |
| AT35 | T09 | manual | M9 |
| AT36 | T05, T10, T03 | unit, source, review | `session-state.test.ts` "AT36"; `async-swipe-copy.test.ts` "AT36"; review that `getPickDecks` selects only `participant_id, deck` |
| AT37 | T04, T07 | unit, manual | `rounds.test.ts` "AT37"; M3 (both browsers same order) |
| AT38 | T05, T06 | unit, flow, manual | `session-state.test.ts` "AT38"; `record-swipe.test.ts` "AT38"; M10 |
| AT39 | T06 | flow | `record-swipe.test.ts` "AT39" |
| AT40 | T05, T07 | unit, manual | `session-state.test.ts` "AT40"; M5 variant (in-flight) |
| AT41 | T05 | unit, manual | `session-state.test.ts` "AT1" covers the new session; M11 |
| AT42 | T11 | review, manual | review of diff (no new input fields); M1–M11 never ask for personal data |
| AT43 | T11 | review | PR review of CLAUDE.md and the three spec History lines |

### Manual checks (for the PR; run after T10)
- **M1 (AT1, AT44, AT2):** 1. Landing → Start. Expect start screen: "Send this to…", "Or start now. They can join whenever.", link, Copy link, Share (on mobile), **Start**. 2. Reload: same start screen. 3. Tap Start → picks at once. 4. In a new session, before tapping Start, join from browser 2. 5. Reload browser 1 → picks (no start screen). 6. Submit 3 chips → card "1 of 5".
- **M2 (AT3, AT26):** creator swipes all 5 with no guest → "You're done. Now send this…", "Come back to this link on this browser…", link, Copy link, Share; no "They haven't finished yet." Then join from browser 2 → within ~3 s browser 1 shows "You're done.", "They haven't finished yet.", **Nudge them**; it stays identical while browser 2 picks and swipes.
- **M3 (AT6, AT8, AT31, AT37):** reach round 2 (pass everything in round 1 in both browsers). Expect "No match yet. Here are a few more ideas." and counter "1 of n" (n ≤ 5). Finish round 2 in browser 2 first → done screen; finish in browser 1 → browser 1 results, browser 2 turns into results within 5 s. Same list, same order in both. Only browser 1 (last) shows "Tell them the results are in".
- **M4 (AT11):** both in round 1; browser 2 finishes first (done screen); browser 1 finishes with zero matches → browser 1 goes into round 2; browser 2 turns into round 2 within 5 s.
- **M5 (AT21, AT40):** with psql, create a session + creator (see CLAUDE.md "Manual testing without the UI"), insert a `picks` row with `deck` null and `matched_ids '{}'`, set the cookie, open the link → card 1 of 5, no error. Repeat with `matched_ids` null and `created_at = now() - interval '1 minute'` → card 1 of 5.
- **M6 (AT22):** submit picks with free text in tab 1 and immediately open the link in tab 2 → "Getting your cards ready…" then card 1 within 5 s.
- **M7 (AT45):** creator shares from the start screen without tapping Start; guest joins, picks, swipes all → "You're done.", "They haven't finished yet.", Nudge them.
- **M8 (AT29, AT30, AT32):** on a phone, tap Nudge them → share sheet with "I'm done, your turn:" and the link; cancel → no error. On desktop Firefox (no Web Share) → "Copied! Paste it in your chat."; clipboard holds "I'm done, your turn: <link>". With clipboard permission denied (devtools) → "Couldn't copy; select the link instead." and the link. Network panel: no request when tapping.
- **M9 (AT35):** make the last card of round 1 a live match (other already liked it) → pop-up; "Keep going" → done screen, round 2 or results, whichever applies.
- **M10 (AT38):** with a legacy 25-card session created by psql (`sessions.deck` = 25 ids), creator with no guest sees the start screen with "Start swiping" → card 1 of 25.
- **M11 (AT41):** on results, "Swipe again" → new start screen; Start → picks.

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 | Schema: picks.deck and round2_finished_at | sonnet | none | A | todo |
| T02 | Per-person selectDeck | sonnet | none | A | todo |
| T03 | Per-participant deck build and picks wiring | sonnet | T01, T02 | B | todo |
| T04 | Rounds rules and resolveView | opus | T01 | B | todo |
| T05 | deriveSessionState | sonnet | T04 | C | todo |
| T06 | Round-aware handleSwipe | sonnet | T03, T05 | D | todo |
| T07 | loadSessionView, page and actions on the new state | sonnet | T06 | E | todo |
| T08 | Remove the shared-deck build code | sonnet | T07 | F | todo |
| T09 | Start, getting-ready and round-2 screens | sonnet | T07 | F | todo |
| T10 | Done screen, nudge and results nudge | sonnet | T09 | G | todo |
| T11 | CLAUDE.md and earlier-spec history | sonnet | T08 | G | todo |

Parallel: group A (T01, T02) and group B (T03, T04) touch disjoint files. In group F, T08 and T09 are disjoint; in group G, T10 and T11 are disjoint. Run parallel tasks only in separate worktrees or cloud sessions; otherwise run in ID order.

## Questions for the user
1. **Deck rotation (R5):** when a matched card (tier 1) is already in a category, should it count as that category's first card when filling from chips? Options: (a) yes, count it (recommended; it's the literal reading of "no category gets a second card before every chosen category has one", and spreads the deck wider); (b) no, each tier rotates on its own.
2. **Results order for preferences-era shared 5-card sessions** changes from deck order to catalogue order (A1 applied to every session). Options: (a) accept (recommended; one rule, both people still see the same list); (b) keep deck order for shared-deck sessions (extra branch).
3. **"Nudge them" style:** (a) primary button on the done screen, secondary on results (recommended: it's the only action on the done screen); (b) secondary everywhere.
4. **Start screen sub-line "Or start now. They can join whenever."** on legacy shared-deck sessions too? (a) yes, same screen, only the button label differs (recommended); (b) only on new sessions.
5. **Results nudge on an exact finish-time tie** (practically only same-millisecond): (a) both see it (recommended; harmless); (b) neither.
