# T01: Commit the refreshed BottomNav snapshot (owner)

Feature: group-profiles
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: the owner (waits for the refreshed design snapshot; don't start until the owner provides it)
Covers: AT1, AT2, AT3 (design source for the Friends tab)

## Goal
The repo's design snapshot has the owner's refreshed BottomNav: four tabs (Plans, Friends, Interests, My account; the My interests tab label shortened to "Interests", spec U9) and a "people" icon in outline and filled states on the 24 × 24 grid with a 2px stroke (spec U7). PR 1 can't merge before this commit.

## Context to read first
- `CLAUDE.md` (Design system: "Design changes arrive as a refreshed snapshot, committed in the PR that uses it"; never import `bundle.*`)
- `.claude/features/design-system/reference/README.md` (refresh notes), `components/BottomNav.md`, `components/bundle.css`, `components/bundle.js`, `components/index.d.ts`, `brand-book.md` (*Navigation*, *Iconography and imagery*)
- `.claude/features/group-profiles/spec.md` R1, U7

## Design (copied from plan.md)
- The owner refreshes the design artifact (private claude.ai link in the snapshot README) and gives you the files. **Never draw or invent the icon.**
- Expected changes: `components/BottomNav.md` (four tabs, the people icon, the 320 px line), the `BottomNav` parts of `bundle.css` / `bundle.js` / `index.d.ts`, and possibly `brand-book.md` *Navigation*. No token change is expected. If `tokens.json` changes, `globals.css` must change in the same PR (that's T09's concern; flag it in Notes).
- Plan question 1: four labels may not fit at 320 px. Copy what the owner's snapshot says. If it renames a label (e.g. "Interests") or changes the layout, record that in Notes so T09 follows it.

## Files
- Modify: `.claude/features/design-system/reference/components/BottomNav.md`, `components/bundle.css`, `components/bundle.js`, `components/index.d.ts`, `README.md` (and `brand-book.md` if the owner's refresh touches it)

## Steps
1. If the owner hasn't provided the refreshed files, set `Status: blocked` with "waiting on the owner's BottomNav snapshot (U7)" and stop.
2. Replace the files byte for byte with the owner's versions.
3. Add a README line: "Refreshed 2026-11-?? for `group-profiles`: BottomNav gains a fourth tab, Friends, with a people icon (outline and filled)…" (match the existing refresh notes' style).
4. Run `npx vitest run src/app/design-tokens.test.ts src/app/design-system-scan.test.ts`.

## Tests
- `src/app/design-tokens.test.ts` passes unchanged (tokens parity). If it fails because `tokens.json` changed, stop and mark blocked: a token change needs `globals.css` too.
- Manual: open `components/BottomNav.md` and confirm it names four tabs and describes the people icon's outline and filled states.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/app/design-tokens.test.ts src/app/design-system-scan.test.ts` passes
- [ ] One commit on `feat/group-profiles`: `T01: Commit the refreshed BottomNav snapshot`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any change under `src/` (T09 ports the icon).

## Notes / blocked reason
