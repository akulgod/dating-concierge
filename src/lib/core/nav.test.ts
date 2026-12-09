import { describe, expect, it } from "vitest";
import { ACCOUNT_PATH } from "./account";
import { PROFILES_PATH } from "./my-plans";
import { INTERESTS_PATH } from "./interests";
import { NAV_HOME, NAV_ITEMS, markCurrent } from "./nav";

const currents = (path: string) => markCurrent(NAV_ITEMS, path).map((i) => i.current);

describe("bottom nav items", () => {
  it("items, labels and order", () => {
    expect(NAV_ITEMS).toEqual([
      { href: "/", label: "Plans", icon: "plans" },
      { href: "/account/profiles", label: "Friends", icon: "friends" },
      { href: "/account/interests", label: "Interests", icon: "interests" },
      { href: "/account", label: "Account", icon: "account" },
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
    expect(NAV_ITEMS[1].href).toBe(PROFILES_PATH);
    expect(NAV_ITEMS[2].href).toBe(INTERESTS_PATH);
    expect(NAV_ITEMS[3].href).toBe(ACCOUNT_PATH);
  });

  it("marks Plans on /", () => {
    expect(currents("/")).toEqual([true, false, false, false]);
  });

  it("marks Friends on /account/profiles", () => {
    expect(currents("/account/profiles")).toEqual([false, true, false, false]);
  });

  it("marks My interests on /account/interests", () => {
    expect(currents("/account/interests")).toEqual([false, false, true, false]);
  });

  it("marks My account on /account", () => {
    expect(currents("/account")).toEqual([false, false, false, true]);
  });

  it("exactly one current for each item's own href", () => {
    for (const item of NAV_ITEMS) {
      expect(markCurrent(NAV_ITEMS, item.href).filter((i) => i.current)).toHaveLength(1);
    }
  });

  it("no tab is current off the four screens", () => {
    for (const path of ["/s/AbC123", "/account/", "/account/interests/", "/account?x=1", "", "/ACCOUNT", "/account/profiles/", "/account/profiles?x=1", "/account/plans"]) {
      expect(currents(path)).toEqual([false, false, false, false]);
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

  it("home link", () => {
    expect(NAV_HOME).toEqual({ href: "/", label: "Swipe it out" });
    expect(NAV_HOME.href).toBe(NAV_ITEMS[0].href);
    expect(currents(NAV_HOME.href)).toEqual([true, false, false, false]);
  });
});
