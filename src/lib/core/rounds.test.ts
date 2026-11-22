import { describe, expect, it } from "vitest";
import { seededRandom } from "./random";
import { computeResults } from "./results";
import {
  hasRound1Match,
  hasRound1MatchIn,
  isLastFinisher,
  isLastFinisherAmong,
  round2Cards,
  round2CardsFor,
  unionAll,
  unionDecks,
  type FinishTimes,
} from "./rounds";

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

// Verbatim copies of the pre-group pair rules, the references for the property test.
function legacyRound2Cards(ownDeck: readonly string[], otherDeck: readonly string[]): string[] {
  const own = new Set(ownDeck);
  return otherDeck.filter((id) => !own.has(id));
}
function legacyHasRound1Match(
  creatorDeck: readonly string[],
  guestDeck: readonly string[],
  creatorLiked: Iterable<string>,
  guestLiked: Iterable<string>,
): boolean {
  const inGuestDeck = new Set(guestDeck);
  const a = new Set(creatorLiked);
  const b = new Set(guestLiked);
  return creatorDeck.some((id) => inGuestDeck.has(id) && a.has(id) && b.has(id));
}
function legacyUnionDecks(a: readonly string[], b: readonly string[]): string[] {
  const seen = new Set(a);
  return [...a, ...b.filter((id) => !seen.has(id))];
}
function legacyIsLastFinisher(
  caller: FinishTimes,
  other: FinishTimes,
  round1Match: boolean,
  callerRound2Empty: boolean,
  otherRound2Empty: boolean,
): boolean {
  const round2Start = Math.max(caller.finishedAt.getTime(), other.finishedAt.getTime());
  const final = (p: FinishTimes, empty: boolean) => {
    if (round1Match) return p.finishedAt.getTime();
    if (p.round2FinishedAt !== null) return p.round2FinishedAt.getTime();
    return empty ? round2Start : p.finishedAt.getTime();
  };
  const callerFinal = final(caller, callerRound2Empty);
  const otherFinal = final(other, otherRound2Empty);
  if (callerFinal !== otherFinal) return callerFinal > otherFinal;
  return caller.finishedAt.getTime() >= other.finishedAt.getTime();
}

const nums = (...n: number[]) => n.map(String);
const A = nums(1, 2, 3, 4, 5);
const B = nums(4, 5, 6, 7, 8);
const C = nums(8, 9, 10, 11, 12);

describe("group rounds", () => {
  it("AT38: round 2 for three", () => {
    expect(round2CardsFor(0, [A, B, C])).toEqual(nums(6, 7, 8, 9, 10, 11, 12));
    expect(round2CardsFor(1, [A, B, C])).toEqual(nums(1, 2, 3, 9, 10, 11, 12));
    expect(round2CardsFor(2, [A, B, C])).toEqual(nums(1, 2, 3, 4, 5, 6, 7));
    expect(unionAll([A, B, C])).toEqual(nums(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12));
  });
  it("AT39 core: an empty round 2", () => {
    const X = ["a", "b", "c"];
    for (let i = 0; i < 3; i++) expect(round2CardsFor(i, [X, X, X])).toEqual([]);
  });
  it("AT37: a card in 3 of 4 decks liked by all 3 matches in round 1", () => {
    const decks = [["x"], ["x"], ["x"], ["y"]];
    expect(hasRound1MatchIn(decks, [["x"], ["x"], ["x"], []], 4)).toBe(true);
    expect(hasRound1MatchIn(decks, [["x"], ["x"], [], []], 4)).toBe(false);
  });
  it("round 1 ignores round-2 likes", () => {
    const decks = [["x"], ["x"], ["y"]];
    expect(hasRound1MatchIn(decks, [["x"], ["x"], ["x"]], 3)).toBe(false);
  });
  it("AT36: last finisher among three", () => {
    const t = (n: number) => new Date(n * 1000);
    const p = (f: number, r: number | null): FinishTimes => ({ finishedAt: t(f), round2FinishedAt: r === null ? null : t(r) });
    const noEmpty = [false, false, false];
    const matched = [p(1, null), p(2, null), p(3, null)];
    expect([0, 1, 2].map((i) => isLastFinisherAmong(i, matched, true, noEmpty))).toEqual([false, false, true]);
    const r2 = [p(1, 5), p(2, 9), p(3, 7)];
    expect([0, 1, 2].map((i) => isLastFinisherAmong(i, r2, false, noEmpty))).toEqual([false, true, false]);
    const emptyOne = [p(1, 5), p(2, null), p(3, 7)];
    expect(isLastFinisherAmong(1, emptyOne, false, [false, true, false])).toBe(false);
  });
  it("AT40: pairs equal legacy (property)", () => {
    const rng = seededRandom("at40");
    const pool = Array.from({ length: 12 }, (_, i) => `i${i}`);
    const pick = (k: number) => [...pool].sort(() => rng() - 0.5).slice(0, k);
    const time = () => new Date(1000 * Math.floor(rng() * 5));
    const ft = (): FinishTimes => ({ finishedAt: time(), round2FinishedAt: rng() < 0.5 ? null : time() });
    for (let i = 0; i < 500; i++) {
      const a = pick(Math.floor(rng() * 8));
      const b = pick(Math.floor(rng() * 8));
      const la = pick(Math.floor(rng() * 12));
      const lb = pick(Math.floor(rng() * 12));
      expect(round2CardsFor(0, [a, b])).toEqual(legacyRound2Cards(a, b));
      expect(round2CardsFor(1, [a, b])).toEqual(legacyRound2Cards(b, a));
      expect(hasRound1MatchIn([a, b], [la, lb], 2)).toBe(legacyHasRound1Match(a, b, la, lb));
      expect(unionAll([a, b])).toEqual(legacyUnionDecks(a, b));
      const c = ft();
      const o = ft();
      const m = rng() < 0.5;
      const ce = rng() < 0.5;
      const oe = rng() < 0.5;
      expect(isLastFinisherAmong(0, [c, o], m, [ce, oe])).toBe(legacyIsLastFinisher(c, o, m, ce, oe));
      expect(isLastFinisherAmong(1, [c, o], m, [ce, oe])).toBe(legacyIsLastFinisher(o, c, m, oe, ce));
    }
  });
});
