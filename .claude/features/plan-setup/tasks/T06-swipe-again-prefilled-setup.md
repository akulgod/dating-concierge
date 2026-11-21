# T06: Swipe again opens the pre-filled setup

Feature: plan-setup (PR 1)
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02, T04, T05
Covers: AT56 (UI), AT58, AT58a, AT59 (UI)

## Goal
On results, "Swipe again" and "Start a new one" open the setup at Occasion, pre-filled with the old session's answers and its stored area text, and post `fromCode`. `StartButton` is removed.

## Context to read first
- `CLAUDE.md` (*Next 16 gotchas*: the cookie path `/s/<code>`, so the Swipe again form must be posted from `/s/[code]`, which it is because it's rendered there)
- `.claude/features/plan-setup/spec.md`: R37, D13, D23
- `src/app/s/[code]/views/results.tsx`, `src/app/s/[code]/page.tsx` (the `results` case), `src/app/start-button.tsx`, `src/app/create-copy.test.ts`
- `src/app/setup/setup-flow.tsx` (T04: `SetupLauncher`), `src/lib/core/setup.ts` (`prefillFrom`)
- `src/app/s/[code]/views/async-swipe-copy.test.ts` ("AT31": `page.tsx` must still contain `nudge={state.finishedLast}`)

## Design (copied from plan.md)
- `page.tsx`, `results` case: compute `const prefill = prefillFrom({ setup: state.session.setup, areaText: state.session.areaText });` and pass `prefill={prefill}` to both `<ResultsView …/>` calls. `state.session.areaText` is the raw stored text, not `state.area`: D23 pre-fills it even after a pool fallback (spec D25, AT58a). Results is reachable only by participants (`resolveView`), so only participants receive it.
- `ResultsView` gains `prefill: SetupPrefill`.
  - In the matches branch, `<StartButton label="Start a new one" fromCode={code} variant="secondary" />` becomes `<SetupLauncher label="Start a new one" variant="secondary" fromCode={code} prefill={prefill}>…</SetupLauncher>`.
  - In the no-match branch, `<StartButton label="Swipe again" fromCode={code} />` becomes `<SetupLauncher label="Swipe again" variant="primary" fromCode={code} prefill={prefill}>…</SetupLauncher>`.
  - In both, the launcher **wraps all of that branch's content** (header, area line, rows, footnote, nudge), so opening the setup replaces the whole results screen. Its button renders last, where the old button was.
  - Every results string is unchanged.
- Delete `src/app/start-button.tsx`. Nothing else imports it after this change; check with grep.
- Pre-filled answers exist only in React state; nothing is written to the URL (R37, AT58).

## Files
- Modify: `src/app/s/[code]/views/results.tsx`
- Modify: `src/app/s/[code]/page.tsx`
- Delete: `src/app/start-button.tsx`
- Modify: `src/app/create-copy.test.ts` (move the fromCode assertion), `src/app/setup/setup-copy.test.ts`

## Steps
1. Update the tests first and watch them fail.
2. Make the changes. Run `grep -rn "start-button\|StartButton" src`; the expected result is no hits.
3. Run `npm test`, `npm run check` and `npm run build`.

## Tests
- `src/app/create-copy.test.ts`: replace "fromCode is a hidden input" (it read `start-button.tsx`) with the same assertions on `create-form.tsx`: it contains `name="fromCode"` and `type="hidden"`.
- `src/app/setup/setup-copy.test.ts` (add):
  - "AT56: results open the pre-filled setup": `results.tsx` contains `<SetupLauncher label="Swipe again"`, `<SetupLauncher label="Start a new one"`, `fromCode={code}` and `prefill={prefill}` twice. It no longer contains `StartButton`.
  - "AT56: page passes the stored answers": `page.tsx` contains `prefillFrom({ setup: state.session.setup, areaText: state.session.areaText })`.
  - "AT58a: the raw stored area, not the visible one": the `prefillFrom(` call in `page.tsx` uses `state.session.areaText`, not `state.area`.
  - "AT58: still no URL": the existing R7 scan of `src/app/setup/` stays green. `results.tsx` has no `href=` containing `fromCode`, and no `?`-query building.

Manual (for the PR):
- **M9 (AT56 PR 1 part, AT59):**
  1. Finish a Birthday / Night out / Pune pair session with no match. As the guest, tap Swipe again. Expected: Occasion with Birthday ticked; Next → When with Night out ticked; Where shows "Pune".
  2. Tap Start without changes. Expected: a new session's share screen, with the guest as its creator and "Ideas around Pune". The server logs show no `area_*` event when the bounds are fresh.
  3. From the results of a session created before deploy, tap Swipe again. Expected: Occasion and When have nothing selected, and Where holds the old area text (or is empty if it had none).
  4. On the pre-filled setup, reload. Expected: the results screen again. Tapping Swipe again pre-fills again, because the pre-fill comes from the server for this participant. The address bar never changed (AT58).
  5. **AT58a:** from the results of a places session whose pool fell back to curated (e.g. no Google key after create, or block the build for 20 s), tap Swipe again. Expected: Where holds the stored area text, even though the results screen showed no area line.
  6. **AT58a:** from a session created with no area (a lookup failure at create), tap Swipe again. Expected: Where is empty.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] One commit on the feature branch: `T06: Swipe again opens the pre-filled setup`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The server comparing the area text and copying the stored area (T07). Until T07, the server ignores the posted area and setup when `fromCode` is set and copies the stored area as today.

## Notes / blocked reason
