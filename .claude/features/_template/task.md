# T##: <short imperative title>

Feature: <slug>
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet <!-- sonnet | opus; if opus, say why below -->
Depends on: <T## list or none>
Covers: <AT# list>

## Goal
<!-- One or two sentences: what exists after this task that didn't before. -->

## Context to read first
- `CLAUDE.md`
- <files with paths: existing helpers, schema, similar code to copy patterns from>

## Design (copied from plan.md)
<!-- The exact decisions this task implements: fields, access rules, signatures, input schema, redirect targets, error messages. -->

## Files
- Create: <paths>
- Modify: <paths>

## Steps
1.

## Tests
<!-- Specified by the senior-developer from the AT#s. Write these FIRST, watch them fail, then implement. Don't weaken or drop any; you may add more.
Per case: file path, test name, setup/input, expected result, AT# proved. Include negative/access-denied and edge cases.
Manual checks (UI, cookies, polling): numbered steps + expected result, marked "manual" so they go in the PR. -->
-
-

## Done when
- [ ] the project check command from CLAUDE.md passes
- [ ] <task-specific test commands>
- [ ] One commit on the feature branch: `T##: <title>`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
<!-- Things an implementer might be tempted to do here but belong to another task. -->

## Notes / blocked reason
