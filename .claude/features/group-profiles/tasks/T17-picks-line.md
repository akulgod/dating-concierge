# T17: Picks screen count line

Feature: group-profiles
Status: done
Model: sonnet
Depends on: T11
Covers: AT24 (the line), AT28 (gone once erased), AT29/AT34 (nothing else on session screens)

## Goal
The picks screen of a session that carries mix-ins shows one count-only line: "We'll mix in the interests of 2 saved friends and groups." (or the singular form). No other session screen reflects the sets, and the sets themselves never leave the data layer.

## Context to read first
- `CLAUDE.md` (Views live in `views/<view>.tsx`; "`picks-copy.test.ts` reads `picks-form.tsx`, so picks strings stay in that file"; session screens never say "account" or "sign in")
- `src/lib/db/sessions.ts` (`SessionRow`, `SESSION_COLUMNS`, `toSessionRow`), `src/app/s/[code]/page.tsx` (the `picks` case), `src/app/s/[code]/views/picks.tsx`, `picks-form.tsx`, `picks-copy.test.ts`
- `src/lib/core/mix-in.ts` (`storedMixIns`; T12)

## Design (copied from plan.md)
- `SessionRow` gains `/** How many unnamed interest sets the session still carries; never the sets. */ mixInCount: number;`.
- `SESSION_COLUMNS` gains `, mix_in`. `toSessionRow` gets `"mix_in"` in its `Pick<…>` and sets `mixInCount: storedMixIns(data.mix_in).length`. The sets aren't kept on the row.
- `page.tsx` `picks` case: `<PicksView code={code} chipSet={state.chipSet} area={state.area} mixInCount={state.session.mixInCount} />`.
- `PicksView({ code, chipSet, area, mixInCount })` passes `mixInCount` to `<PicksForm code={code} chipSet={chipSet} mixInCount={mixInCount} />`.
- `PicksForm` takes `mixInCount: number`. When `mixInCount > 0`, it renders as the first child inside the form (before the chips group): `<p className="text-body text-ink-muted">{mixInCount === 1 ? "We'll mix in the interests of 1 saved friend or group." : `We'll mix in the interests of ${mixInCount} saved friends and groups.`}</p>`.
- Fix any test fakes or other constructors of `SessionRow` that `npm run check` flags by adding `mixInCount: 0`.

## Files
- Modify: `src/lib/db/sessions.ts`, `src/app/s/[code]/page.tsx`, `src/app/s/[code]/views/picks.tsx`, `src/app/s/[code]/views/picks-form.tsx`, `src/app/s/[code]/views/picks-copy.test.ts`

## Steps
1. Add the copy tests; see them fail.
2. Implement; `npx vitest run "src/app/s/[code]/views" src/app/accounts-separation.test.ts src/app/design-system-scan.test.ts`; `npm run check`; `npm run build`.

## Tests
`src/app/s/[code]/views/picks-copy.test.ts` (add):
- "the mix-in line is count only": `picks-form.tsx` contains `We'll mix in the interests of 1 saved friend or group.` and ``We'll mix in the interests of ${mixInCount} saved friends and groups.`` and `mixInCount > 0 &&`; neither `picks-form.tsx` nor `picks.tsx` contains `profile` (case-insensitive) or `mixIns` (the sets never reach the view; only the count does).
- "the line names no account": the existing `accounts-separation` case "AT5: session screens don't know about accounts" still passes (no `account`, `sign in` in `src/app/s`).
- "the view passes only the count": `picks.tsx` contains `mixInCount={mixInCount}`; `page.tsx` contains `mixInCount={state.session.mixInCount}` exactly once, in the `picks` case.
- Source check in the same file (reading `src/lib/db/sessions.ts`): it contains `mixInCount: storedMixIns(data.mix_in).length`, and no other line of it uses `mix_in` except `SESSION_COLUMNS` and the `Pick<…>`.
- Keep "AT35: the only helper text is the reassurance line" passing.

Manual (for the PR): M11 (the line on a Plan for friends session's picks screen) and M13 (after submit the line is gone; on a reload of a curated session `mix_in` is null). Also: an ordinary solo session from `/` shows no line.

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` and `npm run build` pass
- [ ] One commit on `feat/group-profiles-plan`: `T17: Picks screen count line`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any other view. Reading the sets anywhere but the deck and pool builders.

## Notes / blocked reason
No deviations. No SessionRow fakes needed mixInCount (typecheck clean).
