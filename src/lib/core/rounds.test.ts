import { describe, expect, it } from "vitest";
import { computeResults } from "./results";
import { hasRound1Match, isLastFinisher, round2Cards, unionDecks, type FinishTimes } from "./rounds";

describe("round2Cards: other deck minus own, in other's order", () => {
  it("drops cards the owner already had and keeps the other's order", () => {
    expect(round2Cards(["a", "b", "c", "d", "e"], ["d", "x", "e", "y", "z"])).toStrictEqual(["x", "y", "z"]);
  });
  it("identical decks give no round-2 cards", () => {
    expect(round2Cards(["a", "b", "c"], ["c", "a", "b"])).toStrictEqual([]);
  });
  it("disjoint decks give the whole other deck in order", () => {
    expect(round2Cards(["a", "b"], ["z", "y", "x"])).toStrictEqual(["z", "y", "x"]);
  });
});

describe("hasRound1Match: only cards in both decks count", () => {
  const creatorDeck = ["a", "b"];
  const guestDeck = ["b", "c"];
  it("both like a shared card → true", () => {
    expect(hasRound1Match(creatorDeck, guestDeck, ["b"], ["b"])).toBe(true);
  });
  it("both 'like' a card only in the creator's deck → false", () => {
    expect(hasRound1Match(creatorDeck, guestDeck, ["a"], ["a"])).toBe(false);
  });
  it("only one likes the shared card → false", () => {
    expect(hasRound1Match(creatorDeck, guestDeck, ["b"], [])).toBe(false);
    expect(hasRound1Match(creatorDeck, guestDeck, ["a"], ["b", "c"])).toBe(false);
  });
  it("no likes → false", () => {
    expect(hasRound1Match(creatorDeck, guestDeck, [], [])).toBe(false);
  });
});

describe("unionDecks: dedupes, a first", () => {
  it("a, then b's new ids", () => {
    expect(unionDecks(["a", "b", "c"], ["c", "d"])).toStrictEqual(["a", "b", "c", "d"]);
  });
  it("same set either way round", () => {
    const A = ["a", "b", "c"];
    const B = ["c", "d", "a", "e"];
    expect(new Set(unionDecks(A, B))).toStrictEqual(new Set(unionDecks(B, A)));
  });
});

describe("AT37: results are symmetric over the union", () => {
  const A = ["a", "b", "c", "d", "e"];
  const B = ["d", "x", "e", "y", "z"];
  it("same matches and near-misses whichever side computes", () => {
    for (const [la, lb] of [
      [["a", "x", "e"], ["e", "b", "y"]],
      [["a", "d"], ["x", "z"]],
      [[], []],
    ]) {
      const one = computeResults(unionDecks(A, B), la, lb);
      const two = computeResults(unionDecks(B, A), lb, la);
      expect(new Set(one.matches)).toStrictEqual(new Set(two.matches));
      expect(new Set(one.nearMisses)).toStrictEqual(new Set(two.nearMisses));
    }
  });
});

describe("isLastFinisher", () => {
  const base = new Date("2026-11-12T12:00:00Z").getTime();
  const [t1, t2, t3, t4] = [1, 2, 3, 4].map((m) => new Date(base + m * 60_000));
  const ft = (finishedAt: Date, round2FinishedAt: Date | null = null): FinishTimes => ({
    finishedAt,
    round2FinishedAt,
  });

  it("round 1 match: later round-1 finish is last", () => {
    const caller = ft(t2);
    const other = ft(t1);
    expect(isLastFinisher(caller, other, true, false, false)).toBe(true);
    expect(isLastFinisher(other, caller, true, false, false)).toBe(false);
  });

  it("round 1 match ignores round-2 markers", () => {
    expect(isLastFinisher(ft(t2), ft(t1, t4), true, false, false)).toBe(true);
  });

  it("round 2, both non-empty: later round-2 finish is last", () => {
    const caller = ft(t1, t4);
    const other = ft(t2, t3);
    expect(isLastFinisher(caller, other, false, false, false)).toBe(true);
    expect(isLastFinisher(other, caller, false, false, false)).toBe(false);
  });

  it("caller round 2 empty, other non-empty: other is last", () => {
    const caller = ft(t1);
    const other = ft(t2, t4);
    expect(isLastFinisher(caller, other, false, true, false)).toBe(false);
    expect(isLastFinisher(other, caller, false, false, true)).toBe(true);
  });

  it("both round 2 empty: later round-1 finish is last", () => {
    const caller = ft(t2);
    const other = ft(t1);
    expect(isLastFinisher(caller, other, false, true, true)).toBe(true);
    expect(isLastFinisher(other, caller, false, true, true)).toBe(false);
  });

  it("exact full tie → both true", () => {
    expect(isLastFinisher(ft(t1, t3), ft(t1, t3), false, false, false)).toBe(true);
    expect(isLastFinisher(ft(t2), ft(t2), true, false, false)).toBe(true);
    expect(isLastFinisher(ft(t2), ft(t2), false, true, true)).toBe(true);
  });
});
