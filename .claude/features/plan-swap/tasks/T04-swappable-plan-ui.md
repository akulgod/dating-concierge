# T04: Swappable plan on the results screen

Feature: plan-swap
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01 (must be `done`, i.e. V2 passed), T03
Covers: AT1, AT3, AT8, AT11, AT12, AT13, AT14, AT16, AT17, AT18, AT19, AT20, AT21, AT22, AT23 (UI halves and manual checks M1–M11)

## Goal
On results with a plan, each block with options is a button that opens an inline "Swap in:" list. Picking an option moves the already-rendered rows between the plan and "Also a match" in that tab only, with no request of any kind. Without JavaScript the plan looks as it does today.

## Context to read first
- `CLAUDE.md` (Design system: tokens only, `SecondaryButton`, focus rule, no `className` prop; Next 16 gotchas: "A module that sets an `on*={…}` prop must be `"use client"`", "Guard rapid client input with refs"; comments rule: no spec/task IDs)
- `src/lib/core/plan-swap.ts` (T03: every rule; components only wire it)
- `src/lib/core/results-plan.ts` (`ResultsPlan` with `blocks`, `matches`)
- `src/app/s/[code]/views/results.tsx` and `src/app/s/[code]/views/plan-section.tsx` (today's markup and classes to keep)
- `src/app/s/[code]/views/ui.tsx` (`SecondaryButton`)
- `src/app/s/[code]/views/nudge-button.tsx` (`useSyncExternalStore` pattern)
- `src/app/s/[code]/views/plan-copy.test.ts` (existing source tests to retarget)
- `src/app/design-system-scan.test.ts`, `src/app/client-handlers.test.ts`
- T01's *Notes* (V2 result)

## Design (copied from plan.md)
**`src/app/s/[code]/views/swappable-plan.tsx`** (`"use client"`), replacing `plan-section.tsx` (delete it) and the "Also a match" block in `results.tsx`.
- `export function SwappablePlan({ plan, kind, rows, titles }: { plan: ResultsPlan; kind: GroupKind; rows: Readonly<Record<string, ReactNode>>; titles: Readonly<Record<string, string>> })`. No other props.
- Module-level `const subscribeNever = () => () => {};` and in the component `const ready = useSyncExternalStore(subscribeNever, () => true, () => false);`. Before hydration and without JS `ready` is false: no tile is a button, no options or sr-only text render, and the explanation uses `swappable = false`.
- `const [state, dispatch] = useReducer((s: SwapState, a: SwapAction) => swapReducer(plan, titles, s, a), plan, initialSwap);`
- Refs: `tileRefs = useRef<(HTMLButtonElement | null)[]>([])`, `headingRef`, `focusAfter = useRef<number | null>(null)`. A `useEffect` on `state` focuses `tileRefs.current[b] ?? headingRef.current` for `b = focusAfter.current`, then resets it. Set `focusAfter.current = b` before dispatching `choose` or `close` (Keep this, Escape).
- Layout, in order (keep today's classes):
  1. `<section aria-labelledby="plan-heading" className="flex w-full flex-col gap-3 text-left">`, `<h2 id="plan-heading" ref={headingRef} tabIndex={-1} className="text-row-title text-ink">Your plan</h2>`;
  2. `<p className="text-body-sm text-ink-muted">{planExplanation(kind, ready && anySwappable(plan, state.placed))}</p>`;
  3. `<ol className="flex w-full flex-col gap-4">{plan.blocks.map((_, b) => …)}</ol>`, each `<li key={b} className="flex flex-col gap-2">`:
     - `const id = state.placed[b]; const line = tileLine(plan, state.placed, b); const opts = ready ? swapOptions(plan, state.placed, b) : [];`
     - `opts.length > 0 ?` `<button type="button" ref={(el) => { tileRefs.current[b] = el; }} aria-expanded={state.open === b} aria-controls={\`swap-${b}\`} onClick={() => dispatch({ type: "toggle", block: b })} onKeyDown={Escape closes} className="flex w-full items-center justify-between gap-3 text-left text-body-sm text-ink">` containing `<span>{line}</span>`, then only when `id !== null` `<span className="sr-only">, {titles[id]}.</span>`, then `<span className="text-ink-muted">{SWAP_HINT}</span>` : `<p className="text-body-sm text-ink">{line}</p>`;
     - `{id === null ? <p className="text-body-sm text-ink-muted">{FREE_TIME_SUBLINE}</p> : rows[id]}`;
     - when `state.open === b`: `<div id={\`swap-${b}\`} className="flex flex-col gap-2" onKeyDown={Escape closes}>` with `<p id={\`swap-${b}-label\`} className="text-body-sm text-ink-muted">{SWAP_IN}</p>` and `<ul aria-labelledby={\`swap-${b}-label\`} className="flex flex-col gap-2">`: per option `<li key={pick ?? "free"}><SecondaryButton type="button" onClick={choose}>{pick === null ? FREE_TIME : titles[pick]}</SecondaryButton></li>`, then `<li><SecondaryButton type="button" onClick={close}>{KEEP_THIS}</SecondaryButton></li>`.
  4. `<p className="text-body-sm text-ink-muted">{plan.note}</p>`;
  5. `<p role="status" aria-live="polite" className="sr-only">{state.said}</p>`;
  6. after `</section>`: `const also = alsoMatches(plan, state.placed);` and `{also.length > 0 && (<><h2 className="w-full text-left text-row-title text-ink">Also a match</h2><ul className="flex w-full flex-col gap-3">{also.map((id) => <li key={id}>{rows[id]}</li>)}</ul></>)}`. Return both in a fragment.
  The component never returns `null` and always renders the `<ol>`, so a plan swapped to all Free time stays (A4).
- **`results.tsx`**, plan branch only:
  - `rows`: places `Object.fromEntries(places.matches.map((v) => [v.id, <PlaceRow view={v} photos={true} as="div" />]))`; curated `Object.fromEntries(matches.map((a) => [a.id, <ActivityRow a={a} as="div" />]))`.
  - `titles`: places `Object.fromEntries(places.matches.map((v) => [v.id, v.status === "ok" ? v.name : v.label]))`; curated `Object.fromEntries(matches.map((a) => [a.id, a.title]))`.
  - `{plan ? <SwappablePlan plan={plan} kind={kind} rows={rows} titles={titles} /> : places ? <PlaceRows … /> : <ActivityRows … />}`; remove `PlanSection`, `plannedRows`, `restPlaces`, `restActivities`, the `rest` set and the inline "Also a match" fragment. No-plan, near-miss and nudge code is unchanged.
- Words to avoid anywhere in `swappable-plan.tsx` (existing tests scan it): `hours`, `periods`, `OpeningHours`, `closed`, `opening`, `open now`, `count` (so also `account`), `everyone`, `unanimous`, `interest`, `profile`, `invitee`, `update`.

## Files
- Create: `src/app/s/[code]/views/swappable-plan.tsx`
- Create: `src/app/s/[code]/views/plan-swap-ui.test.ts`
- Modify: `src/app/s/[code]/views/results.tsx`
- Modify: `src/app/s/[code]/views/plan-copy.test.ts`
- Delete: `src/app/s/[code]/views/plan-section.tsx`

## Steps
1. Retarget `plan-copy.test.ts` and write `plan-swap-ui.test.ts` (below); see them fail.
2. Build `swappable-plan.tsx`, rewire `results.tsx`, delete `plan-section.tsx`.
3. `npm test`, `npm run check`, `npm run build`.
4. Run the manual checks you can locally (or list them all for the PR in a cloud session).

## Tests
**Retarget `src/app/s/[code]/views/plan-copy.test.ts`** (exact edits; nothing else in that file changes):
- `const section = read("./plan-section.tsx");` → `read("./swappable-plan.tsx")`.
- "AT1/R10/AT34: plan section structure": the required strings become `["Your plan", "<ol", "<li", 'aria-labelledby="plan-heading"', "tileLine(", "{plan.note}", "FREE_TIME_SUBLINE"]`; the order check becomes `section.indexOf("tileLine(") < section.indexOf("rows[id]")`; replace the not-`"use client"` and no-`on*` assertions with `expect(section.trimStart().startsWith('"use client"')).toBe(true)`.
- "AT2/R11: Also a match": `expect(section).toContain("Also a match")` and `expect(section).toContain("also.length > 0")` replace the two `results` assertions for those strings; keep the `<PlaceRows items={places.matches} photos={true} />` and `<ActivityRows items={matches} />` assertions on `results`.
- "AT8: Free time": search for `"id === null ?"` (instead of `"item.id === null ?"`), then `FREE_TIME_SUBLINE` after it.
- "AT29/AT30": the skip regex becomes `/(results\.tsx|swappable-plan\.tsx)$/`; the forbidden pattern becomes `/PlanSection|SwappablePlan|results-plan|core\/planner|core\/plan-swap/`.

**New `src/app/s/[code]/views/plan-swap-ui.test.ts`** (source tests with `readFileSync`, reading `swappable-plan.tsx`, `results.tsx`, `../../../../lib/core/log-event.ts`, `../../../../lib/core/plan-swap.ts`):
- **"AT3: no participant prop"**: `swappable-plan.tsx` contains `export function SwappablePlan({ plan, kind, rows, titles }` and doesn't match `/creator|participant|callerId|isCreator|groupSize/`.
- **"AT11: built from the match list only"**: in `results.tsx`, the `<SwappablePlan[\s\S]*?\/>` element doesn't match `/nearMiss/`; `results.tsx` contains `places.matches.map((v) => [v.id, <PlaceRow view={v} photos={true} as="div" />])` and `matches.map((a) => [a.id, <ActivityRow a={a} as="div" />])`; `swappable-plan.tsx` doesn't match `/nearMiss/`.
- **"AT14: no requests, storage or logging"**: `swappable-plan.tsx` doesn't match `/fetch\(|useRouter|router\.|"use server"|actions|startTransition|useActionState|localStorage|sessionStorage|document\.cookie|document\.title|history\.|location\.|logEvent|console\.|@vercel\/analytics|track\(|<form|<Link|href=/`; `log-event.ts` doesn't match `/swap/i`; `results.tsx` doesn't match `/actions/`.
- **"AT16: no button without options"**: in `swappable-plan.tsx`, `"opts.length > 0 ?"` occurs before the first `"<button"`, and `<button` occurs exactly once.
- **"AT17: plan always rendered"**: `swappable-plan.tsx` doesn't contain `return null`, contains `plan.blocks.map(` and `"<ol"`.
- **"AT20: no promise words"**: `results.tsx`, `swappable-plan.tsx` and `plan-swap.ts` don't match `/interest|profile|invitee|we'll change|\bupdate/i`; `swappable-plan.tsx` contains `planExplanation(kind, ready && anySwappable(plan, state.placed))`.
- **"AT21: hydration gate"**: `swappable-plan.tsx` contains `useSyncExternalStore(subscribeNever, () => true, () => false)` and `ready ? swapOptions(plan, state.placed, b) : []`.
- **"AT22: accessibility wiring"**: `swappable-plan.tsx` starts with `"use client"` and contains each of `aria-expanded`, `aria-controls`, `role="status"`, `aria-live="polite"`, `"Escape"`, `KEEP_THIS`, `SWAP_IN`, `SWAP_HINT`, `SecondaryButton`, `className="sr-only"`, `.focus(`, `tabIndex={-1}`.
- Existing tests that must still pass unchanged: `src/app/design-system-scan.test.ts`, `src/app/client-handlers.test.ts`, `src/app/s/[code]/views/place-photo.test.ts` (T01), the rest of `plan-copy.test.ts`.

**Manual checks** (for the PR; run locally with `npm run dev`; two browser profiles or one normal and one private window per participant):
- **M1 (AT1)**: Create a pair session "Night out" with a day. Both participants like at least 5 of the same cards, including a restaurant. On results, tap a tile that shows "Swap": the list shows "Swap in:", the "Also a match" matches that can go there, "Free time", then "Keep this". Pick one: the block shows it with the label for its role and the same time line; the replaced match is under "Also a match"; the picked one isn't; every match is on screen once.
- **M2 (AT3)**: A group of 4 (4 profiles) and a solo session, each with a timed plan and at least one "Also a match": every participant, creator and guests, sees the same tappable tiles with the same options per block.
- **M3 (AT8)**: In a places session whose pool is built, restart the dev server with an invalid `GOOGLE_PLACES_API_KEY` and reload results: rows show "Couldn't load details." Swap such a row into and out of a block: it keeps the couldn't-load state, and the Network panel shows no request.
- **M4 (AT12)**: Places session with a stored day: view the page source and the RSC payload (DevTools, search all responses and `self.__next_f` chunks) for `periods`, `openNow`, `OpeningHours`, `weekdayDescriptions`, `truncated`: none found; the plan carries only `blocks` (`lead`, `start`, `fits` ids) and `matches` (`id`, `role`).
- **M5 (AT13)**: A and B on results of one session. A swaps two blocks: B's screen is unchanged, also after B reloads. A reloads: the generated plan shows.
- **M6 (AT14, V2 re-check)**: DevTools Network, Preserve log, all request types. Make 5 swaps, including moving a place row with a photo into and out of a block: no request of any kind (no `/s/…` page, action, `/card/`, `/photo/`, Google or OpenAI). URL, history length, title, cookies, `localStorage` and `sessionStorage` are unchanged; the dev-server log has no new line; no analytics call. Repeat in Chrome, Firefox and Safari (desktop or iOS via Web Inspector). If any browser re-requests a photo, stop and report (fallback F1 in the plan).
- **M7 (AT18)**: Open tile 1's options, tap tile 2: tile 1 closes, tile 2 opens. Tap tile 2 again: it closes. Open it, choose "Keep this": closes with no change.
- **M8 (AT19)**: As a visitor (private window) on a full session, a join link, an expired and a made-up code: no tile or option. As a participant on picks, waiting, swipe and done screens: no plan. Results with only near-misses, nothing liked, and a session created before plan-setup: identical to `main`.
- **M9 (AT21)**: Disable JavaScript and load results with a plan: the plan shows as on `main` with the explanation line without "Tap a block to swap it.", no buttons in the plan, every match once.
- **M10 (AT22)**: Keyboard and VoiceOver (or NVDA): Tab to a tile, which reads its line, current match and "Swap", collapsed. Enter opens a list of buttons after "Swap in:". Escape closes it and focus is back on the tile. Pick an option: "<time line> is now <title>" is announced and focus is on the tile. Focus ring shows on every control.
- **M11 (AT23)**: Pair session: live match pops up as before. On results after swaps, tap "Start a new one" / "Swipe again": the setup pre-fills from the session's setup, with no trace of the swaps. Near-miss, zero-match and group-count screens are unchanged.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes (including `plan-copy.test.ts`, `plan-swap-ui.test.ts`, design-system scan and client-handlers)
- [ ] `npm run build` passes
- [ ] `src/app/s/[code]/views/plan-section.tsx` no longer exists
- [ ] One commit on the feature branch: `T04: Swappable plan on the results screen`
- [ ] Manual checks M1–M11 listed in this file's *Notes* as run (with result) or not run (for the PR)
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any rule change (T03) or plan generation change (T02).
- A reset button, moving a match between blocks, reordering.
- New design components or snapshot changes.
- CLAUDE.md and spec history (T05).

## Notes / blocked reason

- Built as designed. Deviations: the component props are declared as a `Props` type (the AT3 test needs the signature on one line); `results.tsx` has two `eslint-disable-next-line react/jsx-key` comments because the row-map tuples trip the rule though they are not array children.
- Escape handling: tile and option list share one handler that closes and returns focus to the tile.
- Manual checks M1-M11: not run (cloud session, no UI); list all for the PR. M6 in particular needs the three-browser re-check (fallback F1 if a browser re-requests a photo).
