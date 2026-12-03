import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { encodeMixIn, mixInChips, parseMixIns, storedMixIns } from "./mix-in";

describe("mix-in", () => {
  it("encode", () => {
    expect(encodeMixIn(["games", "eat"])).toBe("eat,games");
    expect(encodeMixIn(["parks"])).toBe("parks");
  });

  it("none", () => {
    expect(parseMixIns([], 1)).toEqual([]);
    expect(parseMixIns([], 4)).toEqual([]);
  });

  it("two sets", () => {
    expect(parseMixIns(["eat,games", "parks"], 1)).toEqual([["eat", "games"], ["parks"]]);
    expect(parseMixIns(["games,eat"], 1)).toEqual([["eat", "games"]]);
  });

  it("five sets of six", () => {
    const six = "eat,drinks,coffee,games,parks,museums";
    const r = parseMixIns([six, six, six, six, six], 1);
    expect(r).toHaveLength(5);
    for (const s of r!) expect(s).toHaveLength(6);
  });

  it("refusals", () => {
    const six = "eat,drinks,coffee,games,parks,museums";
    expect(parseMixIns(["eat"], 2)).toBeNull();
    expect(parseMixIns(["eat"], 6)).toBeNull();
    expect(parseMixIns(Array(6).fill("eat"), 1)).toBeNull();
    for (const bad of ["", "eat,", ",eat", "eat,,games", six + ",eat", "eat,eat", "bowling", "Eat", "food-drink", "eat games", "a".repeat(65)]) {
      expect(parseMixIns([bad], 1), bad).toBeNull();
    }
    expect(parseMixIns([5], 1)).toBeNull();
    expect(parseMixIns([null], 1)).toBeNull();
    expect(parseMixIns([new Blob(["eat"])], 1)).toBeNull();
  });

  it("storedMixIns", () => {
    expect(storedMixIns(null)).toEqual([]);
    expect(storedMixIns([["eat"]])).toEqual([["eat"]]);
    expect(storedMixIns([["games", "eat"]])).toEqual([["eat", "games"]]);
    expect(storedMixIns([["bowling"]])).toEqual([]);
    expect(storedMixIns("x")).toEqual([]);
    expect(storedMixIns(Array(6).fill(["eat"]))).toEqual([]);
    expect(storedMixIns([[]])).toEqual([]);
  });

  it("mixInChips", () => {
    expect(mixInChips(["eat"], [["museums"]])).toEqual(["eat", "museums"]);
    expect(mixInChips(["eat", "drinks", "coffee"], [["eat", "parks"], ["parks"]])).toEqual(["eat", "drinks", "coffee", "parks"]);
    expect(mixInChips(["eat"], [])).toEqual(["eat"]);
  });

  it("neutral naming", () => {
    const src = readFileSync(new URL("./mix-in.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/account|profile|friend/i);
    expect(src).not.toMatch(/\.\/interests/);
  });
});
