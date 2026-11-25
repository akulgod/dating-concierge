# Plan swap: implementation plan

Spec: ./spec.md (must be `Status: approved`)
Status: building <!-- draft → approved (user only) → building → done -->

## Design summary
Everything stays inside the results page that already loads. The server (`resultsPlan` in `src/lib/core/results-plan.ts`) gains two plain fields on the plan it already returns: `blocks` (per block: the time or step lead, the block's start minute and the ids of the matches that fit it, worked out with that view's hours) and `matches` (every match's id and role, in results order). No hours, periods or verdicts are ever in it. A new pure, client-safe module `src/lib/core/plan-swap.ts` holds every swap rule: the options for a block (unplaced matches that fit, meal rule, Free time), the recomputed line, the announcement, the explanation copy and a reducer. A new client component `src/app/s/[code]/views/swappable-plan.tsx` replaces the server-only `plan-section.tsx` and the "Also a match" list. It gets the plan, the group kind, one server-rendered row per match (`ReactNode`, rendered once by `ResultsView`) and each match's title. It keeps the placement in `useReducer` state and moves the already-rendered rows between the plan and "Also a match". It makes no request, has no router, storage or logging, and renders exactly today's static plan until hydration, so R16 holds. Before any of that, T01 checks V2 (moving a server-rendered row between parents in the browser makes no request) and makes `PlacePhoto` remember failed row photos, so a remounted row never retries.

## Data model
None. No migration, no table, no column, no stored swap.

## Access control
| Resource | anonymous / visitor | participant (own screen) | other participant | admin | enforced by |
|----------|---------------------|--------------------------|-------------------|-------|-------------|
| Plan with `blocks` / `matches` | never (no results view) | read, on results only, in the page payload | never sees your swaps | n/a | `resolveView` via `loadSessionView` (unchanged); `resultsPlan` is only called in the `results` case of `page.tsx` |
| A swap | n/a | in-tab React state only | never | n/a | no request path exists: `swappable-plan.tsx` imports no action, router, fetch, storage or logging (source test) |

No new endpoint, action, Route Handler or DB function. Server access rules are unchanged.

## Server logic
No new endpoint. One pure change on the server side.

**`resultsPlan` (`src/lib/core/results-plan.ts`)**: same signature and inputs. Output types become:
```ts
export type PlanBlock = { lead: string; start: number; fits: string[] };
type PlanBase = { blocks: PlanBlock[]; matches: { id: string; role: PlanRole }[]; rest: string[]; note: string };
export type ResultsPlan =
  | (PlanBase & { kind: "timed"; items: { line: string; id: string | null }[] })
  | (PlanBase & { kind: "untimed"; items: { line: string; id: string }[] });
```
- `matches`: the input matches in order as `{ id: m.id, role: m.role }`, built field by field (never a spread, so `place` and `hours` can't leak).
- Timed: one fit rule, `fit(m, span) = verdict(m, span) !== "closed"`, used both by `fillBlocks` (as today) and by `blocks`: `blocks[b] = { lead: formatWindow(span.start % 1440, span.end % 1440), start: span.start, fits: matches.filter((m) => fit(m, span)).map((m) => m.id) }`, one per span, same order as `items`.
- Untimed: one block per kept step, in step order: `{ lead: String(stepNumber), start: f.span.start, fits: all match ids in results order }`.
- Invariants: `blocks.length === items.length`; every placed id is in its block's `fits`; `items[i].line === \`${blocks[i].lead} · ${label}\``.
- Null cases (no setup, no match, all Free time) are unchanged.

`page.tsx` is unchanged: it already passes `plan` to `ResultsView` and keeps hours in its own branch.

## Integrations
None. No new OpenAI or Google request, no new field mask. Opening hours stay in server memory for one response (planner rules). The only new use is the per-block `fits` lists, which carry ids only (V1, accepted risk).

## Core rules: `src/lib/core/plan-swap.ts` (client-safe, pure)
Imports only `blockLabel`, `FREE_TIME` and `type PlanRole` from `./planner`, `type GroupKind` from `./group` and `type ResultsPlan` from `./results-plan` (type-only). No Node, Zod, server-only or db imports.
```ts
export type SwapPick = string | null;            // null = Free time
export type SwapState = { placed: readonly (string | null)[]; open: number | null; said: string };
export type SwapAction = { type: "toggle"; block: number } | { type: "close" } | { type: "choose"; block: number; pick: SwapPick };
export const SWAP_IN = "Swap in:";
export const KEEP_THIS = "Keep this";
export const SWAP_HINT = "Swap";

export function initialSwap(plan: ResultsPlan): SwapState;                     // placed = plan.items ids, open null, said ""
export function alsoMatches(plan: ResultsPlan, placed: readonly (string | null)[]): string[];  // plan.matches ids not in placed, results order
export function swapOptions(plan: ResultsPlan, placed: readonly (string | null)[], block: number): SwapPick[];
export function tileLine(plan: ResultsPlan, placed: readonly (string | null)[], block: number): string;
export function swapAnnouncement(plan: ResultsPlan, block: number, title: string): string;
export function anySwappable(plan: ResultsPlan, placed: readonly (string | null)[]): boolean;
export function swapReducer(plan: ResultsPlan, titles: Readonly<Record<string, string>>, s: SwapState, a: SwapAction): SwapState;
export function planExplanation(kind: GroupKind, swappable: boolean): string;
```
Rules:
- `swapOptions(plan, placed, b)`: `[]` if `b` is out of range. Otherwise every id of `alsoMatches(plan, placed)` (results order) that is in `plan.blocks[b].fits` and, when its role is `meal`, only if no block other than `b` holds a meal; then `null` when `plan.kind === "timed"` and `placed[b] !== null`.
- `tileLine`: `${lead} · ${label}`, where label = `FREE_TIME` for `null`, else `blockLabel(roleOf(id), plan.blocks[b].start)`. For the generated state it equals `plan.items[b].line`.
- `swapAnnouncement`: timed `${lead} is now ${title}`; untimed `Step ${lead} is now ${title}` (decision D-S4). `title` is `"Free time"` for a Free time pick.
- `swapReducer`:
  - `toggle b`: unchanged if `swapOptions(b)` is empty; else `open = open === b ? null : b`.
  - `close`: `open = null` (same object if already null).
  - `choose b pick`: unchanged unless `open === b` and `pick` is in `swapOptions(b)` (compare with `includes`); then `placed[b] = pick` (new array), `open = null`, `said = swapAnnouncement(plan, b, pick === null ? FREE_TIME : titles[pick] ?? "")`.
- `planExplanation`: lead pair "Made from what you both said yes to.", group "Made from what your group said yes to.", solo "Made from what you liked."; `swappable` → `${lead} Tap a block to swap it. Swaps are just on your screen.`, else `${lead} Swaps are just on your screen.`

## UI
**`src/app/s/[code]/views/swappable-plan.tsx`** (`"use client"`), replacing `plan-section.tsx` (deleted) and the "Also a match" block in `results.tsx`.
- Props: `{ plan: ResultsPlan; kind: GroupKind; rows: Readonly<Record<string, ReactNode>>; titles: Readonly<Record<string, string>> }`. Nothing else: no near-misses, counts, participant or creator flag.
- `const ready = useSyncExternalStore(subscribeNever, () => true, () => false)` (same pattern as `nudge-button.tsx`). Before hydration, and without JS, `ready` is false: no tile is a button, no option or sr-only text renders, and the explanation uses `swappable = false`. The HTML then matches today's plan plus the explanation line (R16).
- `useReducer((s, a) => swapReducer(plan, titles, s, a), plan, initialSwap)`.
- Layout, in order (same classes as today's `plan-section.tsx` and `results.tsx`):
  1. `<section aria-labelledby="plan-heading" className="flex w-full flex-col gap-3 text-left">`, `<h2 id="plan-heading" tabIndex={-1} className="text-row-title text-ink">Your plan</h2>`;
  2. explanation `<p className="text-body-sm text-ink-muted">{planExplanation(kind, ready && anySwappable(plan, state.placed))}</p>`;
  3. `<ol className="flex w-full flex-col gap-4">`, one `<li key={b} className="flex flex-col gap-2">` per block:
     - `opts = ready ? swapOptions(plan, state.placed, b) : []`; `line = tileLine(...)`; `id = state.placed[b]`;
     - `opts.length > 0`: `<button type="button" ref={...} aria-expanded={state.open === b} aria-controls={\`swap-${b}\`}` with class `flex w-full items-center justify-between gap-3 text-left text-body-sm text-ink`, containing `<span>{line}</span>`, then (only when `id !== null`) `<span className="sr-only">, {titles[id]}.</span>`, then `<span className="text-ink-muted">{SWAP_HINT}</span>`. Click toggles; Escape (keydown) closes.
     - otherwise `<p className="text-body-sm text-ink">{line}</p>` (today's markup);
     - the row: `id === null ? <p className="text-body-sm text-ink-muted">{FREE_TIME_SUBLINE}</p> : rows[id]`;
     - when `state.open === b`: `<div id={\`swap-${b}\`} className="flex flex-col gap-2">` with `<p id={\`swap-${b}-label\`} className="text-body-sm text-ink-muted">{SWAP_IN}</p>` and `<ul aria-labelledby={\`swap-${b}-label\`} className="flex flex-col gap-2">`: one `<li>` per option with `<SecondaryButton type="button">` named by the title (or `FREE_TIME`), then a last `<li>` with `KEEP_THIS`. Escape on the list closes. Choose → `choose`; Keep this → `close`. After choose, close or Escape, focus goes to that tile's button (or the heading if it is no longer a button), in a `useEffect` driven by a `focusAfter` ref.
  4. the note `<p className="text-body-sm text-ink-muted">{plan.note}</p>`;
  5. `<p role="status" aria-live="polite" className="sr-only">{state.said}</p>`;
  6. after the section, when `alsoMatches(...)` is non-empty: `<h2 className="w-full text-left text-row-title text-ink">Also a match</h2>` and `<ul className="flex w-full flex-col gap-3">` with `<li key={id}>{rows[id]}</li>` per id.
  The plan stays rendered whatever the state, so swaps leaving every block as Free time keep the plan (R8, A4).
- **`results.tsx`** (plan branch only): build `rows` for every match once: places `Object.fromEntries(places.matches.map((v) => [v.id, <PlaceRow view={v} photos={true} as="div" />]))`, curated `… matches.map((a) => [a.id, <ActivityRow a={a} as="div" />])`; `titles`: places `v.status === "ok" ? v.name : v.label`, curated `a.title`. Render `<SwappablePlan plan={plan} kind={kind} rows={rows} titles={titles} />` in place of `<PlanSection …/>` and the "Also a match" fragment. Remove `restPlaces`, `restActivities`, `plannedRows`. The no-plan and near-miss branches are untouched.
- Rows wrapped in `<li>` look identical to today's `PlaceRows` / `ActivityRows` items (the row keeps its classes on the inner `div`).
- No design-snapshot change; only tokens and `SecondaryButton` (D4, A2).

## Privacy enforcement
1. **No personal data:** nothing stored or collected; swaps are React state only.
2. **Individual swipes:** options come only from `plan.matches` (built from the results' matches) minus the placed ones; `swapOptions` can't return anything else (unit test), and `SwappablePlan` gets no near-misses (source test). No counts reach the client component.
3. **Results only after everyone finishes:** `SwappablePlan` is rendered only from the results view's plan branch (walk source test).
4. **Links / size:** unchanged.
5. **Retention / Google hours:** `resultsPlan` output carries ids, roles, leads and start minutes only (serialisation test); hours stay in `page.tsx`'s branch (existing test). The accepted §3.2.3(c) risk is extended to the fit lists (V1, recorded in CLAUDE.md by T05).
6. **Server-only data:** no request at all on a swap (source test + manual network check).
7. **Analytics:** no event, prop or URL change; no new `logEvent` name (source test).

## Ops & config
None. No dependency, env var, job, migration, quota or dashboard step. Deploy: merge.

## Decisions & risks
- **D-S1 Fit lists travel with the plan**, computed on the server with the same fit rule `fillBlocks` uses, because the browser must not see hours (R15) and the options must match the planner exactly (R4).
- **D-S2 Rows are rendered once on the server and moved on the client** (remount on move). Moving keeps everything in the payload: no details or card-route fetch, no server render. The remaining risk is the browser re-requesting a photo when an `<img>` is re-created; the HTML image rules reuse an image already loaded by the same document even when it isn't cacheable, which T01 checks (V2). A failed row photo is remembered by `PlacePhoto` (T01), so it never retries on a move.
- **V2 fallback (if T01 sees a photo re-requested):** F1: `PlacePhoto` (row size only) keeps each loaded `<img>` element in a module-level map by `src` and re-attaches that same element when it remounts, so no new image request is possible. It's confined to `place-photo.tsx` and would become its own task before T04. If F1 proves unworkable, the spec goes back (question 1).
- **D-S3 Hydration gate** via `useSyncExternalStore` rather than a `useEffect` flag: no hydration mismatch, no set-state-in-effect lint, and the static HTML is today's plan (R16).
- **D-S4 Copy details the spec leaves open:** untimed announcement "Step 3 is now Coffee & sweets…" (the spec's example is timed only); the tile shows a muted "Swap" hint (question 2); the options sit under the tile's row; before hydration the explanation drops "Tap a block to swap it."
- **D-S5 `plan-section.tsx` is deleted** and its source tests are retargeted at `swappable-plan.tsx` (listed exactly in T04), rather than keeping two plan renderers.
- **Risk:** a moved row's `PlacePhoto` and `GoogleLink` remount; any in-component state other than the failed photo is lost. There is none today.

## Spec problems (for the product-manager; no design impact)
Three ATs give a starting state that the planner's rules can't produce. The tests in T02/T03 use the corrected fixtures below, which keep each AT's intent.
1. **AT1:** with all five matches open all evening, pass 2 puts the museum (activity) at 11:30, not the cafe. Fix: "the museum is open 10 AM – 11 PM" (it then fits 8:30 but not 10:00 or 11:30, and the cafe takes 11:30 in pass 4).
2. **AT5:** with bowling, cafe, bar and arcade on an untimed plan, all four are placed (an untimed plan has 4 steps and every role is in every step's preference list). Fix: matches bar, bowling, cafe, arcade, museum give "1 Something fun (bowling), 2 Something fun (arcade), 3 Drinks (bar), 4 Something fun (museum)" with the cafe under "Also a match"; step 3 then offers the cafe and "Keep this", and picking it reads "3 · Coffee & sweets".
3. **AT6 (and AT7's Given):** a generated Free time block never has a fitting, non-meal "Also a match" match, because the passes would have placed it there. Fix: reach the state by a swap first (e.g. plan 7 Dinner, 8:30 Something fun (museum), 10 Drinks, 11:30 Coffee & sweets; set 8:30 to Free time; then tap 8:30). AT7: set the block to Free time first, then all four bars are under "Also a match".

## Acceptance test mapping
Unit tests: `src/lib/core/results-plan.test.ts` (T02), `src/lib/core/plan-swap.test.ts` (T03). Source tests: `src/app/s/[code]/views/plan-copy.test.ts` (updated) and `src/app/s/[code]/views/plan-swap-ui.test.ts` (T04), `src/app/s/[code]/views/place-photo.test.ts` (T01). Manual checks M1–M10 are listed in T04 and go in the PR.

| AT | Task | Test type | Test location / manual steps |
|----|------|-----------|------------------------------|
| AT1 | T03, T04 | unit + manual | plan-swap.test.ts "AT1: swap the arcade block for the museum"; M1 |
| AT2 | T03 | unit | plan-swap.test.ts "AT2: placed matches aren't offered; label follows; Free time" |
| AT3 | T03, T04 | unit + source + manual | plan-swap.test.ts "AT3: options don't depend on who is looking"; plan-swap-ui.test.ts "AT3: no participant prop"; M2 |
| AT4 | T02, T03 | unit | results-plan.test.ts "plan-swap AT4: curated cards fit every block"; plan-swap.test.ts "AT4: curated options" |
| AT5 | T03 | unit | plan-swap.test.ts "AT5: untimed step swap" (corrected fixture, spec problem 2) |
| AT6 | T03 | unit | plan-swap.test.ts "AT6: fill a Free time block" (reached by a swap, spec problem 3) |
| AT7 | T02, T03 | unit | results-plan.test.ts "plan-swap AT7: fit lists follow the hours"; plan-swap.test.ts "AT7: only open bars offered" |
| AT8 | T02, T03, T04 | unit + manual | results-plan.test.ts "plan-swap AT8: unknown hours fit every block"; plan-swap.test.ts "AT8"; M3 |
| AT9 | T03 | unit | plan-swap.test.ts "AT9: one meal" |
| AT10 | T02, T03 | unit | results-plan.test.ts "plan-swap AT10"; plan-swap.test.ts "AT10: identical options for unanimous and one-pass groups" |
| AT11 | T03, T04 | unit + source | plan-swap.test.ts "AT11: options are only matches"; plan-swap-ui.test.ts "AT11: built from the match list only" |
| AT12 | T02, T04 | unit + manual | results-plan.test.ts "plan-swap AT12: no hours in the plan"; M4 |
| AT13 | T04 | manual | M5 |
| AT14 | T04 | source + manual | plan-swap-ui.test.ts "AT14: no requests, storage or logging"; M6 (also re-checks V2 in Safari and Firefox) |
| AT15 | T03 | unit | plan-swap.test.ts "AT15: swapping back restores the plan" |
| AT16 | T03, T04 | unit + source | plan-swap.test.ts "AT16"; plan-swap-ui.test.ts "AT16: no button without options" |
| AT17 | T03, T04 | unit + source | plan-swap.test.ts "AT17: everything Free time keeps the plan"; plan-swap-ui.test.ts "AT17: plan always rendered" |
| AT18 | T03, T04 | unit + manual | plan-swap.test.ts "AT18: one open tile"; M7 |
| AT19 | T02, T04 | unit + source + manual | existing results-plan.test.ts AT12/AT27/AT28 and plan-copy.test.ts "AT28" / "AT29/AT30" (retargeted); M8 |
| AT20 | T03, T04 | unit + source | plan-swap.test.ts "AT20: explanation copy"; plan-swap-ui.test.ts "AT20: no promise words" |
| AT21 | T04 | source + manual | plan-swap-ui.test.ts "AT21: hydration gate"; M9 |
| AT22 | T04 | source + manual | plan-swap-ui.test.ts "AT22: accessibility wiring"; existing design-system-scan and client-handlers tests; M10 |
| AT23 | T04 | manual + existing tests | M11 |
| V2 | T01 | manual-scripted check | T01 steps (headless Chromium harness, not committed); M6 re-checks Safari and Firefox |

## Tasks
| ID | Title | Model | Depends on | Parallel group | Status |
|----|-------|-------|------------|----------------|--------|
| T01 | V2 check: moved rows make no request; remember failed row photos | opus | none | A | todo |
| T02 | Plan carries per-block fit lists and match roles | sonnet | none | A | todo |
| T03 | Core swap rules (`plan-swap.ts`) | sonnet | T02 | B | todo |
| T04 | Swappable plan on the results screen | sonnet | T01, T03 | C | todo |
| T05 | Docs: CLAUDE.md, accepted risk, planner spec history | sonnet | T04 | D | todo |

T01 and T02 touch different files and can run in parallel (separate worktrees). T03 needs T02's types. T04 needs both T01's verdict and T03. If T01 ends `blocked` (no browser in the VM, or a re-request seen), T02 and T03 still go ahead; T04 waits.

## Questions for the user
Answered by the user on 2026-11-25: 1a (fallback F1 if a photo is re-requested) and 2a (keep the "Swap" hint).

1. If T01 finds a photo is re-requested when a row moves, what then?
   - a) **(Recommended)** Fallback F1: `PlacePhoto` re-attaches the image element it already loaded, as an extra task before T04. No spec change.
   - b) Send the spec back: a moved row shows its emoji tile until reload.
2. Tappable tiles carry a small muted "Swap" word at the right of the time line. Keep it?
   - a) **(Recommended)** Yes: it makes the tile look tappable, and screen readers hear it last.
   - b) No visible hint: the explanation line alone says "Tap a block to swap it."
