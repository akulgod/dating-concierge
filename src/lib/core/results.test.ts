import { describe, expect, it } from "vitest";
import { computeResults } from "./results";

const d = Array.from({ length: 25 }, (_, i) => `a${i + 1}`);
const ids = (...n: (number | string)[]) => n.map((x) => (typeof x === "number" ? `a${x}` : x));

describe("computeResults", () => {
  it("matches are the shared likes in deck order", () => {
    expect(computeResults(d, ids(1, 3, 5), ids(7, 5, 3))).toEqual({ matches: ids(3, 5), nearMisses: [] });
  });
  it("no matches: near-misses are single likes in deck order", () => {
    expect(computeResults(d, ids(2, 1), ids(3))).toEqual({ matches: [], nearMisses: ids(1, 2, 3) });
  });
  it("no likes at all: both lists empty", () => {
    expect(computeResults(d, [], [])).toEqual({ matches: [], nearMisses: [] });
  });
  it("one person liked nothing: everything the other liked is a near-miss", () => {
    expect(computeResults(d, ids(4, 9), [])).toEqual({ matches: [], nearMisses: ids(4, 9) });
  });
  it("near-misses are hidden once there is any match", () => {
    expect(computeResults(d, ids(1, 2), ids(2, 3))).toEqual({ matches: ids(2), nearMisses: [] });
  });
  it("symmetric: swapping A and B gives the same result", () => {
    expect(computeResults(d, ids(2, 1), ids(3))).toEqual(computeResults(d, ids(3), ids(2, 1)));
  });
  it("ids outside the deck are ignored", () => {
    expect(computeResults(d, ids(1, "zz"), ids("zz"))).toEqual({ matches: [], nearMisses: ids(1) });
  });
  it("everyone liked everything", () => {
    expect(computeResults(d, d, [...d].reverse())).toEqual({ matches: d, nearMisses: [] });
  });
});
