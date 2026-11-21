# T05: Summary line and occasion on the join screen

Feature: plan-setup (PR 1)
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01, T02
Covers: AT10 (metadata part), AT11, AT18 (occasion and metadata part), AT19, AT20

## Goal
Participants see one summary line ("🎂 Birthday · 2 people · 7 PM – 1 AM") on the start, picks, getting-ready, places-waiting, done and results screens. Visitors on the join screen see only the occasion. Pre-deploy sessions look exactly as today.

## Context to read first
- `CLAUDE.md` (*Design system* tokens; *Next 16 gotchas*: views live in their own files, and `page.tsx` only switches)
- `.claude/features/plan-setup/spec.md`: R8, R12, R35, *Proposed copy* (summary line, join screen occasion)
- `src/app/s/[code]/page.tsx`, `src/app/s/[code]/views/join.tsx`
- `src/lib/db/sessions.ts` (`SessionRow.setup`, from T02), `src/lib/core/setup.ts` (`summaryLine`, `occasionInfo`)
- `src/app/s/[code]/views/async-swipe-copy.test.ts` (it asserts exact `<WaitingView …/>` and `nudge={state.finishedLast}` strings in `page.tsx`, so keep those JSX strings byte-identical)
- `src/app/layout.tsx` (static `metadata`)

## Design (copied from plan.md)
- `src/app/s/[code]/views/summary-line.tsx` (server component, no handlers): `export function SummaryLine({ text }: { text: string })` → `<p className="rounded-pill bg-surface-sunken px-3 py-1 text-body-sm text-ink" data-summary>{text}</p>`.
- `page.tsx` (`SessionScreen`):
  - after `loadSessionView`, for views other than `not_found`: `const summary = state.session.setup ? summaryLine(state.session.setup, 2) : null;`. In PR 1 every session is a pair; PR 2 replaces `2` with `state.session.groupSize`;
  - render `{summary && <SummaryLine text={summary} />}` immediately **before** the view's element, **only** in the `share`, `picks`, `waiting_picks`, `waiting_pool`, `waiting` and `results` cases. Use a small local helper, e.g. `const withSummary = (el: ReactNode) => <>{summary && <SummaryLine text={summary} />}{el}</>`;
  - never on `not_found`, `expired`, `full`, `join` or `swipe` (R8).
- `JoinView({ code, occasion })`, with `occasion: { emoji: string; label: string } | null`.
  - `page.tsx` passes `occasion={state.session.setup ? occasionInfo(state.session.setup.occasion) : null}`. It passes nothing else from the session (R12).
  - When `occasion` is non-null, render `<p className="text-row-title text-ink">{occasion.emoji} {occasion.label}</p>` directly **before** today's `ScreenHeader`.
  - When it's null, the JSX is exactly today's (AT19).
  - The pair join line stays "…what you *both* like." (the group line is PR 2).
- No `generateMetadata` or `metadata` export anywhere under `src/app/s/[code]/`. `layout.tsx` stays static (R7, R12).

## Files
- Create: `src/app/s/[code]/views/summary-line.tsx`
- Create: `src/app/s/[code]/views/setup-summary.test.ts`
- Modify: `src/app/s/[code]/page.tsx`
- Modify: `src/app/s/[code]/views/join.tsx`

## Steps
1. Write `setup-summary.test.ts` first and watch it fail.
2. Implement the component and the two edits.
3. Run `npm test`, `npm run check` and `npm run build`.

## Tests
`src/app/s/[code]/views/setup-summary.test.ts` (source scan; read files with `readFileSync(new URL(…, import.meta.url))` like the other copy tests):
- "AT11: summary on the six allowed views only". In `page.tsx`, the source of each `case "share"`, `"picks"`, `"waiting_picks"`, `"waiting_pool"`, `"waiting"` and `"results"` block (from `case "<view>":` up to the next `case `) contains `withSummary(` (or `<SummaryLine`). The `not_found`, `expired`, `full`, `join` and `swipe` blocks don't.
- "AT11: summary text from the core": `page.tsx` contains `summaryLine(state.session.setup, 2)`.
- "R12: join gets only the occasion": `page.tsx` contains `<JoinView code={code} occasion={` and `occasionInfo(`. The `case "join"` block doesn't contain `time`, `area`, `participants` or `summary`.
- "AT19: no occasion = today's join screen": `join.tsx` still contains today's title `Someone wants to decide what to do with you.` and today's line `you&apos;ll only see what you <em>both</em> like.`, and renders the occasion only under `occasion &&` (or `occasion !== null`).
- "AT20: occasion line before the heading": in `join.tsx`, the index of `occasion.emoji` is less than the index of `<ScreenHeader`.
- "AT10/AT18: no per-session metadata": no file under `src/app/s/[code]/` (recursive, non-test) matches `/generateMetadata|export const metadata/`. `src/app/layout.tsx` contains none of the `OCCASIONS` labels (import `OCCASIONS` from `@/lib/core/setup` in the test).
- "summary styling uses tokens": `summary-line.tsx` contains `bg-surface-sunken` and `text-ink`, and no `#`, `white`, `black` or `dark:` (the existing design-system scan also covers it).

Manual (for the PR):
- **M8 (AT11):**
  1. Create a Birthday / Night out session. Expected: the share screen shows "🎂 Birthday · 2 people · 7 PM – 1 AM".
  2. Join from a second browser. Expected: the picks screen shows it, and so do the getting-ready (or places-waiting), done and results screens.
  3. Swipe screen: no summary.
  4. Open the link in a third browser after the guest joined. Expected: "This session already has two people." with no summary or occasion.
  5. Expired link: no summary.
- **M9a (AT19, AT20):**
  1. In a third browser, open a new Date session's link before the guest joins. Expected: "💘 Date" above "Someone wants to decide what to do with you." and today's pair line.
  2. Open a session created before deploy. Expected: today's join screen, unchanged.
  3. View the page source: `<title>` is "Swipe it out", and no `og:` tag contains the occasion.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] One commit on the feature branch: `T05: summary line and occasion on join`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Group wording on join and counts (PR 2), Swipe again (T06).

## Notes / blocked reason
Build passed; no deviations. Prettier-style formatting of long lines in page.tsx left as-is.
