export type NavIcon = "plans" | "friends" | "interests" | "account";
export type NavItem = {
  readonly href: string;
  readonly label: string;
  readonly icon: NavIcon;
};

export const NAV_ITEMS = [
  { href: "/", label: "Plans", icon: "plans" },
  { href: "/account/profiles", label: "Friends", icon: "friends" },
  { href: "/account/interests", label: "Interests", icon: "interests" },
  { href: "/account", label: "Account", icon: "account" },
] as const satisfies readonly NavItem[];

export type NavHref = (typeof NAV_ITEMS)[number]["href"];

// Exact string match: no prefix, trailing-slash or query handling. When no
// item matches, none is current.
export function markCurrent<T extends NavItem>(
  items: readonly T[],
  current: string,
): (T & { current: boolean })[] {
  return items.map((item) => ({ ...item, current: item.href === current }));
}
