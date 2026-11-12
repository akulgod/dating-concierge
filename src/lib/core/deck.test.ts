import { describe, expect, it } from "vitest";
import { buildDeck, nextCardIndex } from "./deck";

const deck = Array.from({ length: 25 }, (_, i) => `a${i + 1}`);

describe("nextCardIndex", () => {
  it("starts at the first card with no swipes", () => {
    expect(nextCardIndex(deck, [])).toBe(0);
  });

  it("AT6: after 10 of 25 swiped, resumes at card 11 (index 10)", () => {
    expect(nextCardIndex(deck, deck.slice(0, 10))).toBe(10);
  });

  it("AT10: after card 5 is swiped, the next is card 6", () => {
    expect(nextCardIndex(deck, deck.slice(0, 5))).toBe(5);
  });

  it("returns the first gap in deck order, not the count", () => {
    expect(nextCardIndex(deck, ["a1", "a2", "a4"])).toBe(2);
  });

  it("ignores swipes order and ids not in the deck", () => {
    expect(nextCardIndex(deck, ["zzz", "a2", "a1"])).toBe(2);
  });

  it("returns deck.length when every card is swiped", () => {
    expect(nextCardIndex(deck, [...deck].reverse())).toBe(25);
  });
});

describe("buildDeck", () => {
  const rows = [
    { id: "c", position: 3, active: true },
    { id: "x", position: 2, active: false },
    { id: "a", position: 1, active: true },
    { id: "b", position: 2, active: true },
  ];

  it("R7: drops inactive rows and sorts by position whatever the input order", () => {
    expect(buildDeck(rows)).toEqual(["a", "b", "c"]);
    expect(buildDeck([...rows].reverse())).toEqual(["a", "b", "c"]);
  });

  it("returns ids only, and does not mutate the input", () => {
    const copy = structuredClone(rows);
    expect(buildDeck(rows).every((id) => typeof id === "string")).toBe(true);
    expect(rows).toEqual(copy);
  });

  it("is empty when nothing is active", () => {
    expect(buildDeck([{ id: "a", position: 1, active: false }])).toEqual([]);
  });
});
