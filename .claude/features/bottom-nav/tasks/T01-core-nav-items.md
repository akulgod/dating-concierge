# T01: Core nav items and current-tab rule

Feature: bottom-nav
Status: done
Model: sonnet
Depends on: none
Covers: AT1, AT2, AT3, AT4 (current-tab rule), AT19

## Goal
A pure module `src/lib/core/nav.ts` holds the three tabs (href, label, icon) and the rule that marks the current tab, with unit tests.

## Context to read first
- `CLAUDE.md` (Conventions: no spec, plan or task IDs in source or test comments)
- `.claude/features/bottom-nav/spec.md` R1, R5, R16
- `src/lib/core/account.ts` (`ACCOUNT_PATH`) and `src/lib/core/interests.ts` (`INTERESTS_PATH`), used only by the test to cross-check
- Any small core test for style, e.g. `src/lib/core/plan-day.test.ts`

## Design (copied from plan.md)
```ts
export type NavIcon = "plans" | "interests" | "account";
export type NavItem = { readonly href: string; readonly label: string; readonly icon: NavIcon };
export const NAV_ITEMS = [
  { href: "/", label: "Plans", icon: "plans" },
  { href: "/account/interests", label: "My interests", icon: "interests" },
  { href: "/account", label: "My account", icon: "account" },
] as const satisfies readonly NavItem[];
export type NavHref = (typeof NAV_ITEMS)[number]["href"];
// Exact string match; no item matches → none current. Returns new objects in the same order.
export function markCurrent<T extends NavItem>(items: readonly T[], current: string): (T & { current: boolean })[];
```
- The module has no imports (client-safe, no Node APIs). The hrefs are literals: the test cross-checks them against `ACCOUNT_PATH` and `INTERESTS_PATH` rather than importing them here.
- Matching is exact string equality: no trailing-slash or prefix matching, and no query handling.

## Files
- Create: `src/lib/core/nav.ts`, `src/lib/core/nav.test.ts`

## Steps
1. Write `src/lib/core/nav.test.ts` with the cases below and run it to see it fail.
2. Implement `src/lib/core/nav.ts` exactly as designed.
3. Run the tests and `npm run check`.

## Tests
File `src/lib/core/nav.test.ts`, `describe("bottom nav items")`:
- **"items, labels and order"**: `NAV_ITEMS` deep-equals `[{href:"/",label:"Plans",icon:"plans"},{href:"/account/interests",label:"My interests",icon:"interests"},{href:"/account",label:"My account",icon:"account"}]`. Covers AT1.
- **"hrefs are exact, with no query or fragment"**: for every item, `href` starts with `/`, contains no `?`, `#`, whitespace or uppercase letter, and the hrefs are distinct. Covers AT19.
- **"hrefs agree with the account constants"**: `NAV_ITEMS[2].href === ACCOUNT_PATH` and `NAV_ITEMS[1].href === INTERESTS_PATH`. Covers AT19.
- **"marks Plans on /"**: `markCurrent(NAV_ITEMS, "/").map(i => i.current)` equals `[true, false, false]`. Covers AT1 and AT4.
- **"marks My interests on /account/interests"**: equals `[false, true, false]`. Covers AT3 and AT4.
- **"marks My account on /account"**: equals `[false, false, true]`. Covers AT2.
- **"exactly one current for each item's own href"**: for each item, `markCurrent(NAV_ITEMS, item.href).filter(i => i.current).length === 1`.
- **"no tab is current off the three screens"**: for each of `"/s/AbC123"`, `"/account/"`, `"/account/interests/"`, `"/account?x=1"`, `""` and `"/ACCOUNT"`, every `current` is `false`.
- **"keeps order and fields and doesn't mutate"**: the result's `href`, `label` and `icon` equal the input's in order, the result items are new objects (`!==` the input items), and `NAV_ITEMS` has no `current` key afterwards.

## Done when
- [ ] `npm run check` passes
- [ ] `npx vitest run src/lib/core/nav.test.ts` passes
- [ ] `npm test` passes
- [ ] One commit on the feature branch: `T01: Core nav items and current-tab rule`
- [ ] This file's `Status:` set to `done` (or `blocked` with the reason below)

## Out of scope
- Any component or page change (T02 to T04).
- Importing `ACCOUNT_PATH` or `INTERESTS_PATH` into `nav.ts`.

## Notes / blocked reason
No deviations. Only the two listed files were created.
