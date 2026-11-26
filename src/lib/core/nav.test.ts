import { describe, expect, it } from "vitest";
import { ACCOUNT_PATH } from "./account";
import { INTERESTS_PATH } from "./interests";
import { NAV_ITEMS, markCurrent } from "./nav";

const currents = (path: string) => markCurrent(NAV_ITEMS, path).map((i) => i.current);

describe("bottom nav items", () => {
  it("items, labels and order", () => {
    expect(NAV_ITEMS).toEqual([
      { href: "/", label: "Plans", icon: "plans" },
      { href: "/account/interests", label: "My interests", icon: "interests" },
      { href: "/account", label: "My account", icon: "account" },
    ]);
  });

  it("hrefs are exact, with no query or fragment", () => {
    for (const item of NAV_ITEMS) {
      expect(item.href.startsWith("/")).toBe(true);
      expect(item.href).not.toMatch(/[?#\sA-Z]/);
    }
    expect(new Set(NAV_ITEMS.map((i) => i.href)).size).toBe(NAV_ITEMS.length);
  });

  it("hrefs agree with the account constants", () => {
    expect(NAV_ITEMS[2].href).toBe(ACCOUNT_PATH);
    expect(NAV_ITEMS[1].href).toBe(INTERESTS_PATH);
  });

  it("marks Plans on /", () => {
    expect(currents("/")).toEqual([true, false, false]);
  });

  it("marks My interests on /account/interests", () => {
    expect(currents("/account/interests")).toEqual([false, true, false]);
  });

  it("marks My account on /account", () => {
    expect(currents("/account")).toEqual([false, false, true]);
  });

  it("exactly one current for each item's own href", () => {
    for (const item of NAV_ITEMS) {
      expect(markCurrent(NAV_ITEMS, item.href).filter((i) => i.current)).toHaveLength(1);
    }
  });

  it("no tab is current off the three screens", () => {
    for (const path of ["/s/AbC123", "/account/", "/account/interests/", "/account?x=1", "", "/ACCOUNT"]) {
      expect(currents(path)).toEqual([false, false, false]);
    }
  });

  it("keeps order and fields and doesn't mutate", () => {
    const result = markCurrent(NAV_ITEMS, "/");
    result.forEach((r, i) => {
      expect(r.href).toBe(NAV_ITEMS[i].href);
      expect(r.label).toBe(NAV_ITEMS[i].label);
      expect(r.icon).toBe(NAV_ITEMS[i].icon);
      expect(r).not.toBe(NAV_ITEMS[i]);
    });
    for (const item of NAV_ITEMS) expect("current" in item).toBe(false);
  });
});
