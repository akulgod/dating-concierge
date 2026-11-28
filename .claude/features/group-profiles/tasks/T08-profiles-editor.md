# T08: Add, edit and delete on Friends & groups

Feature: group-profiles
Status: done
Model: sonnet
Depends on: T07
Covers: AT4, AT6 to AT12 (UI paths), AT17 (no URL change)

## Goal
On `/account/profiles`, a signed-in holder can add a friend or a group, edit a profile's name and interests, and delete a profile after a confirmation. Errors show inline, and "Saved." / "Deleted." are announced.

## Context to read first
- `CLAUDE.md` (Guard rapid client input with refs; design-system tokens only; `DangerButton` only for an irreversible action; components take no `className`)
- `src/app/account/interests/interests-form.tsx` (`TILES`, `PickTile`, `guardSubmit`, `useActionState`, `unstable_rethrow`, the notice pattern) and `interests-copy.test.ts`
- `src/app/s/[code]/views/ui.tsx` (`PrimaryButton`, `SecondaryButton`, `DangerButton`), `text-field.tsx` (`TextInput` with `help`), `pick-tile.tsx`
- `src/app/account/profiles/profiles-list.tsx`, `actions.ts` (T07); `src/lib/core/profiles.ts` (T03)

## Design (copied from plan.md)
New `src/app/account/profiles/profile-editor.tsx` (`"use client"`):
```ts
export function ProfileEditor({ kind, profile, onDone }: {
  kind: ProfileKind; profile: ProfileRow | null; onDone(state: "saved"): void; onCancel(): void;
})
```
- `useActionState` wraps `saveProfile` in a function that catches, calls `unstable_rethrow(err)`, and otherwise returns `{ kind: "failed" }` (as `InterestsForm` does).
- `busy` ref + `guardSubmit`; tiles are disabled while pending.
- State: `selected: Set<PlacesChipId>`, seeded from `profile?.interests ?? []`; the name is an uncontrolled `defaultValue={profile?.name ?? ""}`.
- `<form action={formAction} onSubmit={guard} className="flex w-full flex-col gap-4 text-left">` containing:
  - `<TextInput id="profile-name" name="name" label="Name" help="A first name or nickname is enough." maxLength={60} autoComplete="off" spellCheck={false} />`, whose `error` prop is the name error copy below;
  - a 6-tile `PickTile` grid (`role="group" aria-label="Interests"`, the same `TILES` constant as `interests-form.tsx`, copied verbatim with the same ids, emoji and labels), plus one `<input type="hidden" name="interest" value={id}>` per selected tile in chip order;
  - `profile ? <input type="hidden" name="id" value={profile.id} /> : <input type="hidden" name="kind" value={kind} />`;
  - `PrimaryButton type="submit"`: "Save" ("Saving…" while pending); `SecondaryButton type="button"` "Cancel" calls `onCancel`;
  - errors (`<p role="alert" className="text-body-sm text-danger">`), only for the matching state:
    - `name_invalid` (passed as the TextInput `error`): "Use 1 to 30 letters. No emails, links or phone numbers.";
    - `name_taken` (TextInput `error`): kind friend → "You already have a friend called that.", group → "You already have a group called that.";
    - `interests_missing`: "Pick at least one.";
    - `limit`: friend → "You can save up to 20 friends.", group → "You can save up to 10 groups.";
    - `not_found` / `failed`: "That didn't save. Try again.".
- On `saved`, call `onDone("saved")` from an effect keyed on the state object (only once per state).

`profiles-list.tsx` (`List`) gains:
- `const [editing, setEditing] = useState<{ kind: ProfileKind; id: string | null } | null>(null)`, `const [confirming, setConfirming] = useState<string | null>(null)`, and `const [notice, setNotice] = useState<"saved" | "deleted" | "failed" | null>(null)`.
- Each row, when it isn't being edited or confirmed: the line, plus two text buttons `type="button"` with `className="min-h-12 px-2 text-body-sm text-ink-muted underline underline-offset-4"`: "Edit" (sets `editing = { kind: p.kind, id: p.id }`, clears `confirming`) and "Delete" (sets `confirming = p.id`, clears `editing`).
- A row being edited shows `<ProfileEditor kind={p.kind} profile={p} …/>` instead.
- A row being confirmed shows:
  - `<p className="text-body text-ink">{`Delete ${p.name}? This can't be undone.`}</p>`;
  - a `<form action={deleteAction} onSubmit={guard}>` with `<input type="hidden" name="id" value={p.id} />`, `<DangerButton type="submit">Delete</DangerButton>` ("Deleting…" while pending) and `<SecondaryButton type="button" onClick={() => setConfirming(null)}>Cancel</SecondaryButton>`.
  - `deleteAction` is `useActionState` over `deleteProfile` with the same catch / `unstable_rethrow` wrapper and its own `busy` ref.
- Under each section: `SecondaryButton` "Add a friend" / "Add a group" (sets `editing = { kind, id: null }`). While adding that kind, the editor shows in place of that button.
- Editor `onDone`: `setEditing(null); setNotice("saved")`. Delete result: `deleted` → `setConfirming(null); setNotice("deleted")`; `not_found` / `failed` → `setNotice("failed")`. Opening an editor or a confirmation clears the notice.
- After both sections: `<p role="status" aria-live="polite" className="text-body-sm text-ink-muted">{notice === "saved" ? "Saved." : notice === "deleted" ? "Deleted." : ""}</p>`, and `{notice === "failed" && <p role="alert" className="text-body-sm text-danger">That didn't save. Try again.</p>}`.
- No router, history, storage or title calls.

## Files
- Create: `src/app/account/profiles/profile-editor.tsx`
- Modify: `src/app/account/profiles/profiles-list.tsx`, `src/app/account/profiles/profiles-copy.test.ts`

## Steps
1. Add the copy tests; see them fail.
2. Implement; `npx vitest run src/app/account src/app/client-handlers.test.ts src/app/design-system-scan.test.ts`; `npm run check`; `npm run build`.
3. If you can run the app locally, run M4, M5 and M7.

## Tests
`src/app/account/profiles/profiles-copy.test.ts` (add):
- "tiles match My interests": for each `[id, emoji, label]` of the 6 tiles, `profile-editor.tsx` contains `id: "${id}", emoji: "${emoji}", label: "${label}"` in the same order as `interests-form.tsx`.
- "editor copy": `profile-editor.tsx` contains `label="Name"`, `help="A first name or nickname is enough."`, `"Save"`, `"Saving…"`, `"Cancel"`, `Use 1 to 30 letters. No emails, links or phone numbers.`, `You already have a friend called that.`, `You already have a group called that.`, `Pick at least one.`, `You can save up to 20 friends.`, `You can save up to 10 groups.`, `That didn't save. Try again.`, `name="interest"`, `name="id"`, `name="kind"`, `role="group"`, `aria-label="Interests"`.
- "AT12 delete confirmation": `profiles-list.tsx` contains ``Delete ${p.name}? This can't be undone.``, `<DangerButton type="submit">`, `"Cancel"` and `name="id"`; `DangerButton` appears only in the confirm branch (exactly one `<DangerButton`).
- "AT4 notices": `profiles-list.tsx` contains `role="status"`, `aria-live="polite"`, `"Saved."`, `"Deleted."`, and `notice === "failed" &&`. `"Saved."` appears once.
- "add buttons": `profiles-list.tsx` contains `Add a friend` and `Add a group`.
- "ref guards": both files contain `useRef(false)` and `guardSubmit(`; the editor contains `if (!pending) busy.current = false;` and `disabled={pending}` at least twice.
- "redirects still happen": both files contain `unstable_rethrow(err);`.
- "AT17 no URL, history or storage": neither file contains `useRouter`, `router.`, `history.`, `location.`, `localStorage`, `sessionStorage`, `document.title`, `searchParams` or `console.`.
- "text only": neither file contains `dangerouslySetInnerHTML`.

Manual (for the PR):
- M4: Add friend "Sam" (Eat, Games) and group "Climbing crew" (Parks). "Saved." is announced. The rows read "Sam · Eat, Games" under Friends and "Climbing crew · Parks" under Groups, and they're still there after a reload.
- M5: Delete Sam: "Delete Sam? This can't be undone." shows. Cancel keeps the row. Delete removes it and shows "Deleted.", and a reload doesn't bring it back.
- AT6/AT7/AT8/AT10/AT11 by hand:
  - "  Sam   Lee  " saves as "Sam Lee";
  - `sam@x.io` shows the name error;
  - "sam" as a second friend shows "You already have a friend called that.", while group "Sam" saves;
  - the 21st friend shows "You can save up to 20 friends.";
  - renaming to "Sammy" and adding Coffee reads "Sammy · Eat, Coffee", and a bad rename leaves it unchanged.
- M7: The URL and history never change during any of this.

## Done when
- [ ] `npm run check` passes
- [ ] The vitest command in Steps passes; `npm test` and `npm run build` pass
- [ ] One commit on `feat/group-profiles`: `T08: Add, edit and delete on Friends & groups`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- "Plan for friends" and selection mode (PR 2). The nav (T09). Client-side validation beyond `maxLength`: the server is the authority.

## Notes / blocked reason

Notes:
- Branch is `claude/brave-gauss-9h4bb6` (not `feat/group-profiles`), per the caller.
- Touched outside the list: `src/app/account/account-copy.test.ts` (the "no phone" scan now ignores the required name-error phrase "links or phone numbers").
- Delete results are handled by a render-time state comparison (the lint rule forbids setState in an effect); the editor's `onDone` runs from an effect keyed on the state object.
- Manual checks M4, M5, M7 and AT6 to AT11 by hand were not run (no browser).
