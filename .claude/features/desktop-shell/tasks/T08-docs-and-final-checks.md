# T08: CLAUDE.md desktop wording and final manual checks

Feature: desktop-shell
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01, T02, T03, T04, T05, T06, T07
Covers: AT1, AT3 (manual), AT4, AT5, AT14, AT15, AT21, AT23, AT25 (docs part)

## Goal
CLAUDE.md describes the desktop shell (R18), and the whole-feature manual checks are written up for the PR.

## Context to read first
- `CLAUDE.md` (all of *Design system (Tide)*, *Next 16 gotchas* "The bottom nav is per page", *Current status*, *Stack & architecture* `src/lib/core/` list)
- `.claude/features/desktop-shell/spec.md` (R18, Conflicts section) and `plan.md`
- The code from T01–T07

## Design (copied from plan.md and spec R18)
Edit CLAUDE.md in place; keep its style (short, plain, no task IDs in prose about code). Changes:
1. **Current status:** add a paragraph: "Desktop shell (one 1024px breakpoint `desktop:`, the `TopNav` top bar on the five nav screens, `ScreenActions` under the content on desktop, the deck's keyboard fixes and the desktop-only "← Pass · Like →" hint) is built on `feat/desktop-shell`; its spec and plan are in `.claude/features/desktop-shell/`. Deploy: merge. Desktop landing and wide results/My Plans are later specs (`desktop-landing`, `desktop-wide-screens`)."
2. **Stack → `src/lib/core/`:** add `deck-keys.ts` (`swipeForKey`, `isTypingTarget`, `isHeldEnter`, `PASS_KEY`, `LIKE_KEY`; client-safe): arrows swipe only without Alt/Ctrl/Meta/Shift, never on auto-repeat or in a text field; a repeated Enter keydown on Pass, Like or the match pop-up is prevented. Add `NAV_HOME` to the `nav.ts` entry.
3. **Design system → Tokens only:** sizes now include `--size-page` (864px, `max-w-(--size-page)`); `--breakpoint-desktop: 1024px` lives in `@theme static` and gives the one width variant `desktop:`.
4. **Design system → new bullet "Breakpoint":** `desktop:` is the only width variant; every desktop rule is `desktop:`-prefixed, so phones are unchanged; `sm:` only on the four `sm:grid-cols-3` tile grids (picks, My interests, profile editor, friend link form); never `md:`/`lg:`/`xl:`, `max-*:`/`min-*:` or container variants, and never `sm:` and `desktop:` on one element (mixed px/rem breakpoints sort unpredictably). The server never learns the width (`width-privacy.test.ts`). Enforced by `design-system-scan.test.ts`.
5. **Design system → Roles:** glass "only on the nav (bottom capsule or desktop top bar) and the Pass and Like buttons".
6. **Design system → Layout:** `ScreenActions` is the thumb-first bottom group on phones; at `desktop:` it sits 32px under the content (`desktop:mt-0`).
7. **Design system → Components → app shell bullet:** add `top-nav.tsx` (`TopNav`: the desktop form of the nav, a sticky glass capsule at most `size-page` wide, "Swipe it out" then the four tabs; `hidden desktop:block`; first in the shell); `BottomNav` is `desktop:hidden`; `bottom-nav.tsx` exports `NavIcon`, the app's only drawn icons, used by both forms; `app-nav.tsx` adds `AppTopNav`; `AppShell` renders `AppTopNav`, the page, then `AppNav`; `LandingShell`/`SetupShell` take `top` and `nav`, both hidden while setup is open.
8. **Design system → Components → `action-button.tsx`:** client module; Pass and Like carry `aria-keyshortcuts` (ArrowLeft / ArrowRight) and ignore a repeated Enter. Swipe deck: the desktop-only, `aria-hidden` hint "← Pass · Like →".
9. **Next 16 gotchas → "The bottom nav is per page":** reword to "The nav is per page": both forms (`AppTopNav` first, `AppNav` last, or `LandingShell`'s `top` and `nav`) wrap the `<main>` outside `<Suspense>`; never under `/s`, `/f`, the setup or the root layout (`shell-scan.test.ts`); a new tab needs its `NAV_ITEMS` entry. Add: anything pinned to the top edge pads with `env(safe-area-inset-top)`.
10. If the owner chose option (b) or (c) for plan question 1, describe the shortcut description instead of (or beside) `aria-keyshortcuts` accordingly.

## Files
- Modify: `CLAUDE.md`

## Steps
1. Make the edits above.
2. Run every gate: `npm run check`, `npm test`, `npm run build` (no `supabase/` change, so no `db:test`).
3. Do (or hand to the user as unrun) the manual checks below; they go in the PR's AT table.

## Tests
No new automated tests; T01's scan fixtures cover AT25's scan part. Re-run the full suite.

Manual checks for the PR (the user runs those a cloud session can't):
- **M1 (AT1)** Check out `main` and this branch side by side. At 375px and 1023px, screenshot: landing; each setup step; every `/s/<code>` view (join, picks, waiting picks, swipe round 1 and 2, live-match pop-up, done, waiting pool, results with and without plan, no match, full, expired, not found, moved); `/f/<code>` (form, saved, gone); `/account` (signed out, signed in, delete confirm, deleted); `/account/interests`; `/account/plans` (empty, list); `/account/profiles` (list, editor, ask a friend). Expected: every pair matches pixel for pixel.
- **M2 (AT3)** With `npm run dev` (or a preview), fetch the same pages with two user agents and client hints, e.g. `curl -s -A "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140" -H "Sec-CH-UA-Mobile: ?0" http://localhost:3000/ > d.html` and `curl -s -A "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148" -H "Sec-CH-UA-Mobile: ?1" http://localhost:3000/ > p.html`, then `diff`. Repeat for `/account/plans` and an `/s/<code>` (with the same participant cookie via `-b`). Expected: identical apart from per-request values (nonces, build/flight ids).
- **M3 (AT4)** As a visitor who hasn't joined, open the join screen at 375px and 1440px. Expected: only the occasion, the same text and controls, in the same order.
- **M4 (AT5)** A group of 3 mid-swipe: open the swipe and done screens at 375px and 1440px. Expected: the joined/finished counts are the same text at the same place in reading order; the accessibility trees match (no nav on either).
- **M5 (AT14)** Devtools touch emulation at 1180 × 820 (or a landscape tablet): use `/`, My Plans and a swipe screen by touch only. Expected: everything works, nothing needs hover, every control is ≥ 48 × 48px.
- **M6 (AT15)** A 1280px-wide window at 200% zoom: `/`, a swipe screen, results. Expected: phone layout (bottom nav, bottom actions, no hint), everything works.
- **M7 (AT21)** NVDA + Chrome on Windows and VoiceOver + Safari on macOS, swipe screen at 1440px. Expected: the hint is never announced; Pass and Like announce their names and their shortcut keys. Record exactly what each reader says; if neither announces the shortcut, report it to the owner (plan question 1, option b).
- **M8 (AT23)** Reduced motion and reduced transparency on (macOS and Windows), 1440px: the top bar is solid `surface-raised` with no blur; tabs and Pass/Like don't scale on press; cards advance with no fly-away.

## Done when
- [ ] `npm run check`, `npm test` and `npm run build` pass
- [ ] CLAUDE.md carries items 1–9 (AT25: the new glass wording, the tokens and `TopNav`)
- [ ] Manual checks M1–M8 written into the PR's AT table (ticked only if verified)
- [ ] One commit on the feature branch: `T08: CLAUDE.md desktop wording and final manual checks`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Opening the PR (the main session runs `/ship`). Editing the Tide snapshot or the spec.

## Notes / blocked reason
Docs only (CLAUDE.md items 1-9). Owner decision: shortcuts via aria-keyshortcuts only; held-Enter guard also covers the live-match pop-up. Manual checks M1-M8 are listed in the Tests section, to go into the PR's AT table unticked.
