import { describe, expect, it } from "vitest";
import { groupKind, isValidMatchShare, MATCH_SHARE, matchThreshold } from "./group";

describe("group rules", () => {
  it("AT28: thresholds", () => {
    expect([1, 2, 3, 4, 5, 6].map((n) => matchThreshold(n))).toEqual([1, 2, 3, 3, 4, 5]);
  });
  it("AT29: the constant is in range", () => {
    expect(isValidMatchShare(MATCH_SHARE)).toBe(true);
    for (const x of [0.5, 0, 1.1, NaN, Infinity]) expect(isValidMatchShare(x)).toBe(false);
    for (const x of [0.51, 0.75, 1]) expect(isValidMatchShare(x)).toBe(true);
  });
  it("AT29: 0.75 thresholds", () => {
    expect([2, 3, 4, 5, 6].map((n) => matchThreshold(n, 0.75))).toEqual([2, 3, 3, 4, 5]);
    for (const x of [0.51, 0.7, 0.75, 1]) expect(matchThreshold(2, x)).toBe(2);
  });
  it("groupKind", () => {
    expect(groupKind(1)).toBe("solo");
    expect(groupKind(2)).toBe("pair");
    expect(groupKind(3)).toBe("group");
    expect(groupKind(6)).toBe("group");
  });
});
