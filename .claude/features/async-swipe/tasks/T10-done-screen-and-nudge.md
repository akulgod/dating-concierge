# T10: Done screen, nudge and results nudge

Feature: async-swipe
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T09
Covers: AT3 (copy), AT26 (props), AT29 (manual), AT30, AT31 (render), AT32, AT36 (copy scan), AT45 (manual)

## Goal
The done screen shows the share link while the guest hasn't joined, otherwise "They haven't finished yet." plus **Nudge them**; the last finisher's results show **Tell them the results are in**. The nudge uses Web Share, falling back to the clipboard, and never talks to our server.

## Context to read first
- `CLAUDE.md` (Design system; principle 7 analytics; "Never console.error in preferences code" spirit applies to the nudge: log nothing)
- `.claude/features/async-swipe/spec.md` (R13–R18, R20, *Proposed copy*, AT26, AT29–AT32)
- `src/app/s/[code]/views/share-controls.tsx` (copy its `useSyncExternalStore` origin/canShare pattern, link-box classes, 2 s timer)
- `src/app/s/[code]/views/waiting.tsx`, `results.tsx`, `ui.tsx` (`PrimaryButton`, `SecondaryButton`, `ScreenHeader`), `refresh-poller.tsx`
- `src/app/s/[code]/page.tsx` (after T09)
- `src/app/s/[code]/views/async-swipe-copy.test.ts` (from T09; extend it)

## Design (copied from plan.md)
**`src/lib/core/nudge.ts`** (new):
```ts
export const NUDGE_DONE_MESSAGE = "I'm done, your turn:";
export const NUDGE_RESULTS_MESSAGE = "Our results are in:";
/** Clipboard text: message, one space, link. */
export function nudgeText(message: string, url: string): string;
```

**`src/app/s/[code]/views/nudge-button.tsx`** (new, `"use client"`): props `{ code: string; label: string; message: string; variant: "primary" | "secondary" }`.
- `url = origin === null ? null : \`${origin}/s/${code}\``, origin and `canShare` via `useSyncExternalStore` exactly as in `share-controls.tsx`.
- Click (button disabled while `url` is null): if `canShare` → `await navigator.share({ title: "Swipe it out", text: message, url })`; resolve → done; reject with `DOMException` named `AbortError` → do nothing; any other rejection → fall through to copy. Copy: `await navigator.clipboard.writeText(nudgeText(message, url))` → status `copied` for 2000 ms, rendering `<p role="status" className="text-body-sm text-ink-muted">Copied! Paste it in your chat.</p>`; failure → status `failed`, rendering `<p role="status" className="text-body-sm text-danger">Couldn&apos;t copy; select the link instead.</p>` and the link in a `<p data-testid="nudge-link">` with the same classes as `share-controls.tsx`'s link box.
- `variant` picks `PrimaryButton` or `SecondaryButton`. No `console.*`, `fetch`, server action import, or analytics.

**Done screen `src/app/s/[code]/views/waiting.tsx`** — props stay exactly `{ code: string; guestJoined: boolean }` (R15: depends only on whether the guest joined). Wrapper `<div className="flex w-full flex-col items-center gap-6" data-view="waiting">`.
- `!guestJoined`: `ScreenHeader` emoji `✅`, title "You're done. Now send this to the person you're deciding with.", subtitle "Come back to this link on this browser to see what you both liked."; `<ShareControls code={code} showStart={false} />` (Copy link + Share with its existing text); `<RefreshPoller />`. No status line.
- `guestJoined`: `ScreenHeader` emoji `✅`, title "You're done.", subtitle "They haven't finished yet."; `<p className="text-body text-ink-muted">Come back to this link on this browser to see what you both liked.</p>`; `<NudgeButton code={code} label="Nudge them" message={NUDGE_DONE_MESSAGE} variant="primary" />`; `<RefreshPoller />`.

**Results `src/app/s/[code]/views/results.tsx`**: `ResultsView({ code, matches, nearMisses, nudge }: { code: string; matches: DeckActivity[]; nearMisses: DeckActivity[]; nudge: boolean })`. When `nudge`, render `<NudgeButton code={code} label="Tell them the results are in" message={NUDGE_RESULTS_MESSAGE} variant="secondary" />` after the lists (after the near-miss note when shown) and before the `StartButton`, in both the matches and the no-match branches. Everything else unchanged.

**Page**: `<ResultsView code={code} matches={matchCards} nearMisses={nearMissCards} nudge={state.finishedLast} />`; the `waiting` case stays `<WaitingView code={code} guestJoined={state.participants.some((p) => p.role === "guest")} />`.

## Files
- Create: `src/lib/core/nudge.ts`, `src/lib/core/nudge.test.ts`
- Create: `src/app/s/[code]/views/nudge-button.tsx`
- Modify: `src/app/s/[code]/views/waiting.tsx`, `results.tsx`, `page.tsx`
- Modify: `src/app/s/[code]/views/async-swipe-copy.test.ts`

## Steps
1. Write `nudge.test.ts` and the new copy-test cases; see them fail.
2. Implement `nudge.ts`, `nudge-button.tsx`, then the views and page; green.
3. `npm run build`; if you can, run plan.md M2, M3, M7, M8 locally.

## Tests
File `src/lib/core/nudge.test.ts`:
- **"AT30: done message and link"**: `nudgeText(NUDGE_DONE_MESSAGE, "https://x.test/s/abcDEF1234")` → `"I'm done, your turn: https://x.test/s/abcDEF1234"`.
- **"AT30: results message"**: `nudgeText(NUDGE_RESULTS_MESSAGE, url)` → `"Our results are in: " + url`.
- **"AT30: the message is a constant"**: `nudgeText.length === 2`; the module exports only the two constants and `nudgeText` (`Object.keys(await import("./nudge"))` sorted equals `["NUDGE_DONE_MESSAGE","NUDGE_RESULTS_MESSAGE","nudgeText"]`).

File `src/app/s/[code]/views/async-swipe-copy.test.ts` (add):
- **"AT3: done screen copy without a guest"**: `waiting.tsx` contains "You're done. Now send this to the person you're deciding with.", "Come back to this link on this browser to see what you both liked." and `<ShareControls code={code} showStart={false} />`.
- **"R15/D16: done screen copy with a guest"**: contains `"You're done."`, `"They haven't finished yet."` exactly once, `label="Nudge them"`, `NUDGE_DONE_MESSAGE`.
- **"AT26: the done screen depends only on code and guestJoined"**: `waiting.tsx` contains `export function WaitingView({ code, guestJoined }: { code: string; guestJoined: boolean })`; doesn't match `/round|finishedAt|participants|swipe|count|deck/i` outside import lines; `page.tsx` contains `<WaitingView code={code} guestJoined={state.participants.some((p) => p.role === "guest")} />`.
- **"AT31: results nudge only when finishedLast"**: `page.tsx` contains `nudge={state.finishedLast}`; `results.tsx` contains `{nudge && (` (or `nudge ?`) guarding `label="Tell them the results are in"` and `NUDGE_RESULTS_MESSAGE`.
- **"AT32/R18: the nudge never talks to anyone"**: `nudge-button.tsx` doesn't match `/console\.|fetch\(|@vercel\/analytics|track\(|from "\.\.\/actions"|"use server"/`; it contains `navigator.share(` and `navigator.clipboard.writeText(` and `AbortError`.
- **"AT36/R20: no attribution wording anywhere in the session screens"**: for every non-test `.ts`/`.tsx` under `src/app/s/[code]/` (use `readdirSync(dir, { recursive: true })`), none matches `/their picks|their deck|they chose|picked for you/i`.

Manual (flag for the PR; plan.md M2, M3, M7, M8):
- **AT29**: phone, done screen with guest joined → tap Nudge them → share sheet with "I'm done, your turn:" and the link; cancel → no error text.
- **AT30**: desktop browser without Web Share → "Copied! Paste it in your chat."; paste → "I'm done, your turn: <link>". Deny clipboard permission → "Couldn't copy; select the link instead." and the link.
- **AT32**: devtools network tab open while tapping either nudge → no request.
- **AT45 / M7** and **AT31 / M3** as in plan.md.

## Done when
- [ ] `npx vitest run src/lib/core/nudge.test.ts src/app/s/[code]/views/` passes
- [ ] `npm run check`, `npm test` and `npm run build` pass
- [ ] One commit on the feature branch: `T10: done screen, nudge and results nudge`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Changing `ShareControls` (the not-joined done screen reuses it as is).
- Any analytics event, server action, or stored nudge state.

## Notes / blocked reason
Manual checks (AT29, AT30 browser, AT32, AT45/M7, AT31/M3) not run here; flag for the PR. The done screen is now wrapped in a div with data-view="waiting". Results nudge is inline in both branches of results.tsx so the copy test sees the guard.
