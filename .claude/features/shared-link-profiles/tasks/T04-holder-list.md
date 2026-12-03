# T04: Holder list returns waiting asks

Feature: shared-link-profiles
Status: done <!-- todo → in-progress → done | blocked -->
Model: sonnet
Depends on: T01, T03
Covers: AT4, AT8 (loader)

## Goal
The Friends & groups loader reads the list through `list_account_profiles` and returns plannable profiles and waiting asks separately, with no timestamps.

## Context to read first
- `CLAUDE.md` (Accounts gotchas: `getUser()` only on proxy `ok`; `server-only` can't be imported by Vitest)
- `src/lib/db/profiles.ts`, `src/lib/flows/profiles.ts`, `src/lib/flows/profiles.test.ts`
- `src/lib/core/profiles.ts` (T03: `toProfileRow`, `toAskRow`, `friendItems`, `AskRow`)
- `src/lib/database.types.ts` (T01: `list_account_profiles`)

## Design (copied from plan.md)
- `src/lib/db/profiles.ts` `listProfiles(userId)`: `const { data, error } = await db().rpc("list_account_profiles", { p_user: userId }); if (error) throw new Error("account_profiles"); return data;`. Keep the other three functions unchanged (delete stays `.from("account_profiles").delete().eq("id", id).eq("user_id", userId)`).
- `src/lib/flows/profiles.ts` `ProfilesView`'s signed-in member becomes `{ kind: "signed_in"; profiles: ProfileRow[]; asks: AskRow[] }`:
  - `profiles = sortProfiles(raw.map(toProfileRow).filter(nonNull))` (holder rows and link-filled rows; waiting asks are dropped by `toProfileRow`).
  - `asks = friendItems([], raw.map(toAskRow).filter(nonNull)).map((i) => i.row as AskRow)` (sorted by name). Or sort with the exported comparator if T03 exported one; same order.
  - Every other branch of `loadProfiles` is unchanged.
- The page still renders `<ProfilesView profiles={v.profiles} />` in this task (T07 passes `asks`); the extra field is harmless.

## Files
- Modify: `src/lib/db/profiles.ts`, `src/lib/flows/profiles.ts`, `src/lib/flows/profiles.test.ts`

## Steps
1. Add the tests; see them fail; implement; `npx vitest run src/lib/flows/profiles.test.ts`; `npm run check`; `npm test`.
2. Check `src/app/accounts-separation.test.ts` "group-profiles: every profile query is the holder's" still passes (it counts `.from("account_profiles")` against `.eq("user_id", userId)`).

## Tests
`src/lib/flows/profiles.test.ts`, describe `loadProfiles` (add; update existing `signed_in` expectations to include `asks: []`):
- "AT4 waiting asks come apart from profiles": list resolves `[ { id: ID, kind: "friend", name: "Sam", interests: null, source: "link", link_valid: true }, { id: OTHER, kind: "friend", name: "Alex", interests: ["eat"], source: "link", link_valid: false }, { id: "h", kind: "group", name: "Crew", interests: ["parks"], source: "holder", link_valid: false } ]` → `{ kind: "signed_in", profiles: [Alex (link: { valid: false }), Crew (no link key)], asks: [{ id: ID, name: "Sam", linkValid: true }] }` (`toStrictEqual`).
- "AT8 nothing time-like reaches the view": raws carrying `created_at`, `updated_at`, `expires_at` → `JSON.stringify(view)` contains none of those keys and no `"2026`.
- "asks sorted by name": asks `zed`, `Bea` → `["Bea", "zed"]`.
- Existing cases (unavailable, proxy unreachable, signed out, load failed logging only `profiles_load_failed`) stay green.

## Done when
- [ ] `npm run check` passes
- [ ] `npm test` passes
- [ ] One commit on `feat/shared-link-profiles`: `T04: Holder list returns waiting asks`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Rendering asks (T07). Link actions (T05).

## Notes / blocked reason
Also touched `src/app/account/profiles/profiles-routes.test.ts`: its data-layer scan now expects 3 rpc calls (list is an rpc) and the list rpc instead of the old select.
