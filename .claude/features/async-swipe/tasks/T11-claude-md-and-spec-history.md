# T11: CLAUDE.md and earlier-spec history

Feature: async-swipe
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T08
Covers: AT43, AT42 (review note)

## Goal
CLAUDE.md describes the shipped design (per-person decks, rounds, the second principle-3 exception), and the preferences, live-match and core-loop specs each carry a dated History line naming what async-swipe supersedes (R27).

## Context to read first
- `CLAUDE.md` (whole file)
- `.claude/features/async-swipe/spec.md` (R27, *Changes to earlier specs*, *Proposed copy* → principle 3)
- `.claude/features/async-swipe/plan.md` (Design summary, Data model, Server logic)
- `.claude/features/preferences/spec.md`, `.claude/features/live-match/spec.md`, `.claude/features/core-loop/spec.md` (their `## History` sections, at the end)

## Design (copied from plan.md and spec R27)
Edit CLAUDE.md in place (keep its style: short bullets, no new top-level sections):
1. **Privacy & safety principle 3** — replace the bullet text with exactly:
   "**Results only after both finish.** Two exceptions: (a) when you like a card the other person has already liked, you're told it's a match for that card at that moment (live-match spec); (b) if both finish their own deck with no match, each then swipes the other's remaining cards, which tells both there was no match yet (async-swipe spec). Nothing else is shown before both finish, and the person who liked first sees nothing until results."
2. **Current status** — add: "Async swipe (per-person decks, an automatic swap round on zero matches, results whenever the second person finishes, a share nudge) is built on this branch; its spec and plan are in `.claude/features/async-swipe/`." Fix the live-match line if it still says "built on this branch" (it is merged: say "is shipped").
3. **Stack & architecture → `src/lib/core/`** — replace the `selectDeck` mention with "`selectDeck(catalogue, interest, seed)` (one person's deck, seeded by participant id)"; add "`rounds.ts` (`round2Cards`, `hasRound1Match`, `unionDecks`, `isLastFinisher`), `deriveSessionState` / `needsLikes` (`session-state.ts`: the pure part of `loadSessionView`), `nudgeText`".
4. **`src/lib/flows/`** — replace `ensureDeck` with `buildParticipantDeck`; `handleSwipe` checks the caller's current-round cards.
5. **Schema** bullet — rewrite: "`sessions.deck` non-null marks a legacy shared-deck session (both participants' decks are that deck, so round 2 is always empty). New sessions keep it null; each participant's deck is `picks.deck` (set once, ≤ 5 ids), built from their own picks on submit. `participants.finished_at` = round 1 finished, `round2_finished_at` = round 2 finished (an empty round 2 counts as finished)."
6. **`resolveView`** bullet — "`waiting_picks` means the caller's own deck isn't built yet ("Getting your cards ready…"); `waiting` is the done screen in both rounds; round 2 is `swipe` with `round = 2`. Fails closed to `waiting` when both finished round 1 but likes weren't loaded."
7. **Next 16 gotchas** — in "Live match reads one card of the other person", change "only in the `swipe` view" to "only in the `swipe` view, for a card in the caller's current round". In "`loadSessionView` may write", change to "it builds the **caller's** missing deck (picks submitted, no `picks.deck`) idempotently (`where deck is null`)". Add one bullet: "**The other person's likes are read only when both have finished round 1** (`needsLikes` in `src/lib/core/session-state.ts`); never load them anywhere else."
8. **Design system → Components** — add `nudge-button.tsx` (`NudgeButton`: Web Share, falling back to clipboard; logs nothing).

Spec history lines (append to each `## History`, dated 2026-11-15; wording can be tightened but must name these items):
- `preferences/spec.md`: "2026-11-15 partly superseded by async-swipe: R1's button label ("Start"), R9 (waiting for picks), R10 (now 'until your deck is built'), R11–R14 (one shared deck, two-person rules and seed), R15's 'n of 5' in round 2, R17's 'the only thing either learns is the shared deck' (D8), D1, D5 (sharpened by async-swipe D8) and 'Per-person decks' in Out of scope."
- `live-match/spec.md`: "2026-11-15 async-swipe widens R6 to 'a card in the caller's current round' (async-swipe R19); R12's next screen can now be round 2; 'same deck, same order' in Options considered holds only for legacy sessions."
- `core-loop/spec.md`: "2026-11-15 async-swipe: 'Start swiping' becomes 'Start', then picks (R2 otherwise holds); R7 (one fixed deck per session) holds for legacy sessions only; R10–R12 apply per round; R13/R14's 'in deck order' becomes catalogue order (async-swipe A1)."

## Files
- Modify: `CLAUDE.md`
- Modify: `.claude/features/preferences/spec.md`, `.claude/features/live-match/spec.md`, `.claude/features/core-loop/spec.md` (History only)

## Steps
1. Make the eight CLAUDE.md edits; re-read the file once for anything that now contradicts the design (e.g. "the deck is built once both participants submit picks") and fix it the same way.
2. Append the three History lines.

## Tests
- Review only (AT43): `grep -n "Two exceptions" CLAUDE.md` finds principle 3; `grep -n "picks.deck\|round2_finished_at\|needsLikes" CLAUDE.md` finds the architecture notes; `grep -n "2026-11-15" .claude/features/{preferences,live-match,core-loop}/spec.md` finds one line each.
- AT42 (review note for the PR): the diff adds no input field for names, email, phone or location.

## Done when
- [ ] The three greps above return the expected lines
- [ ] `npm run check` passes (no code changed)
- [ ] One commit on the feature branch: `T11: CLAUDE.md and earlier-spec history`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any code. Setting spec/plan `Status:` (the main session does that).

## Notes / blocked reason
Docs only. Principle 3 text, status, architecture, schema, resolveView, gotchas and NudgeButton edited as listed; History lines appended to the three specs. AT42: no input fields added.
