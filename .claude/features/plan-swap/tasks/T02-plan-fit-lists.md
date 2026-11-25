# T02: Plan carries per-block fit lists and match roles

Feature: plan-swap
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: none
Covers: AT4, AT7, AT8, AT10, AT12 (server half); keeps AT19's no-plan cases

## Goal
`resultsPlan` also returns, per block, which matches fit it (ids only, worked out with that view's hours) and every match's role in results order, so the browser can offer swaps without ever seeing opening hours.

## Context to read first
- `CLAUDE.md` (Core rules, "Never `console.error`", comments rule: no spec/task IDs in source or tests)
- `src/lib/core/results-plan.ts` (the function to extend)
- `src/lib/core/planner.ts` (`fillBlocks`, `splitWindow`, `timedLine`, `untimedLine`, `blockLabel`)
- `src/lib/core/setup.ts` (`formatWindow`)
- `src/lib/core/results-plan.test.ts` (fixture helpers `place`, `curated`, `daily`, `ALL_DAY`, `H`, `R`, setups `night`, `nightNoDay`, `untimed`, `T`, and the `plan()` helper; reuse them)

## Design (copied from plan.md)
```ts
export type PlanBlock = { lead: string; start: number; fits: string[] };
type PlanBase = { blocks: PlanBlock[]; matches: { id: string; role: PlanRole }[]; rest: string[]; note: string };
export type ResultsPlan =
  | (PlanBase & { kind: "timed"; items: { line: string; id: string | null }[] })
  | (PlanBase & { kind: "untimed"; items: { line: string; id: string }[] });
```
- `matches`: the input matches in order as `{ id: m.id, role: m.role }`, built field by field. Never spread a `PlanMatch` (it carries `place` and `hours`).
- Timed: define one fit rule `fit(m, span) = verdict(m, span) !== "closed"` and use it both in the `fillBlocks` callback (behaviour unchanged) and for `blocks`. `blocks[b] = { lead: formatWindow(span.start % 1440, span.end % 1440), start: span.start, fits: matches.filter((m) => fit(m, span)).map((m) => m.id) }`, one per span, in `items` order.
- Untimed: one block per kept step, in step order: `{ lead: String(stepNumber), start: f.span.start, fits: matches.map((m) => m.id) }` (every match fits an untimed plan).
- Invariants: `blocks.length === items.length`; every placed id is in its block's `fits`; `items[i].line === \`${blocks[i].lead} · ${label}\``.
- Unchanged: inputs, `items`, `rest`, `note`, and every `null` case (no setup, no matches, all Free time).
- Nothing else is added to the output. Hours, verdicts, `place` flags and fetch time never appear in it.

## Files
- Modify: `src/lib/core/results-plan.ts`
- Modify: `src/lib/core/results-plan.test.ts` (add a `describe("plan fit lists", …)` block; existing tests stay unchanged and must still pass)

## Steps
1. Add the tests below to `results-plan.test.ts`; run `npx vitest run src/lib/core/results-plan.test.ts` and see them fail.
2. Extend the types and `resultsPlan` as designed. Keep `timedLine` / `untimedLine` producing `items[].line` as today.
3. Run the file's tests and `npm test`; `npm run check`.

## Tests
All in `src/lib/core/results-plan.test.ts`, new `describe("plan fit lists")`. Test names may not cite spec IDs in comments, but the names below may keep the AT label as the existing tests do.
- **"invariants"**: for each of these plans: `plan(night, [place("r","meal"), place("a","activity"), place("b","drinks"), place("c","treat"), place("m","activity", daily("10:00","23:00"))])`, `plan(dinner, [place("r","meal"), place("b","activity"), place("x","drinks")])`, `plan(untimed, [curated("x","drinks"), curated("w","activity"), curated("c","treat")])`, expect `p.blocks.length === p.items.length`; for every `i` with `p.items[i].id !== null`, `p.blocks[i].fits` contains it; `p.items[i].line.startsWith(p.blocks[i].lead + " · ")`; `p.matches` equals the input as `{id, role}` pairs in order.
- **"timed leads and starts"**: `plan(night, …)` above: `blocks.map(b => b.lead)` equals `["7 PM – 8:30 PM", "8:30 PM – 10 PM", "10 PM – 11:30 PM", "11:30 PM – 1 AM"]`, `blocks.map(b => b.start)` equals `[1140, 1230, 1320, 1410]`.
- **"plan-swap AT1 fixture"**: the `night` plan above (museum open 10 AM – 11 PM daily, others all day): `ids(p)` equals `["r","a","b","c"]`, `p.rest` equals `["m"]`, and `blocks[1].fits` equals `["r","a","b","c","m"]` while `blocks[2].fits` and `blocks[3].fits` equal `["r","a","b","c"]` (the museum is closed from 11 PM).
- **"untimed blocks"**: `plan(untimed, [curated("bar","drinks"), curated("bowl","activity"), curated("cafe","treat"), curated("arc","activity"), curated("mus","activity")])`: `lines(p)` equals `["1 · Something fun", "2 · Something fun", "3 · Drinks", "4 · Something fun"]`, `ids(p)` equals `["bowl","arc","bar","mus"]`, `p.rest` equals `["cafe"]`, `blocks.map(b=>b.lead)` equals `["1","2","3","4"]`, `blocks.map(b=>b.start)` equals `[1140, 1230, 1320, 1410]`, and every block's `fits` equals all five ids in input order.
- **"plan-swap AT4: curated cards fit every block"**: `plan(dinner, [curated("nr","meal"), curated("bowl","activity"), curated("sf","meal"), curated("cb","drinks")])`: `ids(p)` equals `["nr","bowl"]`, `rest` equals `["sf","cb"]`, both blocks' `fits` equal `["nr","bowl","sf","cb"]`.
- **"plan-swap AT7: fit lists follow the hours"**: setup `{ occasion: "date", time: { block: "custom", start: 1320, end: 1410 }, day: "2026-11-27" }` (one block, 10 PM – 11:30 PM); matches `place("b1","drinks", daily("18:00","23:30"))`, `place("b2","drinks", daily("18:00","23:00"))`, `place("b3","drinks", daily("22:00","02:00"))`, `place("b4","drinks", daily("22:30","02:00"))`: `blocks[0].fits` equals `["b1","b3"]`; `ids(p)` equals `["b1"]`; `rest` equals `["b2","b3","b4"]`.
- **"plan-swap AT8: unknown hours fit every block"**: (a) `plan(night, [place("r","meal"), place("u","activity", null)])`: every block's `fits` contains `"u"`. (b) `plan(nightNoDay, [place("r","meal"), place("m","activity", daily("10:00","18:00"))])`: every block's `fits` contains `"m"` (no stored day, so nothing is checked).
- **"plan-swap AT10: swipes don't change the fit lists"**: same construction as the existing `AT13` test (two groups of 5 from `computeGroupResults`, one unanimous, one with a pass per match) using `night` and hours fixtures `r` ALL_DAY, `a` `daily("10:00","23:00")`, `x` ALL_DAY: `pa.blocks` toEqual `pb.blocks`, `pa.matches` toEqual `pb.matches`, and `JSON.stringify(pa)` doesn't match `/everyone|unanimous|all of you|\d+ of \d+|liked|count/i`.
- **"plan-swap AT12: no hours in the plan"**: plan from the AT7 setup and from the `night` AT1 fixture: `Object.keys(p).sort()` equals `["blocks","items","kind","matches","note","rest"]`; every block's keys sorted equal `["fits","lead","start"]`; every `matches` entry's keys sorted equal `["id","role"]`; `JSON.stringify({ items: p.items, blocks: p.blocks, matches: p.matches, rest: p.rest })` doesn't match `/periods|truncated|hours|"open"|"close"|"place"|"day"|minute/i` (the note is excluded because its fixed copy says "Opening hours checked for …"; it must still equal `noteChecked("2026-11-27")` or `NOTE_GENERIC`).
- **"no plan cases unchanged"**: `resultsPlan({ setup: night, matches: [place("m","activity", daily("10:00","18:00"))], fetchedAt: T })` is `null`; `resultsPlan({ setup: null, matches: [place("r","meal")], fetchedAt: T })` is `null`; `resultsPlan({ setup: night, matches: [], fetchedAt: T })` is `null`.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/results-plan.test.ts` and `npm test` pass (all existing tests unchanged)
- [ ] One commit on the feature branch: `T02: Plan carries per-block fit lists and match roles`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any swap rule (T03) or UI (T04).
- Changing which plan is generated, the notes, field masks or `page.tsx`.

## Notes / blocked reason
No deviations. Only the two listed files changed. The new tests were written before the change; they fail without it because `blocks` and `matches` are absent.
