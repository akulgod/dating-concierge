import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  INTERESTS_IDLE, INTEREST_IDS, INTEREST_MAX, parseInterests, saveNotice, visibleInterests,
  type InterestsSaveState,
} from "./interests";

describe("interests", () => {
  it("R7: the list is the six places chips", () => {
    expect([...INTEREST_IDS]).toEqual(["eat", "drinks", "coffee", "games", "parks", "museums"]);
    expect(INTEREST_MAX).toBe(INTEREST_IDS.length);
  });
  it("ids fit the SQL shape", () => {
    for (const id of INTEREST_IDS) expect(id).toMatch(/^[a-z][a-z0-9_]{0,31}$/);
  });
  it("AT4: one and all six", () => {
    expect(parseInterests(["coffee"])).toEqual(["coffee"]);
    expect(parseInterests([...INTEREST_IDS])).toEqual([...INTEREST_IDS]);
  });
  it("canonical order", () => {
    expect(parseInterests(["games", "eat", "coffee"])).toEqual(["eat", "coffee", "games"]);
  });
  it("R10: empty is valid", () => {
    expect(parseInterests([])).toEqual([]);
  });
  it("AT13: rejects bad input", () => {
    const bad: unknown[] = [
      [...INTEREST_IDS, "eat"], ["eat", "eat"], ["nightclubs"], ["food-drink"], ["Eat"], [" eat"],
      ["e".repeat(10_000)], [1], [null], [{}], [new File(["x"], "eat")],
      "eat", null, undefined, { 0: "eat" }, 42, ["eat", "nightclubs"],
    ];
    for (const b of bad) expect(parseInterests(b)).toBeNull();
  });
  it("AT14: retired values hidden", () => {
    expect(visibleInterests(["eat", "nightclubs", "coffee"])).toEqual(["eat", "coffee"]);
    expect(visibleInterests(["parks", "eat", "eat"])).toEqual(["eat", "parks"]);
    expect(visibleInterests(null)).toEqual([]);
    expect(visibleInterests("eat")).toEqual([]);
    expect(visibleInterests({})).toEqual([]);
  });
  it("saveNotice", () => {
    const saved: InterestsSaveState = { kind: "saved", selected: ["eat"] };
    expect(saveNotice(INTERESTS_IDLE, INTERESTS_IDLE)).toBeNull();
    expect(saveNotice(saved, INTERESTS_IDLE)).toBe("saved");
    expect(saveNotice({ kind: "cleared" }, INTERESTS_IDLE)).toBe("cleared");
    expect(saveNotice({ kind: "failed" }, INTERESTS_IDLE)).toBe("failed");
    expect(saveNotice(saved, saved)).toBeNull();
    const f1: InterestsSaveState = { kind: "failed" };
    expect(saveNotice({ kind: "failed" }, f1)).toBe("failed");
  });
  it("client-safe", () => {
    const src = readFileSync("src/lib/core/interests.ts", "utf8");
    expect(src).not.toContain("node:");
    expect(src).not.toContain('@/lib/core/account"');
    expect(src).not.toContain("server-only");
  });
});
