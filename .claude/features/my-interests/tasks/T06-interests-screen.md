# T06: My interests screen

Feature: my-interests
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T05
Covers: P4 (read-failure view), AT1, AT6, AT13, AT15, AT17, AT18 (UI parts; manual checks run in T07)

## Goal
`/account/interests` renders: loading, unavailable, couldn't load (retry to this screen), signed out, and signed in with six tap-to-pick tiles, Save, and the saved, cleared and failed notices.

## Context to read first
- `CLAUDE.md` (Design system: tokens only, components, no `className` props; Next 16 gotchas: `cacheComponents`, Suspense, "use client" for `on*` props, refs for rapid input, "Navigated-away pages stay in the DOM")
- `.claude/features/my-interests/spec.md` R1, R2, R5–R13, R15, *Proposed copy*
- `src/app/account/page.tsx` (the shell to copy), `src/app/account/views/*.tsx`
- `src/app/account/views/password-form.tsx` (the `busy` ref + `guardSubmit` pattern)
- `src/app/s/[code]/views/picks-form.tsx` (`PLACES_CHIPS_UI`, the tile grid), `pick-tile.tsx`, `ui.tsx`
- `src/app/account/account-copy.test.ts` (banned words apply to every file under `src/app/account`: don't use "sign up", "register", "otp", "phone", "apple", …)
- `src/lib/core/interests.ts`, `src/app/account/interests/actions.ts`, `src/lib/auth/interests.ts`

## Design (copied from plan.md)
- **`src/app/account/interests/page.tsx`**: the same static shell as `src/app/account/page.tsx` (`<main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center"><div className="flex w-full max-w-sm flex-col items-center gap-6"><Suspense fallback={<p className="text-body text-ink-muted">Loading…</p>}>…`). `export const metadata = { title: "My interests · Swipe it out" }`. The async `InterestsScreen` in the same file does `const v = await loadInterestsView()` and switches:
  - `unavailable` → `<UnavailableView />`;
  - `unreachable` → `<UnreachableView retryHref={INTERESTS_PATH} />`;
  - `load_failed` → `<InterestsLoadFailedView />`;
  - `signed_out` → `<SignedOutView googleFailed={false} />`;
  - `signed_in` → `<InterestsView saved={v.selected} />`.

  No `'use cache'` anywhere.
- **`src/app/account/views/unreachable.tsx`**: add the prop `{ retryHref = "/account" }: { retryHref?: "/account" | "/account/interests" }`; the link becomes `<PrimaryLink href={retryHref} prefetch={false}>Try again</PrimaryLink>`. Nothing else changes. Update the existing test `couldn't check: copy and retry` in `src/app/account/account-copy.test.ts`: replace the needle `'href="/account"'` with `'retryHref = "/account"'` and `"href={retryHref}"`. Keep all its other assertions.
- **`src/app/account/interests/load-failed.tsx`** (Server Component, no `on*` props; P4, user decision): `export function InterestsLoadFailedView()` renders:
  ```tsx
  <>
    <ScreenHeader title="My interests" />
    <p role="alert" className="text-body text-ink">{"Couldn't load your interests right now. Please try again."}</p>
    <PrimaryLink href="/account/interests" prefetch={false}>Try again</PrimaryLink>
    <Link href="/account" prefetch={false} className="text-body-sm text-ink-muted underline underline-offset-4">Back to your account</Link>
  </>
  ```
  No tiles, no form, no cookie access.
- **`src/app/account/interests/interests-view.tsx`** (Server Component, no `on*` props):
  ```tsx
  <>
    <ReloadOnRestore />
    <ScreenHeader title="My interests" subtitle="Tap what you're into. We'll use it for quick plans later." />
    <InterestsForm saved={saved} />
    <Link href="/account" prefetch={false} className="text-body-sm text-ink-muted underline underline-offset-4">Back to your account</Link>
  </>
  ```
- **`src/app/account/interests/interests-form.tsx`** (`"use client"`):
  - `const TILES: readonly { id: InterestId; emoji: string; label: string }[] = [` with one line per tile, exactly in this form: `{ id: "eat", emoji: "🍜", label: "Eat" }`, `{ id: "drinks", emoji: "🍸", label: "Drinks" }`, `{ id: "coffee", emoji: "☕", label: "Coffee" }`, `{ id: "games", emoji: "🎳", label: "Games" }`, `{ id: "parks", emoji: "🌳", label: "Parks" }`, `{ id: "museums", emoji: "🖼️", label: "Museums" }`.
  - `export function InterestsForm({ saved }: { saved: InterestId[] })`.
  - `const [selected, setSelected] = useState<Set<InterestId>>(() => new Set(saved));`
  - `const [dismissed, setDismissed] = useState<InterestsSaveState>(INTERESTS_IDLE);`
  - `const saveAndSync = async (prev: InterestsSaveState, fd: FormData): Promise<InterestsSaveState> => { const r = await saveInterests(prev, fd); if (r.kind === "saved") setSelected(new Set(r.selected)); if (r.kind === "cleared") setSelected(new Set()); return r; };`
  - `const [state, formAction, pending] = useActionState(saveAndSync, INTERESTS_IDLE);`
  - `const busy = useRef(false); useEffect(() => { if (!pending) busy.current = false; }, [pending]); const guard = (e: FormEvent<HTMLFormElement>) => guardSubmit(busy, e);`
  - `function toggle(id) { setDismissed(state); const next = new Set(selected); if (!next.delete(id)) next.add(id); setSelected(next); }`
  - Markup:
    ```tsx
    <form action={formAction} onSubmit={guard} className="flex w-full flex-col gap-6">
      <div role="group" aria-label="Interests" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {TILES.map(({ id, emoji, label }) => (
          <PickTile key={id} emoji={emoji} label={label} selected={selected.has(id)} disabled={pending} onToggle={() => toggle(id)} />
        ))}
      </div>
      {TILES.filter((t) => selected.has(t.id)).map((t) => (
        <input key={t.id} type="hidden" name={INTEREST_FIELD} value={t.id} />
      ))}
      <PrimaryButton type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</PrimaryButton>
      <p role="status" aria-live="polite" className="text-body-sm text-ink-muted">
        {notice === "saved" ? "Saved." : notice === "cleared" ? "Interests cleared." : ""}
      </p>
      {notice === "failed" && (
        <p role="alert" className="text-body-sm text-danger">{"Couldn't save. Please try again."}</p>
      )}
    </form>
    ```
    where `const notice = saveNotice(state, dismissed);`.
  - Imports: `PickTile` from `@/app/s/[code]/views/pick-tile`, `PrimaryButton` from `@/app/s/[code]/views/ui`, `guardSubmit` from `@/lib/core/account-client`, `saveInterests` from `./actions`, the rest from `@/lib/core/interests` (runtime) and type-only imports. **No** import of `@/lib/core/account` (it pulls `node:crypto`), `@/lib/auth` or `@/lib/db` (the `accounts-privacy` scan).
  - No text input, `TextInput`, `TextField` or `<textarea>` (R6).

## Files
- Create: `src/app/account/interests/page.tsx`, `src/app/account/interests/load-failed.tsx`, `src/app/account/interests/interests-view.tsx`, `src/app/account/interests/interests-form.tsx`, `src/app/account/interests/interests-copy.test.ts`
- Modify: `src/app/account/views/unreachable.tsx`, `src/app/account/account-copy.test.ts` (the one needle above)

## Steps
1. Write `interests-copy.test.ts` and the `account-copy.test.ts` needle change. Watch them fail.
2. Implement the files.
3. `npm run check`, `npm test`, `npm run build`.
4. Quick look in `npm run dev` at `/account/interests` signed out (the signed-out view) and signed in (the tiles). The full manual checks are in T07.

## Tests
File `src/app/account/interests/interests-copy.test.ts` (source tests reading files with `readFileSync`):
- "AT1: six tiles match the picks screen": for each of `["eat","🍜","Eat"]`, `["drinks","🍸","Drinks"]`, `["coffee","☕","Coffee"]`, `["games","🎳","Games"]`, `["parks","🌳","Parks"]`, `["museums","🖼️","Museums"]`, the string `` `id: "${id}", emoji: "${emoji}", label: "${label}"` `` appears in both `interests-form.tsx` and `src/app/s/[code]/views/picks-form.tsx`, and in the same order in `interests-form.tsx`. The ids in order equal `[...INTEREST_IDS]`.
- "AT1/R6: no text input": `interests-form.tsx` and `interests-view.tsx` contain none of `TextInput`, `TextField`, `<textarea`, `type="text"`, `contentEditable`. Every `<input` in `interests-form.tsx` is followed by `type="hidden"`.
- "AT6: tiles are PickTile buttons": `interests-form.tsx` imports `PickTile` from `@/app/s/[code]/views/pick-tile` and renders `<PickTile`. `pick-tile.tsx` still contains `aria-pressed={selected}` and `type="button"`.
- "copy": `interests-view.tsx` contains `title="My interests"`, `Tap what you're into. We'll use it for quick plans later.`, `Back to your account`, `href="/account"` and `prefetch={false}`. `interests-form.tsx` contains `"Save"`, `"Saving…"`, `"Saved."`, `"Interests cleared."`, `Couldn't save. Please try again.`, `role="status"`, `role="alert"`. `page.tsx` contains `My interests · Swipe it out`.
- "AT13/AT17: failure copy only for failed": `interests-form.tsx` contains `notice === "failed" &&`, and the `"Saved."` text appears only inside the `notice === "saved"` branch (the substring `notice === "saved" ? "Saved."`).
- "AT15: ref guard and disabled tiles": `interests-form.tsx` contains `const busy = useRef(false);`, `guardSubmit(busy, e)`, `<form action={formAction} onSubmit={guard}`, matches `/if \(!pending\) busy\.current = false;/`, and contains `disabled={pending}` at least twice (tiles and button).
- "R13: the screen shows what was stored": `interests-form.tsx` contains `if (r.kind === "saved") setSelected(new Set(r.selected));`, `if (r.kind === "cleared") setSelected(new Set());` and `setDismissed(state)` inside `toggle`.
- "R2/R5: page views": `page.tsx` contains `loadInterestsView()`, `<UnavailableView />`, `<UnreachableView retryHref={INTERESTS_PATH} />`, `<SignedOutView googleFailed={false} />`, `<InterestsLoadFailedView />` and `<InterestsView saved={v.selected} />`, has `<Suspense`, and contains no `use cache`.
- "P4: load-failed copy and retry": `load-failed.tsx` contains `Couldn't load your interests right now. Please try again.`, `role="alert"`, `href="/account/interests"`, `prefetch={false}`, `Try again`, `Back to your account`, and none of `<form`, `PickTile`, `cookies`, `"use client"`. `page.tsx` contains `<InterestsLoadFailedView />`. The interests screen never shows the account copy for a read failure: `load-failed.tsx` doesn't contain `Couldn't load your account`.
- "AT18: reloads on restore": `interests-view.tsx` contains `<ReloadOnRestore />`.
- "client-safe imports": `interests-form.tsx` starts with `"use client"` and doesn't contain `@/lib/core/account"`, `@/lib/auth`, `@/lib/db`, `console.`, `searchParams` or `localStorage`.

In `src/app/account/account-copy.test.ts`: only the needle change above. Every other test in that file must still pass, including the banned-word scan, which now also covers the new files.

The existing scans `src/app/client-handlers.test.ts`, `src/app/design-system-scan.test.ts` and `src/app/accounts-privacy.test.ts` must pass unchanged.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] `npm run build` passes
- [ ] One commit on `feat/my-interests`: `T06: My interests screen`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The "My interests" link on the account page (T07).
- Changing `PickTile`, `picks-form.tsx` or any session view.
- Any change to the sign-in flows' redirect target (sign-in from this screen lands on `/account`, decision P3).

## Notes / blocked reason
