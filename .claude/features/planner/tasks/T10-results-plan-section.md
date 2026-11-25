# T10: Results screen renders the plan

Feature: planner
Status: done
Model: sonnet
Depends on: T07, T08, T09
Covers: AT1, AT2, AT5, AT8, AT16, AT21, AT22, AT23, AT28, AT29, AT30, AT32, AT34 (wiring, source tests and manual checks)

## Goal
On results with at least one match and a plan, the screen shows "Your plan" (an ordered list of time or step lines, each above today's row or a Free time sub-line, then the note), followed by "Also a match" for unplaced matches. Without a plan the screen is byte-for-byte today's. In places sessions with a stored day and a time window, the match-row details fetch requests hours, which are used only here.

## Context to read first
- `CLAUDE.md` (*Views live in views/*; *A module that sets an on*={…} prop must be "use client"*; design-system tokens; principle 2; *Route Handlers under Cache Components*)
- `src/app/s/[code]/page.tsx` (`case "results"`)
- `src/app/s/[code]/views/results.tsx`
- `src/lib/db/swipes.ts` (`getActivitiesInCatalogueOrder`, `DeckActivity`)
- `src/lib/place-view-loader.ts` (T09: `loadPlaceDetailsViews`)
- `src/lib/core/results-plan.ts` (T08), `src/lib/core/planner.ts` (T03: `roleForKind`, `roleForSlug`, `FREE_TIME_SUBLINE`)
- Existing source tests that constrain `results.tsx` and `page.tsx`: `views/places-copy.test.ts`, `views/group-copy.test.ts` (results must not match `/\d+ of \d+|liked by|count/i`), `views/async-swipe-copy.test.ts`, `views/setup-summary.test.ts`, `src/app/setup/setup-copy.test.ts`, `views/swipe-privacy.test.ts`
- `.claude/features/planner/spec.md` R1–R3, R10, R11, R13, R18, R21, R22, R26, *Proposed copy*

## Design (copied from plan.md)
**`src/lib/db/swipes.ts`:** `getActivitiesInCatalogueOrder` selects `id, slug, title, category, emoji, blurb` and returns `ResultActivity[]`, where `export type ResultActivity = DeckActivity & { slug: string }`. `getDeckActivities` and `DeckActivity` are unchanged, so the swipe payload is unchanged.

**`page.tsx`, `case "results"`** (no other case changes):
```ts
const setup = state.session.setup;
// pool:
const fetchedAt = new Date();
const [mLoaded, nViews] = await Promise.all([
  loadPlaceDetailsViews({ code, sessionId: sid, cards: mRefs, photo: "row", hours: wantsHours(setup, mRefs.length) }),
  loadPlaceViews({ code, sessionId: sid, cards: nRefs, photo: "none" }),
]);
const plan = resultsPlan({
  setup, fetchedAt,
  matches: mRefs.map((r, i) => ({ id: r.id, role: roleForKind(r.kind), place: true, hours: mLoaded[i].hours })),
});
// <ResultsView … places={{ matches: mLoaded.map((x) => x.view), nearMisses: nViews }} plan={plan} />
// curated:
const plan = resultsPlan({
  setup, fetchedAt: new Date(),
  matches: matchCards.map((a) => ({ id: a.id, role: roleForSlug(a.slug), place: false, hours: null })),
});
// <ResultsView … plan={plan} />
```
The hours exist only in `mLoaded` inside this branch. `ResultsView` never receives them.

**`results.tsx`:**
- Props gain `plan: ResultsPlan | null`.
- Split the rows into `ActivityRow({ a, as })` and `PlaceRow({ view, photos, as })`, with `as: "li" | "div"` defaulting to `"li"` (`const Tag = as;`). `ActivityRows` / `PlaceRows` keep mapping with `<li>` rows. Keep `function PlaceRows` **after** `PlaceRow` and keep the strings `const price = view.price` and `view.status === "unavailable"` (places-copy slices on them).
- In the `hasMatches` branch, replace the rows line with:
  ```tsx
  {plan ? (
    <>
      <PlanSection plan={plan} rows={plannedRows} />
      {plan.rest.length > 0 && (
        <>
          <h2 className="w-full text-left text-row-title text-ink">Also a match</h2>
          {places ? <PlaceRows items={restPlaces} photos={true} /> : <ActivityRows items={restActivities} />}
        </>
      )}
    </>
  ) : places ? <PlaceRows items={places.matches} photos={true} /> : <ActivityRows items={matches} />}
  ```
  - `plannedRows: Map<string, ReactNode>` maps each match id to `<PlaceRow view={v} photos={true} as="div" />` or `<ActivityRow a={a} as="div" />`;
  - `restPlaces` / `restActivities` are the matches whose id is in `plan.rest`, in results order.
- The near-miss branch is untouched (no plan).
- Don't use the word "count" anywhere in `results.tsx` (group-copy test).

**`src/app/s/[code]/views/plan-section.tsx`** (new; a Server Component: no `"use client"`, no `on*=` props):
```tsx
export function PlanSection({ plan, rows }: { plan: ResultsPlan; rows: ReadonlyMap<string, ReactNode> }) {
  // <section aria-labelledby="plan-heading" className="flex w-full flex-col gap-3 text-left">
  //   <h2 id="plan-heading" className="text-row-title text-ink">Your plan</h2>
  //   <ol className="flex w-full flex-col gap-4">
  //     {plan.items.map((item, i) => (
  //       <li key={i} className="flex flex-col gap-2">
  //         <p className="text-body-sm text-ink">{item.line}</p>
  //         {item.id === null ? <p className="text-body-sm text-ink-muted">{FREE_TIME_SUBLINE}</p> : rows.get(item.id)}
  //       </li>))}
  //   </ol>
  //   <p className="text-body-sm text-ink-muted">{plan.note}</p>
  // </section>
}
```
Untimed plans render the same way (their lines are "1 · Dinner", and their ids are never null). Use tokens only (design-system scan), and no `className` prop on the component.

## Files
- Create: `src/app/s/[code]/views/plan-section.tsx`, `src/app/s/[code]/views/plan-copy.test.ts`
- Modify: `src/app/s/[code]/page.tsx`, `src/app/s/[code]/views/results.tsx`, `src/lib/db/swipes.ts`

## Steps
1. Write `plan-copy.test.ts` (below) and see it fail.
2. `swipes.ts` → `plan-section.tsx` → `results.tsx` → `page.tsx`.
3. `npm test` (all existing source tests on `results.tsx`/`page.tsx` must pass unchanged), `npm run check`, `npm run build`.
4. Do manual checks M1–M5 and M7 with `npm run dev` and local Supabase (no Google key, so sessions are curated). Leave M-V2 (places with a key) for the user.

## Tests
`src/app/s/[code]/views/plan-copy.test.ts`. Read files as text. `block(view)` is the slice of `page.tsx` from `case "<view>":` to the next `case ` (copy the helper from `setup-summary.test.ts`).
- **"AT1/R10/AT34: plan section structure"**: `plan-section.tsx` contains `"Your plan"`, `<ol`, `<li`, `aria-labelledby="plan-heading"`, `{item.line}`, `{plan.note}`, `FREE_TIME_SUBLINE`, and `{item.line}` appears before `rows.get(`. It doesn't start with `"use client"` and doesn't match `/\son[A-Z][A-Za-z]*=\{/`.
- **"AT2/R11: Also a match"**: `results.tsx` contains `"Also a match"` and `plan.rest.length > 0`, and still contains `<PlaceRows items={places.matches} photos={true} />` and `<ActivityRows items={matches} />` (the no-plan path).
- **"AT8: Free time"**: `plan-section.tsx` contains `item.id === null ?` followed by `FREE_TIME_SUBLINE`.
- **"AT28: no plan with near-misses"**: the part of `results.tsx` after `label="Swipe again"` contains neither `PlanSection` nor `plan.`.
- **"AT29/AT30: plan only on results"**:
  - in `page.tsx`, every `resultsPlan(` (exactly 2) and the single `loadPlaceDetailsViews(` are inside `block("results")`;
  - no other block contains `Plan` or `hours`;
  - no file in `views/` other than `results.tsx`, `plan-section.tsx` and tests contains `PlanSection`, `results-plan` or `core/planner`.
- **"AT21: masks per row type"**:
  - `block("results")` contains `cards: mRefs, photo: "row", hours: wantsHours(` and `loadPlaceViews({ code, sessionId: sid, cards: nRefs, photo: "none" })`;
  - `block("swipe")` contains `loadPlaceViews(` and not `loadPlaceDetailsViews`;
  - the curated part of `block("results")` (after `getActivitiesInCatalogueOrder(`) contains no `loadPlace`.
- **"AT5: curated path"**: `block("results")` contains `roleForSlug(a.slug)` and `place: false, hours: null`. `swipes.ts`'s `getActivitiesInCatalogueOrder` selects `slug`, and `getDeckActivities` doesn't.
- **"AT22: hours stay in the page branch"**:
  - each `<ResultsView` … `/>` element in `page.tsx` contains no `hours`;
  - `block("results")` contains `mLoaded.map((x) => x.view)`;
  - `results.tsx` and `plan-section.tsx` don't match `/hours|periods|OpeningHours/`.
- **"AT23: no retry on results rows"**: `results.tsx` contains neither `Try again` nor `/card/`. (The spec assumes a retry that results rows don't have; see plan.md *Decisions & risks*.)
- **"AT16: never says why"**: `results.tsx` and `plan-section.tsx` don't match `/closed|open now|opening/i`.
- **"R21: no counts"**: `plan-section.tsx` doesn't match `/\d+ of \d+|liked by|count|everyone|unanimous|all of you/i`.
- **"AT32: nothing logged or titled"**:
  - `plan-section.tsx`, `src/lib/core/planner.ts`, `results-plan.ts` and `opening-hours.ts` contain no `logEvent(`, `console.`, `<title`, `metadata` or `fetch(`;
  - `src/lib/core/log-event.ts` doesn't contain `plan`;
  - `NUDGE_RESULTS_MESSAGE` doesn't match `/plan|PM|AM|Nov|Dec/`.

Existing tests that must keep passing unchanged: `places-copy.test.ts`, `group-copy.test.ts`, `async-swipe-copy.test.ts`, `setup-summary.test.ts`, `setup-copy.test.ts`, `swipe-privacy.test.ts`, `design-system-scan.test.ts`, `client-handlers.test.ts`, `places-details-privacy.test.ts`, `accounts-separation.test.ts`.

**Manual checks** (for the PR; local Supabase, no Google key, so sessions are curated). Wait for the streamed view, not the `Loading…` fallback.
- **M1 (AT1, AT2):**
  1. Create Date, 2 people, Tomorrow, "Dinner and a bit", any area.
  2. Join from a second browser, pick the same chips on both and like every card on both.
  3. Expected: results show "Your plan" with "7 PM – 8:30 PM · <label>" and "8:30 PM – 10 PM · <label>" lines, each above a normal row, labels following the roles (e.g. "Dinner" for Try a new restaurant), the note "Just a suggestion. Check opening times before you go.", then "Also a match" with the other matches. Every match appears once.
- **M2 (AT8):**
  1. Create a Night out session where only one drinks card matches: pick the drinks chip on both phones and like only "Cocktail bar". If a deck lacks it, swipe again with the same answers.
  2. Expected: 4 lines; the third is "10 PM – 11:30 PM · Drinks" with the row, and the other three read "· Free time" with "Nothing you matched fits here. Wander, rest or improvise." and no row.
- **M3 (AT22, AT32):** on a results page with a plan:
  1. View source and the RSC payload (DevTools Network, the document and any `?_rsc` responses), and search for `periods`, `OpeningHours`, `regular`, `truncated`. Expected: none.
  2. Check the tab title, the URL and `psql … -c "select * from sessions order by created_at desc limit 1"`. Expected: no plan text or block times. The day appears only in `plan_day`.
- **M4 (AT29):** with the same session: a visitor (private window) on the join screen, plus the full, expired (`update sessions set expires_at = now() - interval '1 minute' where code = '…'` on a throwaway session) and not-found screens. As a participant, check picks, waiting, swipe and done. Expected: no "Your plan", no block time and no weekday on any of them.
- **M5 (AT30):** with a group of 4 where 3 have finished, the done screen shows counts only, no plan. When the 4th finishes, all 4 see the same plan.
- **M7 (AT34):** with VoiceOver (macOS) or TalkBack, read the plan. Expected: "Your plan" heading, a list of N items, and each item reads its time (or step number) and label before the row.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] Manual checks M1–M5 and M7 done (or listed as unverified for the PR if no browser is available)
- [ ] One commit on the feature branch: `T10: Results screen renders the plan`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any retry on results rows; editing, sharing or reordering the plan; showing hours.
- Changes to the near-miss branch, the swipe screen or the card route.

## Notes / blocked reason
Manual checks M1-M5 and M7 were not run (no browser or local Supabase in this environment); list them as unverified in the PR. Test deviations: plan-copy.test.ts looks for the JSX text `Your plan` / `Also a match` (not quoted), and AT29 scans the `switch (state.view)` body for other-block `Plan|hours`, since imports legitimately contain them.
