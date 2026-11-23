# T00b: Sync the refreshed tokens into globals.css

Feature: accounts
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T00
Parallel group: B (with T02, T04)
Covers: design-token parity after the accounts snapshot refresh

## Goal
After this task, every token T00 added to `tokens.json` exists in `src/app/globals.css` with its light value in `@theme static` and its dark value in the `@media (prefers-color-scheme: dark)` block, and `design-tokens.test.ts` is green again. This keeps `npm test` green for every later task. It's a separate task from the UI tasks for that reason only.

## Context to read first
- `CLAUDE.md`: *Design system* (tokens only; to change a token, refresh the snapshot first, then `globals.css`; shadows sit outside `@theme`)
- `.claude/features/design-system/reference/tokens.json` and `README.md` (T00's additions)
- `src/app/globals.css`, `src/app/design-tokens.test.ts`
- `git show 6b2cc18` and the real-places task that added `--color-attribution` (pattern)

## Design (copied from plan.md)
- For each new colour token `<name>`, add `--color-<name>: <light>;` to `@theme static` and `--color-<name>: <dark>;` to the dark `:root` block, next to the related tokens, with a one-line comment pointing to `GoogleSignInButton.md` or `Button.md`.
- If T00 added a non-colour token, follow the file's existing pattern for that kind.
- No component uses them yet (T10, T11).

## Files
- Modify: `src/app/globals.css`

## Steps
1. `npx vitest run src/app/design-tokens.test.ts`: see it fail on the new tokens.
2. Add them; rerun; `npm run check`, `npm test`, `npm run build`.

## Tests
- `src/app/design-tokens.test.ts` passes (it checks parity with `tokens.json`); `design-system-scan.test.ts` passes.

## Done when
- [ ] `npm test` green, `npm run check` and `npm run build` pass
- [ ] One commit on the feature branch: `T00b: Sync the refreshed tokens into globals.css`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Components (T10, T11), the snapshot itself (T00).

## Notes / blocked reason
- Also touched `src/app/design-tokens.test.ts`: its hardcoded token count 29 became 32 (three Google tokens added). Build passed.
