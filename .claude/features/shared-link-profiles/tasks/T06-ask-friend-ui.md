# T06: Ask a friend and the link panel

Feature: shared-link-profiles
Status: todo <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T05
Covers: AT1, AT3 (UI parts)

## Goal
Two client components exist for Friends & groups: `AskFriend` (button → name form → link shown once) and `LinkSharePanel` (the message, copy/share controls for `/f/<code>`, Done). `ShareControls` can share a non-session path with its own text. Not yet mounted on the page (T07).

## Context to read first
- `CLAUDE.md` (Design system: tokens only, components take no `className`, `DangerButton`; gotchas: "Guard rapid client input with refs", "A module that sets an `on*={…}` prop must be `"use client"`", "Client modules must never reach `node:crypto`")
- `src/app/s/[code]/views/share-controls.tsx` (and its callers `share.tsx`, `waiting.tsx`, `waiting-pool.tsx`, `src/app/account/plans/plans-view.tsx`)
- `src/app/account/profiles/profile-editor.tsx` (form, `useActionState`, ref guard with `guardSubmit`, `unstable_rethrow` wrapper, error copy)
- `src/app/s/[code]/views/text-field.tsx` (`TextInput`), `src/app/s/[code]/views/ui.tsx`
- `src/lib/core/profile-links.ts` (T03), `src/app/account/profiles/link-actions.ts` (T05)

## Design (copied from plan.md)
`ShareControls` gains two optional props, defaults keep every session caller byte-for-byte the same:
- `path?: string`: the URL is `${origin}${path ?? `/s/${code}`}`.
- `shareText?: string`: `navigator.share({ title: "Swipe it out", text: shareText ?? "Help me decide what we should do", url })`.
No other change to that file (no new words; the session scans forbid "account").

`src/app/account/profiles/link-share.tsx` (`"use client"`):
```tsx
export function LinkSharePanel({ name, code, onDone }: { name: string; code: string; onDone(): void })
```
- A `<p ref tabIndex={-1} className="text-body text-ink">` reading `Send this link to ${name}. It works for 30 days.`, focused once on mount (`useEffect`).
- `<ShareControls code={code} path={friendLinkPath(code)} shareText={FRIEND_SHARE_TEXT} showStart={false} />`.
- `<PrimaryButton type="button" onClick={onDone}>Done</PrimaryButton>`.
- Wrapped in `<div className="flex w-full flex-col gap-3 text-left">`.

`src/app/account/profiles/ask-friend.tsx` (`"use client"`):
```tsx
export function AskFriend()
```
- Local state `open: boolean`, `shown: { name: string; code: string } | null`.
- `useActionState(ask, ASK_IDLE)` where `ask` wraps `askFriendAction` in try/catch with `unstable_rethrow(err)` then `{ kind: "failed" }` (as `profile-editor.tsx` does). A `busy` ref guard via `guardSubmit` (as the editor).
- When the state becomes `asked` (handle each result object once, like the editor's `handled` ref): set `shown = { name: state.name, code: state.code }`, `open = false`.
- Render:
  - `shown` → `<LinkSharePanel name={shown.name} code={shown.code} onDone={() => setShown(null)} />` (Done drops the code from memory).
  - `open` → `<form action={formAction} onSubmit={guard} className="flex w-full flex-col gap-4 text-left">` with `<TextInput id="ask-name" name={ASK_NAME_FIELD} label="Who are you asking?" help="A first name or nickname is enough. They won't see it." maxLength={60} autoComplete="off" spellCheck={false} error={nameError} />`, an alert `<p role="alert" className="text-body-sm text-danger">` for other errors, `<PrimaryButton type="submit" disabled={pending}>{pending ? "Getting the link…" : "Get the link"}</PrimaryButton>`, `<SecondaryButton type="button" onClick={() => setOpen(false)}>Cancel</SecondaryButton>`.
  - else → `<SecondaryButton type="button" onClick={() => setOpen(true)}>Ask a friend</SecondaryButton>`.
- Copy: `name_invalid` → "Use 1 to 30 letters. No emails, links or phone numbers."; `name_taken` → "You already have a friend called that."; `limit` → "You can save up to 20 friends."; `waiting_limit` → "You can have 5 friends waiting at a time."; `failed` → "That didn't save. Try again." (name errors on the field; the rest in the alert).
- No router, `history`, `document.title`, storage or `console` calls anywhere in these two files.

## Files
- Create: `src/app/account/profiles/link-share.tsx`, `src/app/account/profiles/ask-friend.tsx`, `src/app/account/profiles/profile-links-ui.test.ts`
- Modify: `src/app/s/[code]/views/share-controls.tsx`

## Steps
1. Write `profile-links-ui.test.ts` (source tests, same style as `profiles-copy.test.ts`); see it fail.
2. Implement. `npx vitest run src/app/account/profiles src/app/client-handlers.test.ts src/app/client-bundle.test.ts src/app/design-system-scan.test.ts src/app/accounts-separation.test.ts`; `npm run check`; `npm test`.

## Tests
`src/app/account/profiles/profile-links-ui.test.ts` (reads files with `readFileSync(new URL(p, import.meta.url))`):
- "ShareControls defaults unchanged": `share-controls.tsx` contains `path ?? \`/s/${code}\`` and `shareText ?? "Help me decide what we should do"`; it does not contain `/f/` or `account` (case-insensitive).
- "AT1 the link panel": `link-share.tsx` starts with `"use client"`, contains `Send this link to ${name}. It works for 30 days.` (template literal), `friendLinkPath(code)`, `FRIEND_SHARE_TEXT`, `showStart={false}`, `>Done<`.
- "AT1 the ask form copy": `ask-friend.tsx` starts with `"use client"` and contains each of: "Ask a friend", "Who are you asking?", "A first name or nickname is enough. They won't see it.", "Get the link", "Cancel", "Use 1 to 30 letters. No emails, links or phone numbers.", "You already have a friend called that.", "You can save up to 20 friends.", "You can have 5 friends waiting at a time.", "That didn't save. Try again.", `askFriendAction`, `unstable_rethrow(err)`, `guardSubmit`.
- "AT1 the code stays in memory": neither file contains `router`, `history.`, `document.title`, `localStorage`, `sessionStorage`, `console.`, `searchParams` or `location.`.
- "AT3 the waiting-limit copy is the spec's": `ask-friend.tsx` contains exactly `"You can have 5 friends waiting at a time."`.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] One commit on `feat/shared-link-profiles`: `T06: Ask a friend and the link panel`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Mounting `AskFriend` on the page and the link rows (T07).

## Notes / blocked reason
