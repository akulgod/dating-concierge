export type NavIcon = "plans" | "interests" | "account";
export type NavItem = {
  readonly href: string;
  readonly label: string;
  readonly icon: NavIcon;
};

export const NAV_ITEMS = [
  { href: "/", label: "Plans", icon: "plans" },
  { href: "/account/interests", label: "My interests", icon: "interests" },
  { href: "/account", label: "My account", icon: "account" },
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
