# T06: Share link box and both waiting screens

Feature: design-system
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T02
Parallel group: C (alongside T04, T05, T07, T08)
Covers: AT8 states 3, 5, 8; R10, R11, R14 (copy failure); AT13 (share buttons, partial)

## Goal
`ShareControls` follows `LinkBox`:
- the link sits in a `surface-sunken` well;
- Copy and Share are secondary buttons;
- the copy failure is in `danger`.

The share, waiting and waiting-for-picks screens use `ScreenHeader`. Behaviour, copy, `data-testid`, `data-view` and polling are unchanged.

## Context to read first
- `CLAUDE.md` (*Next 16 gotchas*: polling cleanup with `<Activity>`)
- `.claude/features/design-system/spec.md`: R10, R11, R14, D13
- `.claude/features/design-system/plan.md`: *UI: component ports* (the rules for every task, and the T06 section), decision P10
- `.claude/features/design-system/reference/components/LinkBox.md`, `ScreenHeader.md` (reference only)
- `src/app/s/[code]/views/share-controls.tsx`, `share.tsx`, `waiting.tsx`, `waiting-picks.tsx`, `refresh-poller.tsx` (unchanged), `ui.tsx` (T02)

## Design (copied from plan.md)
**`share-controls.tsx`:** the logic (`useSyncExternalStore`, `copy`, `share`, timer, status) and the props are unchanged.
- **Imports:** `PrimaryLink`, `SecondaryButton` from `./ui` (no longer `secondaryButton`).
- **Wrapper:** `<div className="flex w-full flex-col items-center gap-3">` (unchanged).
- **Link:** `<p data-testid="share-link" className="min-h-12 w-full select-all break-all rounded-md bg-surface-sunken px-4 py-3 text-body-sm text-ink">{url ?? " "}</p>`.
- **Copy:** `<SecondaryButton onClick={copy} disabled={!url}>{status === "copied" ? "Copied!" : "Copy link"}</SecondaryButton>`.
- **Copy failure:** `<p role="status" className="text-body-sm text-danger">Couldn&apos;t copy; select the link instead.</p>`. Keep `role="status"` and the straight apostrophe. It's `danger` per R14, although the reference note is `ink-muted` (plan P10).
- **Share:** `{canShare && <SecondaryButton onClick={share}>Share</SecondaryButton>}`.
- **Start:** `{showStart && <PrimaryLink href={`/s/${code}?swipe=1`}>{startLabel}</PrimaryLink>}` (unchanged).

**`share.tsx`:** keep `<div className="flex w-full flex-col items-center gap-6" data-view="share">`. Inside it, `<ScreenHeader emoji="💌" title="Send this to the person you're deciding with." />`, then `<ShareControls code={code} startLabel="Pick what you're into" />`.

**`waiting.tsx`:** keep the fragment.
```
<ScreenHeader emoji="⏳" title="Nice. Waiting for the other person to finish…"
  subtitle={guestJoined ? undefined : "They haven't joined yet. Send them the link:"} />
{!guestJoined && <ShareControls code={code} showStart={false} />}
<RefreshPoller />
```

**`waiting-picks.tsx`:** keep `<div className="flex w-full flex-col items-center gap-6" data-view="waiting_picks">` and the comment.
```
<ScreenHeader emoji="⏳" title={guestJoined ? "Nice. Waiting for the other person to pick…" : "Nice. Now send this to the person you're deciding with."} />
{!guestJoined && <ShareControls code={code} showStart={false} />}
<RefreshPoller />
```

All rendered text must be byte-identical to `main`. `&apos;` becomes `'` (U+0027) in JS strings; the `…` stays U+2026.

## Files
- Modify: `src/app/s/[code]/views/share-controls.tsx`, `share.tsx`, `waiting.tsx`, `waiting-picks.tsx`

## Steps
1. Implement as designed.
2. Run check, test and build.
3. Run the manual checks.

## Tests
No automated test: markup only, with no DOM tooling. T09's scan covers the token rules.

Grep checks (`V='src/app/s/[code]/views'`):
- `grep -nE '(foreground|secondaryButton|Emoji|red-)' "$V/share-controls.tsx" "$V/share.tsx" "$V/waiting.tsx" "$V/waiting-picks.tsx"` prints nothing.
- `grep -c 'data-testid="share-link"' "$V/share-controls.tsx"` prints 1. `grep -c 'data-view=' "$V/share.tsx" "$V/waiting-picks.tsx"` prints 1 for each.
- `grep -c 'RefreshPoller />' "$V/waiting.tsx" "$V/waiting-picks.tsx"` prints 1 for each.
- **Copy is byte-identical (R15).** Each of these prints `1`, which catches `...` typed for `…` (U+2026) and `’` typed for `'`:
  - `grep -cF 'Waiting for the other person to pick…' "$V/waiting-picks.tsx"`
  - `grep -cF "Now send this to the person you're deciding with." "$V/waiting-picks.tsx"`
  - `grep -cF 'Waiting for the other person to finish…' "$V/waiting.tsx"`
  - `grep -cF "They haven't joined yet. Send them the link:" "$V/waiting.tsx"`
  - `grep -cF "Send this to the person you're deciding with." "$V/share.tsx"`
  - `grep -cF "Pick what you're into" "$V/share.tsx"`
  - `grep -cF 'Couldn&apos;t copy; select the link instead.' "$V/share-controls.tsx"`
  - `grep -cF '"Copied!" : "Copy link"' "$V/share-controls.tsx"`
- `grep -rn '’\|\.\.\.' "$V/share-controls.tsx" "$V/share.tsx" "$V/waiting.tsx" "$V/waiting-picks.tsx"` prints nothing, except a `{...props}`-style spread if one exists (none is expected in these files).

**Manual checks** (list them in the PR; local Supabase plus `npm run dev`; light and dark, 375px and 1280px):
1. **AT8 state 3 (share):**
   - 💌 and the heading show at `title` size;
   - the link is in a `surface-sunken` well with 16px corners and 14px text;
   - "Copy link" and "Share" (where the browser has a share sheet) are secondary outline pills;
   - "Pick what you're into" is the only gradient button.
   - Tap "Copy link": it reads "Copied!" for about 2 s.
   - Deny the clipboard permission (or, in Chrome, run DevTools > Console `navigator.clipboard.writeText = () => Promise.reject()` first), then tap it: "Couldn't copy; select the link instead." shows in `danger`.
   - Tapping the link selects it all.
2. **AT8 state 5 (waiting for picks):**
   - Guest not joined: the creator submits picks first. ⏳ "Nice. Now send this to the person you're deciding with." shows with the link box and no gradient button.
   - Guest joined: "Nice. Waiting for the other person to pick…".
   - The screen still turns into the first card within about 3 s once the other person submits.
3. **AT8 state 8 (waiting to finish):**
   - Guest not joined (a legacy deck session, or a creator who finished): the heading, then the `ink-muted` subtitle "They haven't joined yet. Send them the link:", then the link box.
   - Guest joined: heading only.
   - It turns into results once the other person finishes.
4. **AT13:** Tab through the link box. "Copy link", "Share" and the start link each show the focus ring and are at least 48px tall.

## Done when
- [x] `npm test`, `npm run check` and `npm run build` pass
- [x] All grep checks above pass
- [x] One commit on the feature branch: `T06: Share link box and both waiting screens`
- [x] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `refresh-poller.tsx`, polling intervals, `navigator.share` text or error handling.
- `ui.tsx` (T02/T09) and `join.tsx` (T08).

## Notes / blocked reason

Implemented as designed; no deviations. Manual checks (AT8 states 3, 5, 8; AT13) not run here (cloud session, no UI); left for the PR list. share-controls.tsx keeps `&apos;` in JSX as the grep check requires.
