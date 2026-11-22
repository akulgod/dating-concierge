import { describe, expect, it } from "vitest";
import { seededRandom } from "./random";
import { computeGroupResults, computeResults } from "./results";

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

// Verbatim copy of the pre-group computeResults, the reference for the pair property.
function legacyComputeResults(deck: readonly string[], likedA: Iterable<string>, likedB: Iterable<string>) {
  const a = new Set(likedA);
  const b = new Set(likedB);
  const matches = deck.filter((id) => a.has(id) && b.has(id));
  if (matches.length > 0) return { matches, nearMisses: [] };
  const nearMisses = deck.filter((id) => a.has(id) !== b.has(id));
  return { matches, nearMisses };
}

describe("computeGroupResults", () => {
  it("AT28: match iff like count >= T(N)", () => {
    const needed: Record<number, number> = { 2: 2, 3: 3, 4: 3, 5: 4, 6: 5 };
    for (let n = 2; n <= 6; n++) {
      for (let c = 0; c <= n; c++) {
        const likes = Array.from({ length: n }, (_, i) => (i < c ? ["x"] : []));
        const r = computeGroupResults(["x"], likes, n);
        expect(r.matches).toEqual(c >= needed[n] ? ["x"] : []);
      }
    }
  });
  it("AT31: near-misses are the top count below T", () => {
    expect(computeGroupResults(["W", "X", "Y", "Z"], [["Y", "Z", "W"], ["Y", "Z"], [], []], 4)).toEqual({
      matches: [],
      nearMisses: ["Y", "Z"],
    });
  });
  it("AT33: nobody liked anything", () => {
    expect(computeGroupResults(["a", "b"], [[], [], []], 3)).toEqual({ matches: [], nearMisses: [] });
  });
  it("AT34: 5 and 4 likes both match, in deck order", () => {
    const likes = [["X", "Y"], ["X", "Y"], ["X", "Y"], ["X", "Y"], ["X"]];
    expect(computeGroupResults(["Y", "X", "Q"], likes, 5)).toEqual({ matches: ["Y", "X"], nearMisses: [] });
  });
  it("AT35: solo = own likes in deck order", () => {
    const deck = ["a", "b", "c", "d", "e", "f", "g", "h"];
    expect(computeGroupResults(deck, [["f", "b", "d"]], 1)).toEqual({ matches: ["b", "d", "f"], nearMisses: [] });
    expect(computeGroupResults(deck, [[]], 1)).toEqual({ matches: [], nearMisses: [] });
  });
  it("AT51: places N = 5, 4 likes is a match", () => {
    const deck = ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "X"];
    const likes = [["X"], ["X"], ["X"], ["X"], []];
    expect(computeGroupResults(deck, likes, 5).matches).toContain("X");
  });
  it("AT32: pairs equal legacy (property)", () => {
    const rng = seededRandom("at32");
    const pool = Array.from({ length: 15 }, (_, i) => `i${i}`);
    const pick = (k: number) => [...pool].sort(() => rng() - 0.5).slice(0, k);
    for (let i = 0; i < 500; i++) {
      const deck = pick(1 + Math.floor(rng() * 12));
      const a = pick(Math.floor(rng() * 16));
      const b = pick(Math.floor(rng() * 16));
      expect(computeGroupResults(deck, [a, b], 2)).toEqual(legacyComputeResults(deck, a, b));
    }
  });
});
