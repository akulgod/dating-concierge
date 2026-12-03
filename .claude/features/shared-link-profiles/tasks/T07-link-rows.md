# T07: Link rows on Friends & groups

Feature: shared-link-profiles
Status: done
Model: sonnet
Depends on: T04, T06
Covers: AT1, AT4, AT5, AT9, AT29 (UI); manual M1, M4

## Goal
Friends & groups shows waiting asks and link-filled friends in the Friends list with their own controls, "Ask a friend" under the list, and the R18 line under the heading. Waiting asks never reach Plan for friends.

## Context to read first
- `CLAUDE.md` (Design system; "Guard rapid client input with refs"; "An account page may host the setup, never the reverse")
- `src/app/account/profiles/page.tsx`, `profiles-view.tsx`, `profiles-list.tsx`, `profile-editor.tsx`, `profiles-copy.test.ts`
- `src/app/account/profiles/ask-friend.tsx`, `link-share.tsx`, `profile-links-ui.test.ts` (T06)
- `src/app/account/profiles/link-actions.ts` (T05), `src/lib/core/profiles.ts` and `profile-links.ts` (T03), `src/lib/flows/profiles.ts` (T04)

## Design (copied from plan.md)
- `page.tsx`: `case "signed_in": return <ProfilesView profiles={v.profiles} asks={v.asks} />;`.
- `profiles-view.tsx`: takes `asks: AskRow[]` and passes it to `<ProfilesList profiles={profiles} asks={asks} />`.
- `profiles-list.tsx`:
  - `ProfilesList` and `List` take `asks`. `FriendsPlanner` still receives `profiles={profiles}` only (asks never selectable). `showPlanButton(profiles)` unchanged.
  - The Friends `Section` gets `asks` (the Groups section gets `[]`) and `askFriend` (true for Friends only).
  - In `Section`:
    - Under the `<h2>`, when `p.kind === "friend" && hasLinkRows(p.rows, p.asks)`: `<p className="text-body-sm text-ink-muted">When a friend changes their picks, your next plan uses them. Plans you've already made don't change.</p>`.
    - Empty text only when `rows.length === 0 && asks.length === 0`.
    - Items: `p.kind === "friend" ? friendItems(p.rows, p.asks) : p.rows.map(row => ({ type: "profile", row }))`, each `<li key={item.row.id}>`:
      - `p.confirming === id` → the existing delete confirmation (uses `item.row.name`, posts the existing `deleteAction` with `id`).
      - `type === "ask"` → `<LinkRow id name line={askLine(row)} filled={false} linkValid={row.linkValid} onDelete={() => p.confirm(id)} />`.
      - `type === "profile"` with `row.link` → `<LinkRow id name line={profileLine(row)} filled linkValid={row.link.valid} onDelete={() => p.confirm(id)} />`.
      - otherwise → the existing editor / Edit / Delete row, unchanged.
    - After the existing add button or editor: `{p.askFriend && <AskFriend />}`.
  - `p.confirm` already clears editing and notice; keep that.
- `src/app/account/profiles/link-row.tsx` (`"use client"`):
```tsx
export function LinkRow({ id, name, line, filled, linkValid, onDelete }:
  { id: string; name: string; line: string; filled: boolean; linkValid: boolean; onDelete(): void })
```
  - One `useActionState(run, LINK_ROW_IDLE)` where `run` wraps `linkRowAction` with try/catch + `unstable_rethrow(err)` → `{ kind: "failed" }`. A `busy` ref + `guardSubmit`.
  - Local state `panel: "none" | "rename" | { code: string }`. On each new result once: `linked` → `{ code }`; `renamed` → `"none"`.
  - Default view: `<div className="flex items-center justify-between gap-2"><p className="text-body text-ink">{line}</p><div className="flex shrink-0 flex-wrap justify-end">…buttons…</div></div>`. Buttons are text buttons with the list's class `"min-h-12 px-2 text-body-sm text-ink-muted underline underline-offset-4"`:
    - waiting (`!filled`): a one-button form "New link" (hidden `op=new_link`, `id`), then "Delete" (`onClick={onDelete}`).
    - filled: "Rename" (`setPanel("rename")`), then a one-button form "Stop link" (`op=stop_link`) when `linkValid`, else "New link" (`op=new_link`), then "Delete".
  - `panel` is `{ code }` → `<LinkSharePanel name={name} code={panel.code} onDone={() => setPanel("none")} />` below the line.
  - `panel === "rename"` → a form: `<TextInput id={"rename-" + id} name={LINK_ROW_FIELDS.name} label="Name" defaultValue={name} maxLength={60} autoComplete="off" spellCheck={false} error={…} />`, hidden `op=rename` and `id`, `PrimaryButton` "Save" ("Saving…"), `SecondaryButton` "Cancel". Name errors: "Use 1 to 30 letters. No emails, links or phone numbers." / "You already have a friend called that."
  - `not_found` / `failed` → `<p role="alert" className="text-body-sm text-danger">That didn't save. Try again.</p>`.
  - No control that changes interests exists in this file (no `PickTile`, no `interest` field).

## Files
- Create: `src/app/account/profiles/link-row.tsx`
- Modify: `src/app/account/profiles/profiles-list.tsx`, `profiles-view.tsx`, `page.tsx`, `profiles-copy.test.ts` (the `<ProfilesView …>` string), `profile-links-ui.test.ts`

## Steps
1. Add the tests below; update `profiles-copy.test.ts`'s expected page string to `"<ProfilesView profiles={v.profiles} asks={v.asks} />"`; see them fail.
2. Implement. `npx vitest run src/app`; `npm run check`; `npm test`; `npm run build`.
3. Run manual checks M1 and M4 from `plan.md` locally if you can (`npm run dev`, local Supabase, a password test user); otherwise leave them for the PR.

## Tests
`src/app/account/profiles/profile-links-ui.test.ts` (add):
- "AT4 the planner never gets asks": `profiles-list.tsx` contains `<FriendsPlanner` with `profiles={profiles}` and the `FriendsPlanner` JSX element does not mention `asks`; `friends-planner.tsx` does not contain `asks` or `AskRow`.
- "AT29 Ask a friend only in list mode": in `profiles-list.tsx` the index of `<AskFriend` is after the index of `if (plan.mode !== "list")` (it lives in the list branch only), and it appears exactly once.
- "AT9 the plans line": `profiles-list.tsx` contains `hasLinkRows(` and exactly "When a friend changes their picks, your next plan uses them. Plans you've already made don't change."
- "AT5 link rows can't edit interests": `link-row.tsx` starts with `"use client"`, contains "New link", "Stop link", "Rename", "Delete", `linkRowAction`, `LINK_ROW_FIELDS`; does not contain `PickTile`, `interest`, `saveProfile` or `Edit`.
- "AT1 waiting row line": `profiles-list.tsx` contains `askLine(` and `friendItems(`.
- "link actions are two async functions": `link-actions.ts` starts with `"use server"`, has exactly two `export` lines, `export async function askFriendAction(` and `export async function linkRowAction(`; each body contains `if (r.kind === "signed_out") redirect(PROFILES_PATH);`; it reads form fields only through `ASK_NAME_FIELD` / `LINK_ROW_FIELDS` (no `formData.get("`); no `user_id`, `userId`, `console.`, `cookies(`.
- "the code never reaches a URL": none of `link-row.tsx`, `ask-friend.tsx`, `link-share.tsx`, `profiles-list.tsx` contains `router`, `history.`, `document.title` or `searchParams`.

`src/app/account/profiles/profiles-copy.test.ts`: only the updated page string; every other assertion unchanged and green.

Manual (for the PR): M1 and M4 from `plan.md`.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` and `npm run build` pass
- [ ] One commit on `feat/shared-link-profiles`: `T07: Link rows on Friends & groups`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- The friend page (T09). Separation scans (T10).

## Notes / blocked reason
Manual checks M1 and M4 not run (no browser here); left for the PR. The plans-line test compares after unescaping &apos;, since the JSX uses the entity.
