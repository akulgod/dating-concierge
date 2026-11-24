# T03: Core: planner blocks, roles, passes, labels (`planner.ts`)

Feature: planner
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: none
Covers: AT6, AT7, AT10, AT11 (and the building blocks of AT1 to AT9, AT25, AT26, proven end to end in T09)

## Goal
Pure functions that turn a time window and an ordered list of `{ id, role }` into filled blocks and leftovers, following the spec's *Fixed rules*.

## Context to read first
- `CLAUDE.md` (`src/lib/core/`)
- `src/lib/core/setup.ts` (`windowMinutes`, `formatWindow`, `formatTime`, reused here)
- `src/lib/core/places.ts` (`PlaceKind`, `PLACE_KINDS`)
- `supabase/migrations/20261112085559_seed_activities.sql` (the 25 curated slugs)
- `.claude/features/planner/spec.md` R4, R5, R7, R9, R12, R13 and *Fixed rules* (all tables and worked examples)

## Design (copied from plan.md)
```ts
import { formatWindow, windowMinutes } from "./setup";
import type { PlaceKind } from "./places";

export type PlanRole = "meal" | "drinks" | "treat" | "activity";
export const CURATED_ROLES: Readonly<Record<string, PlanRole>> = {
  "new-restaurant": "meal", "street-food": "meal", "cooking-together": "meal",
  "cocktail-bar": "drinks", "coffee-walk": "treat", "dessert-run": "treat",
};
export const KIND_ROLES: Readonly<Record<PlaceKind, PlanRole>> = {
  restaurant: "meal", bar: "drinks", cafe: "treat",
  bowling_alley: "activity", arcade: "activity", escape_room: "activity", park: "activity", museum: "activity",
};
export function roleForSlug(slug: string): PlanRole;   // Object.hasOwn(CURATED_ROLES, slug) ? CURATED_ROLES[slug] : "activity"
export function roleForKind(kind: PlaceKind): PlanRole; // KIND_ROLES[kind]
export type Span = { start: number; end: number };     // minutes from midnight of the window's first day; start 0…1410; end > start, may exceed 1440
export const NOMINAL_EVENING = { start: 1140, end: 60 } as const;
export function blockCount(minutes: number): number;    // Math.min(4, Math.max(1, Math.floor(minutes / 90)))
export function splitWindow(start: number, end: number): Span[];
export function rolePreference(startMinute: number): readonly [PlanRole, PlanRole, PlanRole, PlanRole];
export function blockLabel(role: PlanRole, startMinute: number): string;
export const FREE_TIME = "Free time";
export const FREE_TIME_SUBLINE = "Nothing you matched fits here. Wander, rest or improvise.";
export type PlanItem = { id: string; role: PlanRole };
export type Fill = { span: Span; id: string | null; role: PlanRole | null };
export function fillBlocks(spans: readonly Span[], items: readonly PlanItem[], fits: (id: string, span: Span) => boolean): { fills: Fill[]; rest: string[] };
export function timedLine(span: Span, label: string): string;  // `${formatWindow(span.start % 1440, span.end % 1440)} · ${label}` (" · " = U+00B7 with spaces)
export function untimedLine(n: number, label: string): string; // `${n} · ${label}`
```
- **splitWindow:** `L = windowMinutes(start, end)`, `n = blockCount(L)`, `steps = L / 30`, `base = Math.floor(steps / n)`, `extra = steps % n`. Block i has length `(base + (i < extra ? 1 : 0)) * 30`, back to back from `start`; the last block ends at `start + L`.
- **rolePreference(m)**, with `c = m % 1440`:
  - `300 ≤ c < 690` → `["meal","treat","activity","drinks"]`
  - `690 ≤ c < 840` → `["meal","activity","treat","drinks"]`
  - `840 ≤ c < 1050` → `["activity","treat","meal","drinks"]`
  - `1050 ≤ c < 1260` → `["meal","activity","drinks","treat"]`
  - otherwise → `["drinks","activity","meal","treat"]`
- **blockLabel(role, m)**, with `c = m % 1440`:
  - meal: `300 ≤ c < 690` "Brunch"; `690 ≤ c < 1020` "Lunch"; `1020 ≤ c < 1350` "Dinner"; else "Late-night bite";
  - drinks: `c >= 1350 || c < 300` "Late-night drinks"; else "Drinks";
  - treat: "Coffee & sweets";
  - activity: "Something fun".
- **fillBlocks:** `fills` starts as one `{ span, id: null, role: null }` per span. `used = new Set<string>()`, `mealPlaced = false`. For `k` from 0 to 3, for each index `b` in span order with `fills[b].id === null`:
  1. `want = rolePreference(spans[b].start)[k]`;
  2. if `want === "meal" && mealPlaced`, skip;
  3. `pick = items.find((it) => !used.has(it.id) && it.role === want && fits(it.id, spans[b]))`;
  4. if found: set the fill, `used.add`, and `if (want === "meal") mealPlaced = true`.

  `rest = items.filter((it) => !used.has(it.id)).map((it) => it.id)`.
- No other inputs: no counts, likes, swipes, participants or rounds (R6).

## Files
- Create: `src/lib/core/planner.ts`, `src/lib/core/planner.test.ts`

## Steps
1. Write `planner.test.ts` (below), run it, see it fail.
2. Implement `planner.ts`.
3. `npx vitest run src/lib/core/planner.test.ts`, then `npm run check`.

## Tests
`src/lib/core/planner.test.ts`. The helper `all = () => true`. Items are written as `[id, role]` pairs mapped to `PlanItem`.
- **"roles"**: `roleForSlug` gives "meal" for `new-restaurant`, `street-food` and `cooking-together`; "drinks" for `cocktail-bar`; "treat" for `coffee-walk` and `dessert-run`. It gives "activity" for `bowling`, `museum`, `karaoke`, `not-a-slug` and `__proto__` / `constructor` (no prototype leak). `roleForKind`: restaurant meal, bar drinks, cafe treat; bowling_alley, arcade, escape_room, park and museum activity; `PLACE_KINDS.every(k => KIND_ROLES[k])` is defined.
- **"AT11: unlisted activity is activity"**: every slug in the seed list other than the 6 named has role "activity". Hard-code the 19 slugs from the seed migration: bowling, movie-night-out, picnic, arcade, museum, climbing, live-music, hike, board-game-cafe, mini-golf, comedy-show, farmers-market, escape-room, theatre, cycling, stargazing, spa-day, karaoke, workshop.
- **"AT6: block count"**: `blockCount` of 60, 150, 180, 240, 270, 330, 360 and 720 → 1, 1, 2, 2, 3, 3, 4, 4. Also `splitWindow(1140, 1200).length === 1` (60 min), `splitWindow(1140, 1290).length === 1` (150), `splitWindow(420, 1140).length === 4` (720).
- **"AT7: split"**:
  - `splitWindow(1080, 1380)` (6 PM–11 PM) → `[{1080,1200},{1200,1290},{1290,1380}]`;
  - `splitWindow(1260, 180)` (9 PM–3 AM) → `[{1260,1350},{1350,1440},{1440,1530},{1530,1620}]`;
  - `splitWindow(1140, 60)` → starts 1140, 1230, 1320, 1410, last end 1500;
  - `splitWindow(1140, 1320)` → `[{1140,1230},{1230,1320}]`;
  - `splitWindow(660, 840)` → `[{660,750},{750,840}]`.
  - Every split's blocks are back to back, each length is a multiple of 30, lengths differ by at most 30, and the longer ones come first. Check this for every valid window in the 30-minute grid: all 48 starts × lengths 60…720.
- **"lines"**: `timedLine({start:1140,end:1230},"Dinner") === "7 PM – 8:30 PM · Dinner"`; `timedLine({start:1410,end:1500},"Late-night drinks") === "11:30 PM – 1 AM · Late-night drinks"`; `timedLine({start:1440,end:1530},"Something fun") === "12 AM – 1:30 AM · Something fun"`; `untimedLine(1,"Dinner") === "1 · Dinner"`.
- **"AT10: pass order"**, each a single span of 90 minutes starting at the given minute, with `fits = all`:
  - items cafe(treat) then restaurant(meal): at 660 the fill is the restaurant and `blockLabel("meal",660) === "Brunch"`; at 690 the restaurant, "Lunch";
  - restaurant, bowling(activity): at 810 (13:30) the restaurant; at 840 (14:00) the bowling;
  - bowling, restaurant: at 1020 (17:00) the bowling; at 1050 (17:30) the restaurant, `blockLabel("meal",1050) === "Dinner"`;
  - arcade(activity), bar(drinks): at 1230 (20:30) the arcade; at 1260 (21:00) the bar, `blockLabel("drinks",1260) === "Drinks"`;
  - `blockLabel("drinks",1320) === "Drinks"`, `blockLabel("drinks",1350) === "Late-night drinks"`, `blockLabel("meal",1320) === "Dinner"`, `blockLabel("meal",1350) === "Late-night bite"`;
  - a restaurant alone in a span at 1320 is placed (pass 3 accepts meal) with label "Dinner".
- **"label edges"**: meal at 299 → "Late-night bite", 300 "Brunch", 689 "Brunch", 1019 "Lunch", 1349 "Dinner", 1440 + 60 → "Late-night bite" (uses `% 1440`); drinks at 299 "Late-night drinks", 300 "Drinks".
- **"AT11: earlier match wins"**: spans `[{1140,1230}]`, items `[r1 meal, r2 meal]` → fill r1, rest `["r2"]`.
- **"at most one meal"**: `splitWindow(1140,60)`, items `[r1 meal, r2 meal]` → only 1140 is filled (r1), and rest is `["r2"]` (pass 3 would offer meal at 22:00 and pass 3/4 at 23:30; the rule stops it).
- **"worked example: Night out"**: `splitWindow(1140,60)`, items restaurant, arcade, bar1, bar2 → fills `[restaurant, arcade, bar1, bar2]`, rest `[]`.
- **"worked example: only a bar"**: same spans, `[bar]` → fills `[null, null, bar, null]`.
- **"fits is respected"**: spans `splitWindow(1140,60)`, items `[restaurant, museum, bar]`, `fits = (id) => id !== "museum"` → `[restaurant, null, bar, null]`, rest `["museum"]`.
- **"fits gets the block span"**: record `fits` calls; every call's span is one of `spans` (same object values).
- **"untimed example"**: `splitWindow(1140,60)` with `[bar, bowling, cafe]`, all fit → fills `[bowling, cafe, bar, null]`.
- **"R6: no swipe inputs"**: read `planner.ts` as text and expect no match for `/\blikes?\b|liked|swipe|participant|\bcounts?\b|\brounds?\b|interest|auth/i` (`blockCount` doesn't trip `\bcounts?\b`). If another identifier trips it, rename the identifier; don't weaken the regex.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/planner.test.ts` passes; `npm test` passes
- [ ] One commit on the feature branch: `T03: Core: planner blocks, roles, passes, labels (planner.ts)`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Opening hours (T04), composing the results plan and notes (T09), UI (T11).

## Notes / blocked reason
