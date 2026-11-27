# T12: Show matches for past plans

Feature: my-plans
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T11
Covers: AT12, AT14 (another account's plan), AT26 (flow), AT34 (details only), AT39

## Goal
An ended row with matches offers "Show matches", which shows the snapshot's matches in results order: catalogue rows from our own data, place rows from Place Details fetched fresh (no photos, no hours), each failed place with "Try again", capped at 20 Google-reaching taps per account per hour.

## Context to read first
- `CLAUDE.md` (Google Places rules: details fetched on every view, never stored/cached/logged; attribution: "Google Maps" text on result rows; `DETAILS_FIELD_MASK`; Server Actions run one at a time per client)
- `src/lib/places/server.ts` (`getPlaceDetailsWithEnv`), `src/lib/core/place-view.ts` (`toPlaceView`, `PoolCardRef`, `PlaceView`), `src/lib/place-view-loader.ts` (how a failed details call becomes `unavailable`)
- `src/app/s/[code]/views/results.tsx` (`ActivityRow`, `PlaceRow`; you export them), `google-maps-attribution.tsx`
- `src/lib/db/swipes.ts` (`getDeckActivities`: keeps the ids' order), `src/lib/db/my-plans.ts` (`getSavedPlan`, `beginMatchRequest`, T08), `src/lib/plan-seat.ts` (`isSeatLive`, T05)
- `src/app/account/plans/plans-view.tsx`, `actions.ts` (T11)

## Design (copied from plan.md)
`src/lib/flows/my-plans-matches.ts` (no `server-only`, no db imports):
```ts
export type MatchItem =
  | { kind: "activity"; activity: DeckActivity }
  | { kind: "place"; index: number; view: PlaceView };
export type MatchesResult =
  | { kind: "ok"; items: MatchItem[] } | { kind: "ok_one"; item: MatchItem }
  | { kind: "limited" } | { kind: "failed" } | { kind: "signed_out" };
export type MatchesDeps = {
  available: boolean; auth: Pick<AuthPort, "getUser"> | null;
  getPlan(userId: string, planId: string): Promise<SavedPlanRecord | null>;
  seatLive(participantId: string): Promise<boolean>;
  beginRequest(userId: string): Promise<boolean>;
  activities(ids: string[]): Promise<DeckActivity[]>;          // in the ids' order
  details(placeId: string): Promise<PlaceDetails | null>;       // null on any failure
  log(e: LogEvent): void;
};
export async function handleShowMatches(deps: MatchesDeps, planId: unknown): Promise<MatchesResult>;
export async function handleRetryMatch(deps: MatchesDeps, planId: unknown, index: unknown): Promise<MatchesResult>;
```
Steps, both handlers:
1. `planId` not a uuid → failed (no call). Retry: `index` not an integer in `0..29` → failed.
2. Not available or no user → signed_out; unreachable → failed.
3. `plan = getPlan(user.id, planId)`; null → failed (another account's id lands here).
4. `plan.participantId !== null && await seatLive(plan.participantId)` → failed (live plans never show matches).
5. `plan.matchIds` null or empty → failed.
6. Catalogue (`matchSource === "catalogue"`): show → `activities(matchIds)` → `{ ok, items: acts.map(a => ({ kind: "activity", activity: a })) }`; no limit, no Google. Retry on catalogue → failed.
7. Places: `await beginRequest(user.id)` false → limited (no `details` call). Show → `details` for every ID in parallel; retry → only `matchIds[index]` (index ≥ length → failed). Each: `view = toPlaceView({ id: `${plan.id}:${i}`, placeId, kind: matchKinds[i] }, d, { photo: "none", photoUrl: () => null })`; `view.status === "unavailable"` → `log("my_plans_matches_failed")` (once per failed place; never the id). Show → `{ ok, items: [{ kind: "place", index: i, view }…] }`; retry → `{ ok_one, item }`.
8. Any throw → failed.

Wiring in `src/app/account/plans/actions.ts`: `export async function showMatches(planId: string): Promise<MatchesResult>` and `export async function retryMatch(planId: string, index: number): Promise<MatchesResult>` with deps `{ available: accountEnv().available, auth: await authPort(), getPlan: getSavedPlan, seatLive: isSeatLive, beginRequest: beginMatchRequest, activities: getDeckActivities, details: async (id) => { const d = await getPlaceDetailsWithEnv(id, { hours: false }); return d.ok ? d.value : null; }, log: logEvent }`. A `signed_out` result → `redirect(PLANS_PATH)`.

`src/app/s/[code]/views/results.tsx`: add `export` to `ActivityRow` and `PlaceRow` only (no other change).

`src/app/account/plans/past-matches.tsx` (`"use client"`), `PastMatches({ planId }: { planId: string })`:
- Idle: `SecondaryButton` "Show matches". Tap (ref-guarded) → "Loading…" → `await showMatches(planId)` inside `startTransition`.
- `ok`: a `<ul className="flex w-full flex-col gap-3">` of `<ActivityRow a={item.activity} />` / `<PlaceRow view={item.view} photos={false} />`; under an unavailable place row, a `SecondaryButton` "Try again" → `retryMatch(planId, index)` → replace that item on `ok_one`.
- `limited` → "Too many tries. Try again in a while."; `failed` → "That didn't work. Try again." (both `role="status"`), with "Show matches" still available.
- No counts, near-misses, plan blocks or names.
- `plans-view.tsx`: ended rows with `ended === "matches"` render `<PastMatches planId={row.id} />`.

## Files
- Create: `src/lib/flows/my-plans-matches.ts`, `src/lib/flows/my-plans-matches.test.ts`, `src/app/account/plans/past-matches.tsx`
- Modify: `src/app/account/plans/actions.ts`, `src/app/account/plans/plans-view.tsx`, `src/app/s/[code]/views/results.tsx`, `src/app/account/plans/plans-copy.test.ts`

## Steps
1. Write the flow tests and copy-test additions; see them fail.
2. Implement; `npx vitest run src/lib/flows/my-plans-matches.test.ts src/app`; `npm run check`; `npm run build`.
3. Run M9 locally if you can (needs `GOOGLE_PLACES_API_KEY` in `.env.local` for real details; without it the rows show the couldn't-load state, which also exercises Try again).

## Tests
`src/lib/flows/my-plans-matches.test.ts` (fake deps; `details` is a spy; plain names):
- "curated past plan shows its activities in order": catalogue plan with ids `[a2, a1]`, ended (`participantId` null) → `activities([a2, a1])`, items in that order; `beginRequest` and `details` not called.
- "places past plan fetches fresh details, no photo": places plan `["P1","P2"]`, kinds `["bar","park"]` → `beginRequest("u1")` once, `details` called with `"P1"` and `"P2"`, items are `place` with `view.status === "ok"`, and `view.photo === null`.
- "one place failing shows couldn't-load for it only": `details("P2")` → null → item 1 is `unavailable`, item 0 ok, `log` called once with `"my_plans_matches_failed"` and no argument contains `"P2"`.
- "Try again fetches only that place": `handleRetryMatch(deps, id, 1)` → `details` called once with `"P2"`, result `ok_one` with `index: 1`.
- "twenty an hour, then no Google call": `beginRequest` → false → `{ kind: "limited" }`, `details` never called.
- "another account's plan shows nothing": `getPlan` returns null for `("u1", <B's id>)` → failed, no other dep called after it.
- "a live plan shows no matches": `participantId: "p1"`, `seatLive` true → failed; with `seatLive` false (session expired but not yet deleted) → shows.
- "no matches or not final: nothing to show": `matchIds` `[]` or null → failed.
- "bad input": non-uuid id; retry index `-1`, `30`, `1.5`, `"1"` → failed without `getPlan`.
- "signed out": `getUser` none → `signed_out`.

`plans-copy.test.ts` additions: `past-matches.tsx` starts with `"use client"`, contains "Show matches", "Loading…", "Try again", "Too many tries. Try again in a while.", "That didn't work. Try again.", `photos={false}`; `plans-view.tsx` contains `<PastMatches planId={row.id} />`; `actions.ts` contains `getPlaceDetailsWithEnv(id, { hours: false })` and no `sealPhotoRef`, `photo: "row"`, `photo: "card"`, `DETAILS_HOURS_FIELD_MASK` or `console.`.

Existing tests reading `results.tsx` (`places-copy`, `plan-copy`, `group-copy`, `async-swipe-copy`, `setup-summary`, `plan-swap-ui`) must pass unchanged.

Manual (for the PR): M9.

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` and `npm run build` pass
- [ ] One commit on the feature branch: `T12: Show matches for past plans`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Photos for past matches (spec Later). Showing matches for live plans.

## Notes / blocked reason
- Rows in `past-matches.tsx` are rendered with `as="div"` inside our own `<li>` so "Try again" can sit under a row.
- Extra `matchSource !== "places"` / null `matchKinds` guard returns failed.
- M9 (manual, real Google details) not run here.
