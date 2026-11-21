# T15: Landing area field (UI)

Feature: real-places
Status: done
Model: sonnet
Depends on: T11 (server accepts `area`), T16b; **precondition:** the user has committed the refreshed design snapshot (R41b, D16) and T16b is done (it makes the token parity test green again). If `.claude/features/design-system/reference/` has no place card (with its couldn't-load state), place result row, attribution token and Google Maps logo files, set `Status: blocked` ("waiting for design snapshot") and stop.
Parallel group: E or H (with T10, T14, or with T16; disjoint files)
Covers: AT1, AT2 (UI parts), AT49 (commit order); R1, R2, R7

## Goal
The landing page has the required "Where?" field above Start. It's a single-line text input (max 60), and the server's inline error shows under it with the typed text kept. `StartButton` can carry a hidden `fromCode` (used by results in T18).

## Context to read first
- `CLAUDE.md` (Design system: tokens only, components own their classes, no `className` prop; focus ring is global)
- `.claude/features/design-system/reference/` (`brand-book.md`, `components/TextField.md`, and the refreshed snapshot's notes on inputs if any)
- `.claude/features/real-places/spec.md`: R1, R2, *Proposed copy → Area field, Area errors*, AT1, AT2
- `.claude/features/real-places/plan.md` → *UI* (Landing row)
- `src/app/page.tsx`, `src/app/start-button.tsx`, `src/app/actions.ts` (T11), `src/app/s/[code]/views/text-field.tsx`, `src/app/s/[code]/views/ui.tsx`, `src/app/s/[code]/views/picks-form.tsx` (controlled field after an action error)
- `src/app/design-system-scan.test.ts`

## Design (copied from plan.md)
- **`TextInput`** in `src/app/s/[code]/views/text-field.tsx`: same API and classes as `TextField`, but renders `<input type="text">` (single line). Props: `{ id: string; label: ReactNode; help?: ReactNode; error?: string | null } & Omit<ComponentProps<"input">, "className" | "id" | "aria-describedby" | "type">`.
  - `aria-describedby` lists `${id}-help` and, when `error` is set, `${id}-error`;
  - `aria-invalid` is set when `error` is set;
  - the error is a `<p id={`${id}-error`} role="alert" className="text-body-sm text-danger">`.

  If the refreshed snapshot defines a single-line input, port its classes instead.
- **`src/app/create-form.tsx`** (`"use client"`):
  - `useActionState<CreateState, FormData>(createSession, { error: null })`;
  - a controlled `area` value (`useState("")`, so the text stays after an error);
  - `<TextInput id="area" name="area" label="Where?" placeholder="e.g. Koregaon Park, Pune" help="A city or neighbourhood, not your address." maxLength={60} autoComplete="off" value={area} onChange={…} disabled={pending} error={state.error} />`;
  - then `<PrimaryButton type="submit" disabled={pending}>{pending ? "Starting…" : "Start"}</PrimaryButton>`;
  - **no `required` attribute** (the server's "Add a city or neighbourhood." shows instead, with no Google call). No client-side validation beyond `maxLength`.
- **`src/app/page.tsx`**: replace `<StartButton />` with `<CreateForm />`; the header is unchanged.
- **`src/app/start-button.tsx`**: add an optional `fromCode?: string` prop that renders `<input type="hidden" name="fromCode" value={fromCode} />` inside the form when set. Nothing else changes (results still use it; T18 passes `fromCode`).
- No geolocation, no map, no area anywhere else (R7).

## Files
- Create: `src/app/create-form.tsx`, `src/app/create-copy.test.ts`
- Modify: `src/app/page.tsx`, `src/app/start-button.tsx`, `src/app/s/[code]/views/text-field.tsx`

## Steps
1. Confirm the snapshot precondition (above). Write `create-copy.test.ts`; see it fail.
2. Implement.
3. **Manual** (M1, needs `npm run dev` and local Supabase; with no Google key the lookup "fails" and creates a no-area session, which is fine for steps 1–3):
   1. Landing shows "Where?", the placeholder, the helper text and Start.
   2. Start with the field empty → "Add a city or neighbourhood." under the field; no new `sessions` row.
   3. Paste 80 characters → the field holds 60. Type "a@b.com" and tap Start → "Try a city or neighbourhood (2 to 60 letters).", and the text stays.
   4. (With a real key) "Asdfgh" → "We couldn't find that place. Try a city or neighbourhood."; "10 Downing Street, London" → "That looks like an exact address. Try a neighbourhood or city."; "Koregaon Park, Pune" → the start screen.
   5. Light and dark themes: the input uses tokens (no white box in dark mode).
4. `npm test`, `npm run check`, `npm run build`.

## Tests
`src/app/create-copy.test.ts` (source test, like `picks-copy.test.ts`):
- "AT1: label, placeholder, helper": `create-form.tsx` contains `label="Where?"`, `placeholder="e.g. Koregaon Park, Pune"` and `help="A city or neighbourhood, not your address."`.
- "AT2: maxLength 60": it contains `maxLength={60}`.
- "AT1: no required attribute": it doesn't match `/\brequired\b/`.
- "R7: no location API": it contains no `geolocation`.
- "page uses the form": `src/app/page.tsx` contains `<CreateForm />` and no `<StartButton`.
- "fromCode is a hidden input": `start-button.tsx` contains `name="fromCode"` and `type="hidden"`.
- The existing `design-system-scan.test.ts` must pass (tokens only).

**Manual:** steps 3.1–3.5 above (PR, M1).

## Done when
- [x] The design-snapshot commit exists on this branch before this task's commit (`git log --oneline -- .claude/features/design-system/reference/`)
- [x] `npm run check` passes
- [x] `npm test` passes (including `design-system-scan.test.ts`)
- [x] `npm run build` passes
- [x] One commit on the feature branch: `T15: landing area field (UI)`
- [x] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Server validation and copy strings (T11 owns them in `actions.ts`).
- Results' Swipe again wiring (T18).

## Notes / blocked reason
- Added `TextInput` (single-line, same classes as `TextField`; the snapshot defines no separate input). `StartButton` gained optional `fromCode` hidden input.
- Snapshot commits 6b2cc18 and 7bb1830 precede this commit. check, test (798 pass, incl. design-system-scan) and build pass.
- Manual M1 (3.1 to 3.5) NOT run: no Docker/local Supabase in this environment. Box left unticked for the PR.

- Browser check by the orchestrating session, 2026-11-21 (Playwright, `npm run dev`, local Supabase, no Google key, 390×844; fixtures deleted afterwards). Landing: area field with help text; empty submit shows "Add a city or neighbourhood."; a typed area creates a session (curated, since there's no key). Places share/picks: "Ideas around Koregaon Park", the six places chips, "Pick 3 more". Swipe on a built pool: "1 of 8", couldn't-load cards with Try again on the top card only, Like through all 8, 7 card-route fetches for 8 cards (first two server-rendered), match pop-up. Results: 8 couldn't-load rows with Open in Google Maps. No page errors, and no browser request to any Google host. Found and fixed a results-screen crash (`GoogleLink`'s onPointerDown rendered from a Server Component); regression test `src/app/client-handlers.test.ts`. Not checked here: real Google content (photos, attribution, ratings), dark mode, and screen-reader output; those stay in the PR's manual list.
