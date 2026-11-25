# T03: Core swap rules (`plan-swap.ts`)

Feature: plan-swap
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02
Covers: AT1, AT2, AT3, AT4, AT5, AT6, AT7, AT8, AT9, AT10, AT11, AT15, AT16, AT17, AT18, AT20 (rule halves)

## Goal
A pure, client-safe module holds every swap rule: what a block offers, what a swap does, the recomputed line, the announcement and the explanation copy. The UI (T04) only wires it.

## Context to read first
- `CLAUDE.md` (Core rules live in `src/lib/core/`; comments rule: no spec/task IDs in source or tests)
- `src/lib/core/results-plan.ts` after T02 (`ResultsPlan`, `PlanBlock`, `blocks`, `matches`)
- `src/lib/core/planner.ts` (`blockLabel`, `FREE_TIME`, `PlanRole`)
- `src/lib/core/group.ts` (`GroupKind` = `"solo" | "pair" | "group"`)
- `src/lib/core/results-plan.test.ts` (fixture helpers to copy: `hm`, `R`, `H`, `ALL_DAY`, `daily`, `place`, `curated`, `night`, `dinner`, `untimed`, `T`, `plan`, `lines`, `ids`)
- `src/lib/core/match-queue.ts` (an existing client reducer in core, for style)

## Design (copied from plan.md)
File `src/lib/core/plan-swap.ts`. Imports only `blockLabel`, `FREE_TIME`, `type PlanRole` from `./planner`, `type GroupKind` from `./group`, and `type ResultsPlan` from `./results-plan` (use `import type`). No Node, Zod, `server-only` or db imports; no `fetch`, `console`, `logEvent`.
```ts
export type SwapPick = string | null;            // null = Free time
export type SwapState = { placed: readonly (string | null)[]; open: number | null; said: string };
export type SwapAction = { type: "toggle"; block: number } | { type: "close" } | { type: "choose"; block: number; pick: SwapPick };
export const SWAP_IN = "Swap in:";
export const KEEP_THIS = "Keep this";
export const SWAP_HINT = "Swap";

export function initialSwap(plan: ResultsPlan): SwapState;
export function alsoMatches(plan: ResultsPlan, placed: readonly (string | null)[]): string[];
export function swapOptions(plan: ResultsPlan, placed: readonly (string | null)[], block: number): SwapPick[];
export function tileLine(plan: ResultsPlan, placed: readonly (string | null)[], block: number): string;
export function swapAnnouncement(plan: ResultsPlan, block: number, title: string): string;
export function anySwappable(plan: ResultsPlan, placed: readonly (string | null)[]): boolean;
export function swapReducer(plan: ResultsPlan, titles: Readonly<Record<string, string>>, s: SwapState, a: SwapAction): SwapState;
export function planExplanation(kind: GroupKind, swappable: boolean): string;
```
Rules:
- `initialSwap`: `placed = plan.items.map((i) => i.id)`, `open = null`, `said = ""`.
- `alsoMatches`: ids of `plan.matches` (results order) that aren't in `placed`.
- `swapOptions(plan, placed, b)`: `[]` when `b` isn't an index of `plan.blocks`. Otherwise every id of `alsoMatches(plan, placed)`, in that order, that is in `plan.blocks[b].fits` and, when its role is `"meal"`, only if no block other than `b` currently holds a meal match; then `null` (Free time) when `plan.kind === "timed"` and `placed[b] !== null`. Nothing else is ever returned.
- `tileLine`: `${plan.blocks[b].lead} · ${label}` with label `FREE_TIME` for `null`, else `blockLabel(roleOf(id), plan.blocks[b].start)` (role from `plan.matches`). For the initial state it equals `plan.items[b].line`.
- `swapAnnouncement`: timed `${lead} is now ${title}`; untimed `Step ${lead} is now ${title}`.
- `anySwappable`: some block has a non-empty `swapOptions`.
- `swapReducer` (returns the same object when nothing changes, a new one otherwise; never mutates):
  - `toggle b`: unchanged if `swapOptions(plan, s.placed, b)` is empty; else `open = s.open === b ? null : b`.
  - `close`: unchanged if `s.open === null`; else `open = null`.
  - `choose b pick`: unchanged unless `s.open === b` and `swapOptions(plan, s.placed, b).includes(pick)`; then `placed` = copy with `[b] = pick`, `open = null`, `said = swapAnnouncement(plan, b, pick === null ? FREE_TIME : (titles[pick] ?? ""))`.
- `planExplanation`: lead pair "Made from what you both said yes to.", group "Made from what your group said yes to.", solo "Made from what you liked."; `swappable` true → `${lead} Tap a block to swap it. Swaps are just on your screen.`; false → `${lead} Swaps are just on your screen.`

## Files
- Create: `src/lib/core/plan-swap.ts`
- Create: `src/lib/core/plan-swap.test.ts`

## Steps
1. Write `plan-swap.test.ts` with the cases below (copy the fixture helpers from `results-plan.test.ts`; build every plan with the real `resultsPlan`). Add a local `run(p, titles, actions)` helper that folds `swapReducer` from `initialSwap(p)`. See them fail.
2. Implement `plan-swap.ts`.
3. `npx vitest run src/lib/core/plan-swap.test.ts`, `npm test`, `npm run check`.

## Tests
File `src/lib/core/plan-swap.test.ts`. Titles used throughout: `{ r: "Luigi's", A: "Luigi's", B: "Bella", a: "Arcade Bar", b: "The Tap", x: "Night Owl", c: "Bean There", m: "City Museum", u: "Mystery Spot", cafe: "Coffee walk", bar: "Cocktail bar", bowl: "Bowling", arc: "Arcade", mus: "Museum", nr: "New restaurant", sf: "Street food", cb: "Cocktail bar", b1: "Bar One", b2: "Bar Two", b3: "Bar Three", b4: "Bar Four", nm: "Near miss" }`.

Fixtures (places are `ALL_DAY` unless stated; `night` = 7 PM – 1 AM with day 2026-11-27):
- **P1** = `plan(night, [place("r","meal"), place("a","activity"), place("b","drinks"), place("c","treat"), place("m","activity", daily("10:00","23:00"))])`: placed `["r","a","b","c"]`, rest `["m"]`.
- **P2** = `plan(night, [place("r","meal"), place("a","activity"), place("b","drinks"), place("m","activity", daily("10:00","23:30"))])`: placed `["r","a","b",null]`, rest `["m"]`.
- **P6** = `plan(night, [place("r","meal"), place("b","drinks"), place("c","treat"), place("m","activity", daily("10:00","23:00"))])`: placed `["r","m","b","c"]`, rest `[]`.
- **P7** = one block 10 PM – 11:30 PM (`{ block: "custom", start: 1320, end: 1410 }`, day 2026-11-27) with `b1` `daily("18:00","23:30")`, `b2` `daily("18:00","23:00")`, `b3` `daily("22:00","02:00")`, `b4` `daily("22:30","02:00")`, all drinks: placed `["b1"]`.
- **P8** = `plan(night, [place("r","meal"), place("a","activity"), place("b","drinks"), place("x","drinks"), place("u","activity", null)])`: placed `["r","a","b","x"]`, rest `["u"]`.
- **P9** = `plan(night, [place("A","meal"), place("B","meal"), place("a","activity"), place("b","drinks")])`: placed `["A","a","b",null]`, rest `["B"]`.
- **U5** = `plan(untimed, [curated("bar","drinks"), curated("bowl","activity"), curated("cafe","treat"), curated("arc","activity"), curated("mus","activity")])`: placed `["bowl","arc","bar","mus"]`, rest `["cafe"]`.
- **C4** = `plan(dinner, [curated("nr","meal"), curated("bowl","activity"), curated("sf","meal"), curated("cb","drinks")])`: placed `["nr","bowl"]`, rest `["sf","cb"]`.
- **N1** = `plan(night, [place("x","drinks")])`: placed `[null,null,"x",null]`.

Assert each fixture's placed/rest first (guards the fixtures). Cases:
- **"initial state matches the generated plan"**: for every fixture, `initialSwap(p).placed` equals `ids(p)`, `alsoMatches(p, placed)` equals `p.rest`, and `tileLine(p, placed, i)` equals `p.items[i].line` for every `i`.
- **"AT1: swap the arcade block for the museum"** (P1): `swapOptions(p, placed, 1)` equals `["m", null]`. After `toggle 1`, `choose 1 "m"`: `placed` equals `["r","m","b","c"]`, `open` null, `tileLine(…,1)` equals `"8:30 PM – 10 PM · Something fun"`, `alsoMatches` equals `["a"]`, `said` equals `"8:30 PM – 10 PM is now City Museum"`, and `[...placed.filter(Boolean), ...also].sort()` equals `["a","b","c","m","r"]` (each match once).
- **"AT2: placed matches aren't offered; label follows; Free time"**: P1 `swapOptions(p, placed, 2)` equals `[null]` (no `"c"`, no `"m"`). P2: `swapOptions(…,2)` equals `["m", null]`; `tileLine(…,2)` is `"10 PM – 11:30 PM · Drinks"`; after `toggle 2`, `choose 2 "m"` it's `"10 PM – 11:30 PM · Something fun"` and `alsoMatches` is `["b"]`; then `toggle 0`, `choose 0 null`: `tileLine(…,0)` is `"7 PM – 8:30 PM · Free time"`, `placed[0]` null, `alsoMatches` is `["r","b"]`, `said` is `"7 PM – 8:30 PM is now Free time"`.
- **"AT3: options don't depend on who is looking"**: two separate `plan()` calls with equal P1 inputs give equal `swapOptions` for every block; `swapOptions.length` is 3 and `swapReducer.length` is 4 (no viewer argument). Solo fixture `plan({ occasion: "solo", time: { block: "custom", start: 840, end: 1020 }, day: "2026-11-27" }, [place("mus","activity"), place("cafe","treat"), place("bowl","activity")])`: placed `["mus","bowl"]`, `swapOptions(…,0)` equals `["cafe", null]`.
- **"AT4: curated options"** (C4): block 0 `["sf","cb",null]`; block 1 `["cb",null]` (street food is a second meal).
- **"AT5: untimed step swap"** (U5): `lines` are `["1 · Something fun","2 · Something fun","3 · Drinks","4 · Something fun"]`; `swapOptions(…,2)` equals `["cafe"]` (no Free time). `toggle 2`, `choose 2 null` leaves the state unchanged (`toBe`). `choose 2 "cafe"`: `tileLine(…,2)` is `"3 · Coffee & sweets"`, `alsoMatches` is `["bar"]`, `said` is `"Step 3 is now Coffee walk"`.
- **"AT6: fill a Free time block"** (P6): `swapOptions(…,1)` equals `[null]`; after `toggle 1`, `choose 1 null`: `alsoMatches` `["m"]`, `swapOptions(…,1)` equals `["m"]` (no Free time on an empty block), `swapOptions(…,2)` and `(…,3)` equal `[null]` (the museum closes at 11 PM). `toggle 1`, `choose 1 "m"`: `tileLine(…,1)` is `"8:30 PM – 10 PM · Something fun"`.
- **"AT7: only open bars offered"** (P7): `swapOptions(…,0)` equals `["b3", null]`. After `toggle 0`, `choose 0 null`: `alsoMatches` is `["b1","b2","b3","b4"]`, `swapOptions(…,0)` equals `["b1","b3"]`.
- **"AT8: unknown hours fit every block"** (P8): for `i` in 0..3, `swapOptions(p, placed, i)` equals `["u", null]`.
- **"AT9: one meal"** (P9): block 1 `[null]`; block 3 `[]`; block 0 `["B", null]`. `toggle 0`, `choose 0 "B"`: `alsoMatches` `["A"]`; block 1 `[null]`; block 3 `[]`; block 0 `["A", null]`.
- **"AT10: identical options for unanimous and one-pass groups"**: as the existing `AT13` test in `results-plan.test.ts` (two groups of 5 via `computeGroupResults`, deck `["r","a","x"]`, roles meal/activity/drinks, `night`, hours `r` ALL_DAY, `a` `daily("10:00","23:00")`, `x` ALL_DAY): for every block `swapOptions(pa, …)` equals `swapOptions(pb, …)`, and the same action list (`toggle 1`, `choose 1 null`, `toggle 0`) gives equal states (generated placement for both is `["r","a","x",null]`). No option or `said` matches `/everyone|unanimous|\d+ of \d+|liked|count/i`.
- **"AT11: options are only matches"**: for P1, P7, P9, U5, C4, run every block's `toggle` then each offered `choose` (one level deep, from the initial state). Every non-null option ever returned is an id of `p.matches` and not in the current `placed`; `"nm"` (only in `titles`) is never offered.
- **"AT15: swapping back restores the plan"** (P1): `toggle 1`, `choose 1 "m"`, `toggle 1`, `choose 1 "a"`: `placed` equals `ids(p)`, `alsoMatches` equals `p.rest`, every `tileLine` equals `p.items[i].line`.
- **"AT16"**: `plan(untimed, [curated("x","drinks"), curated("w","activity"), curated("c","treat")])`: every block `[]`, `anySwappable` false, `toggle 0` returns the same object. `plan(night, [place("r","meal"), place("a","activity"), place("b","drinks"), place("x","drinks")])`: placed `["r","a","b","x"]`, every block `[null]`. N1: blocks 0, 1, 3 `[]`, block 2 `[null]`.
- **"AT17: everything Free time keeps the plan"** (N1): `toggle 2`, `choose 2 null`: `placed` all null, `alsoMatches` `["x"]`, every `tileLine` ends with `" · Free time"`, every block's options equal `["x"]`, `anySwappable` true; `p.note` is unchanged (same string as before).
- **"AT18: one open tile"** (P1): `toggle 0` → open 0; `toggle 1` → open 1; `toggle 1` → open null; `toggle 1`, `close` → open null with `placed` unchanged; `choose 0 "m"` while open is 1 → same object; `toggle 9` and `toggle -1` → same object; `close` when nothing is open → same object.
- **"AT20: explanation copy"**: the six `planExplanation` results equal exactly: pair/true "Made from what you both said yes to. Tap a block to swap it. Swaps are just on your screen."; group/true "Made from what your group said yes to. Tap a block to swap it. Swaps are just on your screen."; solo/true "Made from what you liked. Tap a block to swap it. Swaps are just on your screen."; and the three false variants without " Tap a block to swap it.". None of them, `SWAP_IN`, `KEEP_THIS`, `SWAP_HINT`, or any `said` from the cases above matches `/interest|profile|invitee|we'll change|update/i`.
- **"pure module"**: read `plan-swap.ts` with `readFileSync`: it has no `import` other than from `./planner`, `./group`, `./results-plan`; the `./results-plan` and `./group` imports are `import type`; it doesn't match `/fetch\(|console\.|logEvent|server-only|localStorage|sessionStorage|document\./`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/plan-swap.test.ts` and `npm test` pass
- [ ] One commit on the feature branch: `T03: Core swap rules (plan-swap.ts)`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any component or `results.tsx` change (T04).
- Moving a planned match to another block, reordering, a reset (spec *Out of scope*).
- Changing `resultsPlan` (T02) or `fillBlocks`.

## Notes / blocked reason
P7 fixture rest is ["b2","b3","b4"] (task listed only placed). Mutation check skipped; tests assert concrete expected lines and ids.
