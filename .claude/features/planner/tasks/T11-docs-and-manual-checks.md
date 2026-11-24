# T11: Docs, history lines and manual check list

Feature: planner
Status: done
Model: sonnet
Depends on: T10
Covers: AT33 (regression check), the CLAUDE.md and earlier-spec changes the spec lists, and the PR's manual-check list (M1–M11, M-V2)

## Goal
CLAUDE.md, the earlier specs' history and this feature's docs describe what was built. The user accepted it on 2026-11-24 (question 1), so the V3 terms item is recorded with the other accepted Google terms risks. The PR has one complete list of manual checks.

## Context to read first
- `CLAUDE.md` (all of it)
- `.claude/features/planner/spec.md` (*Changes to earlier specs*, *Verify before building*), `.claude/features/planner/plan.md` (*Step 0*, *Ops & config*, *Decisions & risks*, the user's answers to *Questions for the user*)
- `.claude/features/real-places/spec.md` line 13 (accepted-terms summary), *Accepted terms breaches and risks* (§ starting at "### Accepted terms breaches and risks"), *History*
- `.claude/features/plan-setup/spec.md` *History*
- Every task file T01–T10 here (their manual checks)

## Design (copied from plan.md and spec *Changes to earlier specs*)
Edits are text only, with no code.

**CLAUDE.md:**
1. *Current status*: add after the My interests paragraph:
   > Planner (Which day? setup step storing an optional `sessions.plan_day`; "Your plan" on results: 1 to 4 ~90-minute blocks or an untimed order from the matches by fixed roles, Free time, "Also a match"; in places sessions with a stored day the results-row details fetch adds `currentOpeningHours,regularOpeningHours`, used for one response and never stored or sent to the browser) is built on this branch; its spec and plan are in `.claude/features/planner/`. Deploy: `npx supabase db push` → merge.
2. *Stack & architecture* `src/lib/core/` list: add a bullet:
   > planner: `plan-day.ts` (`dayTiles`, `formatDay`, `isCalendarDate`, `inCreateRange`, `DayAnswer`), `planner.ts` (`roleForSlug`, `roleForKind`, `splitWindow`, `fillBlocks`, `blockLabel`), `opening-hours.ts` (`parseOpeningHours`, `hoursVerdict`, `currentCoverage`), `results-plan.ts` (`resultsPlan`, `wantsHours`, notes).
3. *Google Places API (New)* bullets: add
   > Results-screen match rows in a places session with a time window and a stored day use `DETAILS_HOURS_FIELD_MASK` (today's mask plus `currentOpeningHours,regularOpeningHours`, same Enterprise SKU; planner V1) via `loadPlaceDetailsViews`. The hours are used only to place blocks in that response: never stored, cached, logged or sent to the browser. Every other details fetch keeps `DETAILS_FIELD_MASK`.
4. *Schema*: after the setup-answers sentence add "`sessions.plan_day` (date, optional, only with a time window; immutable by the same trigger; planner)". In the setup UI sentence, note the fifth step: "Which day? (`src/app/setup/day-step.tsx`) after When, skipped for Not sure yet".
5. **Question 1 was answered (a) on 2026-11-24:** in principle 5's "**Open breaches and risks of Google's terms**" bullet, after "proxied photos and avatars (unclear, §3.2.3(a))", add "; arranging the plan by Google opening hours and the 'Opening hours checked for …' note (unclear, §3.2.3(c), planner V3, accepted 2026-11-24)". No other principle text changes (spec: "No principle changes").

**`.claude/features/real-places/spec.md`:**
- *History*: add "- <date> planner amends R30 (in sessions with a plan, planned matches appear in plan order and the rest in pool order), R45 (results-screen match rows in sessions with a timed plan and a stored day also request current and regular opening hours; R40's counts unchanged) and D6 (the pool is still not filtered by hours; hours are used for plan placement only)."
- **Question 1 was (a):** add item 5 to *Accepted terms breaches and risks*:
  > 5. **Risk, unclear: arranging the plan by Google opening hours (planner V3, accepted 2026-11-24).** ToS §3.2.3(c): "Customer will not create content based on Google Maps Content." The plan's placement and its note "Opening hours checked for <day>" derive from `currentOpeningHours`/`regularOpeningHours`, which are never displayed or stored. §3.2.3(b) caching: not breached (used for one response). Same consequence as items 1–4.

  Also append "; arranging the plan by opening hours (unclear, §3.2.3(c), planner)" to the summary paragraph on line 13.

**`.claude/features/plan-setup/spec.md`** *History*: add "- <date> planner amends D14 (an optional date now exists), R5/R6 (a Which day? answer is required with a time window and refused without one), R8 (the summary line shows a stored day), R37 (Swipe again pre-fills Which day?), *Fixed lists* (a fifth step, `SETUP_STEPS`) and R42 (the day is deleted with the session); its out-of-scope 'splitting the time into blocks' is now the planner spec. R9 stays true."

**`.claude/features/planner/spec.md`** *History*: add "- <date> built (plan.md T01–T10); V1–V3 recorded in plan.md *Step 0*." Plus a note on the R19/AT23 wording problem if the product-manager hasn't revised it.

**`.claude/features/planner/plan.md`**: in *Step 0*, record the user's answers to questions 1–3 with the date. Don't change task statuses other than this task's.

## Files
- Modify: `CLAUDE.md`, `.claude/features/real-places/spec.md`, `.claude/features/plan-setup/spec.md`, `.claude/features/planner/spec.md`, `.claude/features/planner/plan.md`

## Steps
1. Make the edits above. Use the actual dates and the user's actual answers, which the main session gives you; if they're missing, set this task `blocked`.
2. Run the gates: `npm run check`, `npm test`, `npm run build`, `npm run db:test`.
3. Do M6 and M11 if a browser is available. Otherwise they go in the PR as unverified.
4. Put the full manual list (below) in this file's *Notes* so the `/ship` step copies it into the PR.

## Tests
No new automated tests (docs only). The full suite must stay green. Manual checks to list in the PR, each marked verified or not:
- **M1, M2, M3, M4, M5, M7**: from T10.
- **M8**: from T05. **M9**: from T06. **M10**: from T07.
- **M6 (AT33, regression):**
  1. Pair session. Person A likes card X, then person B likes X. Expected: B gets "It's a match!" exactly as today, and A sees nothing.
  2. On results with a plan, tap Swipe again. Expected: the pre-filled setup opens as today with Which day? as below.
  3. Tap Start a new one on results with a plan. Expected: the same pre-filled setup.
- **M11 (AT41):**
  1. Create a session with a date 1 day ahead and finish it to results. Tap Swipe again → Which day? has that date ticked.
  2. Set the computer's date 2 days forward, reload results and tap Swipe again → Which day? has nothing ticked, and the Where step's Start stays disabled until a tile is tapped. Reset the date.
  3. Results of a session created with "Not sure yet" on Which day? → "Not sure yet" ticked.
  4. Results of a "Not sure yet" on When session, then change When to Night out → Which day? with nothing ticked. The URL never changes.
- **M-V2 (V2 live, AT21, for the user with a real `GOOGLE_PLACES_API_KEY`; after merge to a Preview or locally):**
  1. Make a places session in a real city, Night out, Today. Finish it with a bar, a restaurant and a museum matched.
  2. Expected: the museum (if closed in the evening) is under "Also a match", the bar sits in a drinks block it's open for (compare with Google Maps), and the note reads "Opening hours checked for <today>.".
  3. Optionally confirm the raw shapes for one overnight bar and one 24-hour place: `curl -s -H "X-Goog-Api-Key: $GOOGLE_PLACES_API_KEY" -H "X-Goog-FieldMask: currentOpeningHours,regularOpeningHours" "https://places.googleapis.com/v1/places/<placeId>"` (two Enterprise requests). Expected: overnight `close.day` is the next day; 24 hours is regular `open {day 0, hour 0, minute 0}` with no `close`; current points carry `date`.
  4. Report any other shape to the senior-developer; it would read as unknown hours, not closed.
- **Deploy (Ops):** `npx supabase db push` against hosted **before** merge (the app selects `plan_day`). No env vars.

## Done when
- [ ] `npm run check`, `npm test`, `npm run build` and `npm run db:test` pass
- [ ] One commit on the feature branch: `T11: Docs, history lines and manual check list`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Principle wording beyond the one optional clause in item 5.
- Running `npx supabase db push` (the user does it).

## Notes / blocked reason
Done. Docs only; edits as designed, dated 2026-11-24, with the user's answers to questions 1 to 3 recorded in plan.md *Step 0*. The spec wording notes (R16 merged span, R17 empty periods = closed, R19/AT23 no Try again on results rows) are recorded as clarifications in planner spec.md *History*; requirement text unchanged. No browser here, so M6 and M11 are unverified.

Manual checks for the PR (all unverified unless noted; none could be run here):
- M1 (AT1, AT2), M2 (AT8), M3 (AT22, AT32), M4 (AT29), M5 (AT30), M7 (AT34): steps in T10's *Manual checks*.
- M8 (AT35, AT36): Which day? step, T05. M9 (AT37): stored day via psql, T06. M10 (AT37, AT40): summary line and visitor view, T07.
- M6 (AT33, regression): (1) pair session, A likes X then B likes X: B gets "It's a match!" as today, A sees nothing; (2) on results with a plan tap Swipe again: pre-filled setup opens as today; (3) Start a new one: same pre-filled setup.
- M11 (AT41): (1) session with a date 1 day ahead to results, Swipe again: that date ticked; (2) computer date +2 days, reload, Swipe again: nothing ticked and Where's Start disabled until a tile is tapped, then reset the date; (3) a "Not sure yet" on Which day? session: "Not sure yet" ticked; (4) "Not sure yet" on When, then change When to Night out: Which day? has nothing ticked; the URL never changes.
- M-V2 (AT21, user with a real key, Preview or local): places session in a real city, Night out, Today, matching a bar, a restaurant and a museum. Expect the closed museum under "Also a match", the bar in a drinks block it is open for, and the note "Opening hours checked for <today>.". Optionally curl one overnight bar and one 24-hour place (`X-Goog-FieldMask: currentOpeningHours,regularOpeningHours`; overnight `close.day` is the next day; 24 hours is regular `open {day 0, hour 0, minute 0}` with no `close`). Report other shapes to the senior-developer (they read as unknown hours).
- Deploy: `npx supabase db push` against hosted before merge. No env vars.
