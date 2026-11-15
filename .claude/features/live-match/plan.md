# Live match: implementation plan

Spec: ./spec.md (must be `Status: approved`)
Status: building <!-- draft → approved (user only) → building → done -->

## Base
The design-system restyle (PR #6) is merged to `main` and merged into this branch (`claude/brave-cori-aou8ep`, merge commit `ed25029`). Everything this plan builds on is here: `ScreenHeader` (`size`, `level`), `PrimaryButton` in `src/app/s/[code]/views/ui.tsx`; `categoryArt` in `activity-card.tsx`; `ActionButton` in `action-button.tsx`; the tokens in `src/app/globals.css`; `src/app/design-system-scan.test.ts`; and the CLAUDE.md *Design system* section. The existing `src/app/s/[code]/views/swipe-deck-constants.test.ts` pins deck constants and forbids `tabIndex` anywhere in `swipe-deck.tsx` (design-system D12). T05 must keep it green unchanged.

## Design summary
No schema, no new endpoint, no new dependency. The existing `recordSwipe` Server Action gets one extra field in its success reply, `match: boolean`. Its logic moves into a dependency-injected flow `handleSwipe` (`src/lib/flows/record-swipe.ts`) so the whole gate is unit-tested with an in-memory session that uses the real `resolveView`. After the swipe is saved (first answer wins, as today) and `finished_at` is set if needed, the flow — only when the request is a like, and only when the view is `swipe` — reads the **saved** answers of the caller and the other participant for that **one** activity, and `isLiveMatch` (pure, `src/lib/core/live-match.ts`) returns true only if both saved answers are likes **and the other person's like was saved strictly before the caller's**. That last condition is what makes "the second liker" exact and stops the first liker from re-sending a like later to find out when the other person reached that card. Any failure in that read gives `match: false`. On the client, `SwipeDeck` keeps its sequential save queue; its retry loop moves into `saveWithRetry` (`src/lib/flows/save-swipe.ts`) and a pure pop-up queue reducer (`src/lib/core/match-queue.ts`) decides which pop-ups to show (once per activity per mount, in deck order) and defers the existing "finished → refresh" step until the last pop-up is dismissed. The pop-up is a native modal `<dialog>` (`src/app/s/[code]/views/match-popup.tsx`) built from existing components and tokens; `showModal()` makes the deck inert, and a ref guard blocks the window arrow-key handler. On close, focus returns to the deck's Like button.

## Data model
None. No migration, column, index, enum, cookie or env var. `npm run db:types` output is unchanged. Uses the existing `swipes.created_at timestamptz not null default now()` (migration `20261112085556_core_loop_schema.sql`) and the primary key `(participant_id, activity_id)`.

## Access control
| Resource | Visitor / other session / expired / unknown link | Participant, view `swipe` | Participant, any other view (`share` without skipShare, `picks`, `waiting_picks`, `waiting`, `results`) | enforced by |
|---|---|---|---|---|
| Save a swipe | denied (`not_allowed`) | own swipe on a deck card only | denied (`not_allowed`) | `handleSwipe` acts only when `loadSessionView(code, { skipShare: true })` → `resolveView` returns `swipe` and a caller exists; then `checkSwipe` |
| Match signal | never | only in the reply to their own **like**, only for the activity in that request, only if `isLiveMatch(callerSaved, otherSaved)` | never | `handleSwipe` |
| Other participant's saved answer | never | read server-side for that one activity only; never returned, only reduced to the boolean | never | `handleSwipe` + `getSavedAnswers` |

Rules, exactly:
- The read is `select participant_id, liked, created_at from swipes where activity_id = :activityId and participant_id in (:callerId[, :otherId])`. `callerId` is the cookie-resolved caller; `otherId` is the other participant of **the same session** from `loadSessionView`'s `participants` (`p.id !== caller.id`), or absent if nobody else has joined. Never the other person's full swipe list.
- No read at all when the request is a pass, when the view isn't `swipe`, or when `checkSwipe` fails.
- RLS is unchanged (deny all); the read goes through the server-only `db()` client.

## Server logic

### Core rule: `src/lib/core/live-match.ts` (T01)
```ts
export type SavedAnswer = { liked: boolean; createdAt: Date };
/** live-match R1–R3: true only when both saved answers are likes and the other's like was saved strictly before the caller's. */
export function isLiveMatch(caller: SavedAnswer | null, other: SavedAnswer | null): boolean;
// = caller?.liked === true && other?.liked === true && other.createdAt.getTime() < caller.createdAt.getTime()
```
Equal timestamps → `false` (simultaneous likes: R1 allows neither). `Date` truncates Postgres microseconds to ms; truncation is monotonic, so it can turn "before" into "equal" (no pop-up) but never into "after".

### Reply type: `src/lib/core/swipe-input.ts` (T01)
```ts
export type SwipeResult =
  | { ok: true; finished: boolean; match: boolean }
  | { ok: false; reason: "invalid" | "not_allowed" | "finished" | "not_in_deck" };
```
The `ok: false` branch is unchanged and never carries `match`. `finishSwiping` returns `{ ok: true, finished: true, match: false }`.

### Flow: `src/lib/flows/record-swipe.ts` (T02)
No `server-only` or db imports (CLAUDE.md flows rule).
```ts
export type SwipeContext = {
  view: View;                       // from src/lib/core/view.ts (includes "not_found")
  callerId: string | null;
  callerFinishedAt: Date | null;
  otherId: string | null;           // the other participant of this session, if joined
  deck: readonly string[];          // [] when not built
  swipedIds: readonly string[];     // caller's own swiped ids
};
export type RecordSwipeDeps = {
  loadView(code: string): Promise<SwipeContext>;
  insertSwipe(participantId: string, activityId: string, liked: boolean): Promise<void>;
  markFinished(participantId: string): Promise<void>;
  getSavedAnswers(activityId: string, participantIds: string[]): Promise<Map<string, SavedAnswer>>;
};
export async function handleSwipe(deps: RecordSwipeDeps, input: unknown): Promise<SwipeResult>;
```
Steps, in this order:
1. `SwipeInputSchema.safeParse(input)`; failure → `{ ok: false, reason: "invalid" }`.
2. `ctx = await deps.loadView(code)`. If `ctx.view !== "swipe" || ctx.callerId === null` → `{ ok: false, reason: "not_allowed" }`.
3. `check = checkSwipe({ finishedAt: ctx.callerFinishedAt }, ctx.deck, activityId)`; not `"ok"` → `{ ok: false, reason: check }`.
4. `await deps.insertSwipe(callerId, activityId, liked)` (errors propagate, as today: the client retries).
5. `finished = isComplete(ctx.deck, [...ctx.swipedIds, activityId])`; if `finished` → `await deps.markFinished(callerId)` (errors propagate, as today).
6. `match = false`. Only if `liked === true`: inside `try { … } catch { match = false }` with **no logging**: `ids = ctx.otherId ? [callerId, ctx.otherId] : [callerId]`; `answers = await deps.getSavedAnswers(activityId, ids)`; `match = ctx.otherId !== null && isLiveMatch(answers.get(callerId) ?? null, answers.get(ctx.otherId) ?? null)`.
7. Return `{ ok: true, finished, match }` (exactly these three keys).

The match read is last, so its failure can never skip the save or `markFinished` (R11/AT18).

### DB: `getSavedAnswers` in `src/lib/db/swipes.ts` (T02)
```ts
/** Saved answers on one card for the given participants (the caller and the other person of the same session). Only for the live-match check. */
export async function getSavedAnswers(activityId: string, participantIds: string[]): Promise<Map<string, SavedAnswer>>;
```
`db().from("swipes").select("participant_id, liked, created_at").eq("activity_id", activityId).in("participant_id", participantIds)`; throw on `error`; map `created_at` with `new Date(...)`.

### Server Action wiring: `src/app/s/[code]/actions.ts` (T02)
`recordSwipe(input: unknown): Promise<SwipeResult>` becomes `return handleSwipe(swipeDeps, input)`, with a module-level `swipeDeps: RecordSwipeDeps`:
- `loadView`: `const s = await loadSessionView(code, { skipShare: true })`; if `s.view === "not_found"` return `{ view: "not_found", callerId: null, callerFinishedAt: null, otherId: null, deck: [], swipedIds: [] }`; else `{ view: s.view, callerId: s.caller?.id ?? null, callerFinishedAt: s.caller?.finishedAt ?? null, otherId: s.caller ? (s.participants.find((p) => p.id !== s.caller!.id)?.id ?? null) : null, deck: s.deck, swipedIds: s.swipedIds }` (write it without the non-null assertion if lint objects).
- `insertSwipe`, `markFinished`, `getSavedAnswers` from `src/lib/db/swipes.ts`.
`finishSwiping` keeps its logic. `joinSession` and `submitPicks` are untouched. Nothing new is logged anywhere.

## Integrations
None. No third-party call; the OpenAI integration is untouched.

## UI

### Pure client rules (T03)
`src/lib/core/match-queue.ts` (immutable reducer; no React):
```ts
export type AfterPopups = "none" | "done" | "refresh";
export type MatchQueue = { shown: ReadonlySet<string>; queue: readonly string[]; after: AfterPopups };
export const EMPTY_MATCH_QUEUE: MatchQueue; // { shown: new Set(), queue: [], after: "none" }
/** Enqueue activityId only if result is { ok: true, match: true } and it was never shown on this mount. */
export function addMatch(q: MatchQueue, activityId: string, result: SwipeResult): MatchQueue;
/** The pop-up to show now, or null. */
export function currentMatch(q: MatchQueue): string | null;
/** The save queue ran dry and wants `next`. Runs now if no pop-up is pending; otherwise deferred ("done" wins over "refresh"). */
export function deckSettled(q: MatchQueue, next: "done" | "refresh"): { q: MatchQueue; runNow: AfterPopups };
/** Close the current pop-up. When the queue empties, returns the deferred step and resets `after` to "none". */
export function dismissMatch(q: MatchQueue): { q: MatchQueue; runNow: AfterPopups };
```
`src/lib/flows/save-swipe.ts`:
```ts
/** The existing retry loop, extracted: up to backoffMs.length + 1 attempts, sleeping backoffMs[i] after failed attempt i. null when all attempts throw. */
export async function saveWithRetry(
  send: () => Promise<SwipeResult>,
  opts: { backoffMs: readonly number[]; sleep: (ms: number) => Promise<void>; onError?: (err: unknown) => void },
): Promise<SwipeResult | null>;
```

### Pop-up: `src/app/s/[code]/views/match-popup.tsx` (T04)
`"use client"`. `export function MatchPopup({ activity, isLast, onDismiss }: { activity: DeckActivity; isLast: boolean; onDismiss: () => void })`.
- Copy constants at the top of the file (spec *Proposed copy*, used as written): `HEADING = "It's a match!"`, `FOOTNOTE = "They'll see it when you're both done."`, `KEEP_SWIPING = "Keep swiping"`, `KEEP_GOING = "Keep going"`; the line is `You both said yes to {title}.`; the dialog's accessible name is `` `It's a match! You both said yes to ${activity.title}.` ``.
- Element: a native `<dialog ref aria-label={announcement} onCancel={(e) => { e.preventDefault(); onDismiss(); }}>`. A `useEffect` with `[]` deps calls `ref.current.showModal()` if not already open, and its cleanup calls `close()` if open. The caller keys it by activity id, so each pop-up remounts.
- Content, top to bottom, in a `flex flex-col items-center gap-6` column: `<ScreenHeader emoji="🎉" title={HEADING} size="hero" level={2} />`; an `aria-hidden` art tile `flex size-24 items-center justify-center rounded-tile text-6xl leading-none ${categoryArt(activity.category)}` holding `activity.emoji`; `<p className="text-body text-ink">You both said yes to <span className="font-bold">{activity.title}</span>.</p>`; `<p className="text-body-sm text-ink-muted">{FOOTNOTE}</p>`; `<PrimaryButton type="button" autoFocus onClick={onDismiss}>{isLast ? KEEP_GOING : KEEP_SWIPING}</PrimaryButton>`.
- Dialog classes (pin): `m-auto w-[calc(100%-3rem)] max-w-sm rounded-card bg-surface-raised p-6 text-center text-ink shadow-(--shadow-card) ring-1 ring-line backdrop:bg-surface motion-safe:transition-[opacity,scale] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:scale-95 motion-safe:starting:opacity-0`.
  - Backdrop: solid `surface` (no opacity-faded scrim, A1/D5); the sheet is `surface-raised` with the 1px `line` ring and `shadow-card` (A1). The only gradient on screen is the button (A2), because the backdrop covers the deck.
  - Motion (R10): 200 ms fade + scale entrance via `@starting-style` (Tailwind `starting:`), only under `motion-safe`. Closing is instant (0 ms ≤ 200 ms). No keyframes, no `animate-*`, no new CSS in `globals.css`.
- Escape fires the dialog's `cancel` event → `preventDefault()` + `onDismiss()` so React owns the state. Focus moves to the button (`autoFocus`; `showModal()` also focuses it as the only focusable element). Screen readers announce the dialog name "It's a match! You both said yes to {title}." then the button.

### Deck wiring: `src/app/s/[code]/views/swipe-deck.tsx` (T05)
- Replace the inline retry loop in `drain` with `saveWithRetry(() => recordSwipe({ code, ...item }), { backoffMs: BACKOFF_MS, sleep, onError: (err) => console.error(err) })` — behaviour unchanged (this file is not preferences code; the existing browser-console logging stays).
- New refs/state: `matchQ = useRef<MatchQueue>(EMPTY_MATCH_QUEUE)`; `const [popupId, setPopupId] = useState<string | null>(null)`; `likeRef = useRef<HTMLButtonElement>(null)`; `hadPopup = useRef(false)`.
- After each saved item (`result` non-null, after `queue.current.shift()`): `matchQ.current = addMatch(matchQ.current, item.activityId, result)`; then `setPopupId(currentMatch(matchQ.current))`; if it is non-null set `hadPopup.current = true`.
- **Popup-open guard** (ref, not state): `const popupOpen = () => currentMatch(matchQ.current) !== null`. `commit()` returns early if `popupOpen()`: a separate `if (popupOpen()) return;` placed before the existing `if (!card || busy.current) return;`, which stays verbatim because `swipe-deck-constants.test.ts` pins it; `onPointerDown` returns early if `popupOpen()`. Arrow keys therefore do nothing while open. The drain loop keeps running (R9).
- **Deferred finish (R12):** at the end of `drain`, the two existing branches become `deckSettled(matchQ.current, "done")` / `deckSettled(matchQ.current, "refresh")`; store the returned `q`; call `runAfter(runNow)` where `runAfter("done")` = `setDone(true); router.refresh()`, `runAfter("refresh")` = `router.refresh()`, `runAfter("none")` = nothing. The `not_allowed`/`finished` early-return branch is unchanged (refresh immediately; the server's view wins).
- `dismiss()` = `const { q, runNow } = dismissMatch(matchQ.current); matchQ.current = q; setPopupId(currentMatch(q)); runAfter(runNow);`.
- Focus return (R9): `useEffect(() => { if (popupId === null && hadPopup.current) { hadPopup.current = false; likeRef.current?.focus(); } }, [popupId])`, with `<ActionButton kind="like" ref={likeRef} … />` (React 19: `ref` is a prop, and `ActionButton` spreads its props onto the `<button>`, so `action-button.tsx` needs no change). The Like button is the deck's own focus target. No `tabIndex` anywhere in the file, because `swipe-deck-constants.test.ts` forbids it (D12). If the Like button is disabled (no card left, last-card case), `focus()` does nothing, and the deferred finish/refresh moves the page on. (The child dialog's cleanup runs before this effect, so the deck is no longer inert.)
- Render: inside the outer deck `<div>` (before the counter), `{popupCard && <MatchPopup key={popupCard.id} activity={popupCard} isLast={popupCard.id === cards[cards.length - 1]?.id} onDismiss={dismiss} />}` where `popupCard = popupId ? cards.find((c) => c.id === popupId) ?? null : null`. If the deck has switched to the `done` branch, the pop-up has already been dismissed (done only runs after the last dismiss), so the `done` branch never needs it.
- Nothing else changes: counter, stamps, buttons, "Saving…", the save-failed alert and Retry stay as they are.

States: no pop-up (today's deck); pop-up open (deck inert behind a solid `surface` backdrop); queued pop-ups (one at a time, deck order, because saves drain in deck order); last card matched (pop-up says "Keep going", deck shows "Saving…" behind it, finish deferred); save failed (no reply → no pop-up; "Couldn't save your last swipe" + Retry as today; a successful retry returns `match` and shows it once).

## Privacy enforcement
1. **No personal data:** nothing new collected or stored. The reply adds one boolean about a catalogue card (R14).
2. **No individual swipes:** the other person's answer is read server-side for one card and reduced to `isLiveMatch`; passes and "not swiped yet" give byte-identical replies (`{ ok: true, finished, match: false }`), and a pass request never reads anything (R4). A forged like after a pass can't flip the saved pass (first answer wins) and the rule reads the saved answer (R2).
3. **Results only after both finish (exception, R17):** the pop-up only goes to the second liker. Enforced by `other.createdAt < caller.createdAt`: the first liker re-sending a like later gets `match: false` (R3), so they can't use re-sends to watch the other person's progress (R5). No polling, push or realtime on the swipe screen (R16).
4. **Links / 2 people:** the signal exists only when `resolveView` says `swipe` for a cookie-resolved caller; visitors, other sessions' participants, finished participants, expired links, deckless sessions get today's `not_allowed` (R6).
5. **Retention:** nothing stored; the match exists only in the reply and in the page's `MatchQueue` ref (R14).
6. **Server-only:** the signal travels through the existing Server Action; no Supabase import in client code (R16).
Logging: the flow logs nothing (not even failures), so no activity id, participant id or match flag can reach server logs (AT22).

## Ops & config
None. No dependency, env var, scheduled job, paid service, migration or dashboard step. Deploy is a normal merge (no `supabase db push` needed).

## Decisions & risks
- **P1 (approved, Q2): "Second liker" uses saved `created_at` order**, because a boolean-only rule (as the spec's notes sketch) would let the first liker re-send "like" on an earlier card (`checkSwipe` doesn't reject already-swiped cards) and get `match: true` the moment the other person likes it — a live progress signal, against R3/R5. With the ordering rule a retry after a lost reply still works (AT14: the saved like is still later than the other's).
- **P2: Pass requests skip the read entirely**, because R4 requires identical replies and it removes any data-dependent work. Only likes can match (R1 is about likes).
- **P3 (approved, Q4): No logging on match-read failure**, because R14/AT22 want nothing from this feature in logs and `logEvent` is preferences-scoped. Risk: a broken read is silent (pop-ups just never show); results stay correct (R13).
- **P4: Native modal `<dialog>`**, because `showModal()` gives inertness of the deck behind it, Escape handling and focus placement for free, with no dependency (D4, R9).
- **P5 (approved, Q3): Solid `surface` (page colour) backdrop that hides the deck**, because opacity scrims are forbidden by the design rules (A1) and it hides the next card (AT12).
- **P6: Entrance via `@starting-style`**, because it needs no keyframes or token changes (D5). Browsers without it show the pop-up with no animation, which still meets R10.
- **P7: Recording logic moved to a flow**, because the gate (R6) and abuse cases (AT6, AT26, P1) need automated tests and `actions.ts` can't be imported by Vitest (`server-only`).
- **Risk: client timing (T05).** The drain loop, fly-away timer, modal and deferred refresh interact; a slip could double-record a card or lose the finish. Mitigated by extracting the queue rules (T03), ref guards, and manual checks AT13–AT19. T05 is the one `opus` task.

## Acceptance test mapping
Automated test files: `src/lib/core/live-match.test.ts` (T01), `src/lib/flows/record-swipe.test.ts` (T02), `src/lib/core/match-queue.test.ts` and `src/lib/flows/save-swipe.test.ts` (T03), `src/app/s/[code]/views/match-popup-copy.test.ts` (T04), `src/app/s/[code]/views/swipe-privacy.test.ts` (T05). Manual checks are written as steps in the named task and go in the PR.

| AT | Task | Test type | Test location / manual steps |
|----|------|-----------|------------------------------|
| AT1 | T02, T04, T05 | flow + source + manual | record-swipe.test.ts "AT1: second liker gets match"; match-popup-copy.test.ts "AT1: copy"; manual M1 in T05 |
| AT2 | T05 | manual | M2 in T05 (network panel on A) |
| AT3 | T01, T02 | unit + flow | live-match.test.ts truth table; record-swipe.test.ts "AT3" |
| AT4 | T02, T05 | flow + manual | record-swipe.test.ts "AT4"; M3 in T05 |
| AT5 | T02 | flow | record-swipe.test.ts "AT5" |
| AT6 | T01, T02 | unit + flow | live-match.test.ts "caller saved pass"; record-swipe.test.ts "AT6" |
| AT7 | T02 | flow | record-swipe.test.ts "AT7" |
| AT8 | T02 | flow | record-swipe.test.ts "AT8" |
| AT9 | T02 | flow | record-swipe.test.ts "AT9" (third browser, other session) |
| AT10 | T02 | flow (real resolveView) | record-swipe.test.ts "AT10" |
| AT11 | T02 | flow | record-swipe.test.ts "AT11" |
| AT12 | T05 | source + manual | swipe-privacy.test.ts; M4 in T05 |
| AT13 | T03, T05 | unit + manual | match-queue.test.ts "AT13"; M5 in T05 |
| AT14 | T02, T03, T05 | flow + unit + manual | record-swipe.test.ts "AT14: retry of a saved like still matches"; save-swipe.test.ts "AT14"; M6 in T05 |
| AT15 | T04, T05 | source + manual | match-popup-copy.test.ts "AT15"; M7 in T05 |
| AT16 | T04, T05 | source + manual | match-popup-copy.test.ts "AT16"; M8 in T05 |
| AT17 | T05 | manual | M6 in T05 (offline) |
| AT18 | T02 | flow | record-swipe.test.ts "AT18" |
| AT19 | T02, T03, T05 | flow + unit + manual | record-swipe.test.ts "AT19"; match-queue.test.ts "AT19"; M9 in T05 |
| AT20 | T02, T06 | existing tests + manual | `src/lib/core/results.test.ts` unchanged (T06 diff check); M10 in T05 |
| AT21 | T01, T05 | unit + manual | live-match.test.ts "equal timestamps"; M11 in T05 |
| AT22 | T02, T06 | flow + review | record-swipe.test.ts "AT22: nothing logged"; T06 diff checks |
| AT23 | T05 | source + manual | swipe-privacy.test.ts "AT23"; M12 in T05 |
| AT24 | T04, T05 | existing scan test + manual | `src/app/design-system-scan.test.ts` passes with the new file; M13 in T05 |
| AT25 | T06 | review | T06 grep checks on CLAUDE.md |
| AT26 | T02 | flow | record-swipe.test.ts "AT26" |
| AT27 | T01, T02 | unit + flow | live-match.test.ts "AT27: caller liked first (re-send after the other's like) → false"; record-swipe.test.ts "AT27: the first liker re-sending a like gets no match" |

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 | Core live-match rule and `match` in SwipeResult | sonnet | none | A | todo |
| T02 | `handleSwipe` flow, `getSavedAnswers`, action wiring | sonnet | T01 | B | todo |
| T03 | Client match queue and save-retry helper | sonnet | T01 | B | todo |
| T04 | MatchPopup component | sonnet | none | A | todo |
| T05 | Wire pop-ups into SwipeDeck | opus | T02, T03, T04 | C | todo |
| T06 | CLAUDE.md principle 3 exception and final checks | sonnet | T05 | D | todo |

Groups: A (T01, T04) and B (T02, T03) touch disjoint files and may run concurrently in separate worktrees; in one checkout run them in ID order.

## Questions for the user (all resolved)
1. **Base branch:** design-system (PR #6) merged to `main` and into this branch.
2. **First-liker re-send rule (P1):** approved. The other person's like must have been saved strictly earlier (`created_at`). Spec AT27 covers it.
3. **Backdrop (P5):** approved. A solid page-colour `surface` backdrop that hides the deck.
4. **Silent failure (P3):** approved. Nothing is logged when the match check fails.
