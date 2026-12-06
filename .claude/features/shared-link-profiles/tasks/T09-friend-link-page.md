# T09: Friend link page

Feature: shared-link-profiles
Status: done
Model: sonnet
Depends on: T08
Covers: AT10, AT11, AT12, AT13, AT15, AT18 (page); manual M2, M3, M5

## Goal
`/f/<code>` works with no account or cookie: the consent text, 6 tiles (none selected), Save, Remove my answers with a confirmation, and one "doesn't work" screen for every dead link.

## Context to read first
- `CLAUDE.md` (Next 16 gotchas: `cacheComponents`, `params` only inside `<Suspense>`, never `'use cache'` on per-person views, `"use server"` exports only async functions, ref guards, client handlers must be `"use client"`, client modules never reach `node:crypto`; Design system)
- `src/app/s/[code]/page.tsx` (static shell + Suspense), `src/app/s/[code]/views/dead-end.tsx`
- `src/app/account/interests/interests-form.tsx` and `src/app/account/profiles/profile-editor.tsx` (tile list, hidden fields, `useActionState`)
- `src/app/s/[code]/views/pick-tile.tsx`, `ui.tsx` (`ScreenHeader`, `PrimaryButton`, `SecondaryButton`, `DangerButton`)
- `src/lib/flows/friend-link.ts`, `src/lib/db/friend-link.ts` (T08), `src/lib/core/profile-links.ts` (T03)

## Design (copied from plan.md)
`src/app/f/[code]/page.tsx` (server component, no directive):
- `export const metadata: Metadata = { robots: { index: false, follow: false } };` (title stays the layout's "Swipe it out").
- `export default function FriendLinkPage({ params }: PageProps<"/f/[code]">)` renders `<main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center"><div className="flex w-full max-w-sm flex-col items-center gap-6"><Suspense fallback={<p className="text-body text-ink-muted">Loading…</p>}><FriendLinkScreen params={params} /></Suspense></div></main>`.
- `async function FriendLinkScreen({ params })`: `const { code } = await params; const v = await loadFriendLink({ hash: hashToken, check: checkProfileLink, log: logEvent }, code);` then `open` → `<FriendLinkForm code={code} />`; `gone` → `<LinkGone />`; `failed` → `<p role="alert" className="text-body text-ink">This page didn't load. Try again in a moment.</p>`.
- Never `cookies()`, `headers()`, `'use cache'`, `searchParams`, `@/app/shell`, `@/lib/auth`.

`src/app/f/[code]/link-gone.tsx` (no directive): `export function LinkGone() { return <p className="text-body text-ink">This link doesn&apos;t work any more. Ask your friend for a new one.</p>; }`.

`src/app/f/[code]/actions.ts` (`"use server"`, exactly one export):
```ts
export async function friendLinkAction(_prev: FriendLinkState, formData: FormData): Promise<FriendLinkState> {
  return handleFriendLink(
    { hash: hashToken, save: saveProfileLink, remove: removeProfileLink, log: logEvent },
    { op: formData.get(FRIEND_LINK_FIELDS.op), code: formData.get(FRIEND_LINK_FIELDS.code),
      interests: formData.getAll(FRIEND_LINK_FIELDS.interest) },
  );
}
```
No `cookies`, `headers`, `redirect`, `refresh`, `revalidate*`, `console`.

`src/app/f/[code]/friend-link-form.tsx` (`"use client"`):
```tsx
export function FriendLinkForm({ code }: { code: string })
```
- `const TILES` = the same 6 `{ id, emoji, label }` entries as `profile-editor.tsx` (eat 🍜 Eat, drinks 🍸 Drinks, coffee ☕ Coffee, games 🎳 Games, parks 🌳 Parks, museums 🖼️ Museums).
- `useState<Set<PlacesChipId>>(() => new Set())`: **always empty at first** (never pre-selected). `confirming` boolean state.
- `useActionState(run, FRIEND_LINK_IDLE)`; `run` wraps `friendLinkAction` in try/catch → `{ kind: "failed" }`. A local `busy` ref guard (`if (busy.current) { e.preventDefault(); return; } busy.current = true;` reset when `pending` turns false). Do **not** import `@/lib/core/account*`.
- Final states replace everything:
  - `saved` → `<p role="status" className="text-body text-ink">{savedMessage(state.until)}</p>`.
  - `removed` → `<p role="status" className="text-body text-ink">Your answers are removed.</p>`.
  - `gone` → `<LinkGone />`.
- Otherwise:
  - `<ScreenHeader title="A friend wants to know what you enjoy" />`.
  - `<p className="text-body text-ink-muted">Tap the things you like doing. The friend who sent this link will see your picks and use them to suggest plans. You don't need an account. You can change or remove your picks with this link while it works.</p>`.
  - If `confirming`: `<p className="text-body text-ink">Remove your answers? Your friend's list will no longer include them, and this link will stop working.</p>` and a form (`action={formAction}`, guard) with hidden `op=remove` and `code`, `<DangerButton type="submit">Remove</DangerButton>`, `<SecondaryButton type="button" onClick={() => setConfirming(false)}>Cancel</SecondaryButton>`.
  - Else a form (`action={formAction}`, guard, `className="flex w-full flex-col gap-4 text-left"`): `<div role="group" aria-label="Interests" className="grid grid-cols-2 gap-3 sm:grid-cols-3">` of `PickTile`s, one hidden `interest` input per selected tile (in `TILES` order), hidden `op=save` and `code`, the alert line, `<PrimaryButton type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</PrimaryButton>`, then outside that form a text button "Remove my answers" (`className="min-h-12 px-2 text-body-sm text-ink-muted underline underline-offset-4"`, `onClick={() => setConfirming(true)}`).
  - Alert (`<p role="alert" className="text-body-sm text-danger">`): `pick_one` → "Pick at least one."; `limited` → "Too many tries. Try again later."; `invalid` / `failed` → "That didn't save. Try again." (When a `failed` comes back from a remove, show it under the form and leave `confirming` false.)
- No name, no nav, no link anywhere on the page; no `router`, `history.`, `document.title`, storage or `console`.

## Files
- Create: `src/app/f/[code]/page.tsx`, `src/app/f/[code]/actions.ts`, `src/app/f/[code]/friend-link-form.tsx`, `src/app/f/[code]/link-gone.tsx`, `src/app/f/[code]/friend-link-page.test.ts`

## Steps
1. Write `friend-link-page.test.ts` (source tests); see it fail.
2. Implement. `npx vitest run src/app`; `npm run check`; `npm test`; `npm run build`.
3. Run manual checks M2, M3 and M5 from `plan.md` locally if you can (make an ask through the UI from T07, or insert a profile and link with psql using `encode(sha256(convert_to('<code>','UTF8')),'hex')`); otherwise leave them for the PR.

## Tests
`src/app/f/[code]/friend-link-page.test.ts` (read files with `readFileSync(new URL(p, import.meta.url))`):
- "AT10 page shell": `page.tsx` contains `<Suspense`, `robots: { index: false, follow: false }`, `loadFriendLink(`, `<FriendLinkForm code={code} />`, `<LinkGone />`, "This page didn't load. Try again in a moment."; does not contain `use cache`, `cookies(`, `headers(`, `searchParams`, `@/app/shell`, `AppNav`, `@/lib/auth`.
- "AT10 consent and controls": `friend-link-form.tsx` starts with `"use client"` and contains "A friend wants to know what you enjoy", the full consent sentence above, `>Save<` or `"Save"`, "Remove my answers", "Remove your answers? Your friend's list will no longer include them, and this link will stop working.", `DangerButton`, "Cancel", "Your answers are removed.", `savedMessage(state.until)`, "Pick at least one.", "Too many tries. Try again later.".
- "AT12 nothing pre-selected": `friend-link-form.tsx` contains `useState<Set<PlacesChipId>>(() => new Set())` and the component's props type is exactly `{ code: string }` (no interests prop).
- "AT18 one dead-link screen": `link-gone.tsx` contains "This link doesn&apos;t work any more. Ask your friend for a new one." and no other text node; the form renders `<LinkGone />` for `gone`.
- "the action": `actions.ts` starts with `"use server"`, has exactly one export `export async function friendLinkAction(`, reads fields only via `FRIEND_LINK_FIELDS`, and contains none of `cookies`, `headers`, `redirect`, `refresh`, `revalidate`, `console.`, `@/lib/auth`.
- "no name, account or session": none of the four source files contains `name:`, `account` (case-insensitive, except inside the consent text "You don't need an account." — assert the only case-insensitive `account` occurrence in the form is that sentence), `@/lib/core/account`, `@/lib/session-view`, `@/lib/participant`, `@/app/s/[code]/actions`, `@/app/actions`; imports from `@/app/s/[code]/views/` are only `ui` and `pick-tile`.

Manual (for the PR): M2, M3, M5 from `plan.md`.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` and `npm run build` pass
- [ ] One commit on `feat/shared-link-profiles`: `T09: Friend link page`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- `next.config.ts` headers, analytics masking and separation scans (T10).

## Notes / blocked reason
Done. Deviations: the page's "didn't" is written `didn&apos;t` (JSX lint), and the matching test asserts that form. The form uses a local busy-ref guard (no account imports). Manual M2, M3, M5 not run (left for the PR). Lint shows 12 pre-existing warnings, no errors.
