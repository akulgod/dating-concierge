# T01: V2 check: moved rows make no request; remember failed row photos

Feature: plan-swap
Status: done <!-- todo → in-progress → done | blocked -->
Model: opus <!-- investigation in a real browser whose result the plan can't predict; judging whether a request is a re-fetch needs care -->
Depends on: none
Covers: V2 (spec *Verify before building*); part of AT8, AT14

## Goal
Settle V2 before any UI is built: confirm that a server-rendered result row (with `PlacePhoto` and `GoogleLink` inside) moved by client state between an `<ol>` item and a `<ul>` item makes no network request and no server render. Commit one small hardening: a row photo that failed to load stays failed when its row remounts, so a move never retries it.

## Context to read first
- `CLAUDE.md` (Next 16 gotchas, design system, "Navigated-away pages stay in the DOM")
- `src/app/s/[code]/views/place-photo.tsx` (the component to change)
- `src/app/s/[code]/views/results.tsx` (`PlaceRow`, server-rendered, passes `PlacePhoto` and `GoogleLink`)
- `.claude/features/plan-swap/plan.md` (*Decisions & risks*: D-S2, V2 fallback F1)
- `node_modules/next/dist/docs/` if unsure about Route Handlers under Cache Components

## Design (copied from plan.md)
- **D-S2:** rows are rendered once on the server and passed to a client component as `ReactNode` props; the client moves them between the plan's `<ol>` and the "Also a match" `<ul>`. React remounts a row moved to a new parent, re-creating its `<img>`. The HTML image rules reuse an image the same document already loaded even when it isn't cacheable (our photo route sends `private, no-store`); this task checks that in Chromium.
- **Failed row photos:** in `place-photo.tsx`, add a module-level `const failedRowSrcs = new Set<string>()`. For `size === "row"` only: the initial `failed` state is `src !== null && failedRowSrcs.has(src)` (lazy `useState` initialiser), and `onError` adds `src` to the set before setting `failed`. Card-size behaviour is unchanged (Try again on swipe cards must still be able to show a photo).
- **Fallback F1 (only if the check fails):** `PlacePhoto` (row size) keeps each loaded `<img>` element in a module-level map by `src` and re-attaches that element on remount. Do **not** build it here; report and set `blocked`.

## Files
- Modify: `src/app/s/[code]/views/place-photo.tsx`
- Create: `src/app/s/[code]/views/place-photo.test.ts`
- Temporary, never committed (delete before committing): `src/app/v2-check/page.tsx`, `src/app/v2-check/mover.tsx`, `src/app/v2-check/img/[n]/route.ts`
- Modify: this task file (record results under *Notes*)

## Steps
1. Write the source test below; see it fail.
2. Change `place-photo.tsx` as designed; see the test pass.
3. Build the temporary harness (no new dependency):
   - `img/[n]/route.ts`: `GET` returns a valid 1×1 PNG (bytes inline) with `Cache-Control: private, no-store` for `n` = `1` or `2`, and a 404 for `n` = `bad`. It logs one line per request, `v2-img <n>` (harness only; it's deleted).
   - `page.tsx` (Server Component, no cookies or params, so it can render statically): builds two row elements in the same shape as `PlaceRow` (a `div` with `PlacePhoto` `size="row"` and a `GoogleLink`) for `src` `/v2-check/img/1` and `/v2-check/img/2`, and a third with `/v2-check/img/bad`, and passes them as a `rows` prop (`Record<string, ReactNode>`) to `Mover`.
   - `mover.tsx` (`"use client"`): renders an `<ol>` with one `<li>` holding the row whose id is in state, and a `<ul>` with the others in `<li>`s. A `setInterval` (every 700 ms, 6 times, cleared on unmount) rotates which id is in the `<ol>`, so every row moves between parents several times with no clicks. After the 6th move it sets `document.title = "v2-done"`.
4. Run `npm run dev`. Find a headless Chromium already on the machine (`which chromium chromium-browser google-chrome google-chrome-stable`, `ls ~/.cache/ms-playwright`). Don't install anything. Load `http://localhost:3000/v2-check` with e.g. `--headless=new --virtual-time-budget=10000 --dump-dom` and confirm the dumped DOM has `<title>v2-done</title>`, or drive it any equivalent way.
5. From the dev-server log, count requests: `v2-img 1` and `v2-img 2` exactly once each; `v2-img bad` exactly once (the failed-photo memory); no further `GET /v2-check` page or RSC request after the first load.
6. Delete `src/app/v2-check/` entirely and confirm `git status` shows only the two files in *Files* (plus this task file).
7. Record the browser, version, counts and verdict under *Notes*.
   - **Pass:** commit and set `Status: done`.
   - **Re-request seen:** commit the hardening anyway, set `Status: blocked` with the counts. The senior-developer adds the F1 task before T04.
   - **No headless browser available:** commit the hardening, set `Status: blocked`, reason "V2 needs a local browser", and paste steps 3–5 under *Notes* so the user can run them locally (`npm run dev`, open `/v2-check` in Chrome with DevTools Network open, Preserve log on, count image requests). T02 and T03 are not affected.

## Tests
- `src/app/s/[code]/views/place-photo.test.ts`, test "a failed row photo stays failed when its row remounts" (source test, reads `place-photo.tsx` with `readFileSync` like `plan-copy.test.ts`):
  - contains `const failedRowSrcs = new Set<string>()` at module level (before `export function PlacePhoto`);
  - contains `failedRowSrcs.has(src)` inside a `useState(() =>` initialiser;
  - contains `failedRowSrcs.add(src)`;
  - the `has`/`add` uses are guarded by `size === "row"` (assert the substring `size === "row"` appears and both calls follow it in the file);
  - still starts with `"use client"`, and still contains `setFailed(true)`.
- Manual-scripted (V2), steps 3–5 above. Expected: each image URL requested once across 6 moves, the failing one once, no extra page/RSC request. Record the result; it goes in the PR's V2 line.

## Done when
- [x] `npm run check` passes
- [x] `npx vitest run "src/app/s/[code]/views/place-photo.test.ts"` and `npm test` pass
- [x] `src/app/v2-check/` doesn't exist
- [x] One commit on the feature branch: `T01: V2 check: moved rows make no request; remember failed row photos`
- [x] This file's `Status:` set to `done` (or `blocked` with the reason and counts below)

## Out of scope
- Any swap UI, core rule or change to `results.tsx` (T02–T04).
- Building fallback F1 (only after the user's answer, as its own task).
- Changing the photo route's cache headers (Google content must not be cached).
- Adding Playwright or any other dependency.

## Notes / blocked reason
**V2: pass** (2026-11-25). Headless Chromium 158.0.8127.36 (Playwright's bundled build, already on the machine), `npm run dev`, harness as in steps 3–5. Requests were counted from both the browser's request events and the dev-server log.
- Final result (3 runs, plus 1 run with the 404 delayed 1.5 s so it lands after hydration): `img/1` ×1, `img/2` ×1, `img/bad` ×1, one `GET /v2-check` document, no RSC or other `/v2-check` request. Title `v2-done` reached after all 6 moves. Each row moved between the `<ol>` and the `<ul>` (remounted) several times. A loaded `private, no-store` photo was never re-requested on a remount, so F1 isn't needed.
- First run, with only the designed hardening: `img/bad` ×2. Its 404 arrived before hydration (~100 ms), so React never ran `onError`. The second request came when that row first moved (step 2), and later moves made none. **Deviation (small, in `place-photo.tsx` only):** row images also get a ref callback that calls the same `fail()` when the element is already `complete` with `naturalWidth === 0`, so a failure before hydration is remembered too. Card size gets no ref and still never uses the set. Added a second test, "a row photo that failed before hydration is remembered too".
- Side effect for the reviewer: a row photo that fails before hydration now shows the emoji tile instead of a broken image (rows only).
- Not checked here: Safari and Firefox (M6 in T04). Harness `src/app/v2-check/` deleted; nothing else touched.
