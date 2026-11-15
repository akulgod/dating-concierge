import { describe, expect, it } from "vitest";
import { CATALOGUE } from "./catalogue.fixture";
import { seededRandom } from "./random";
import { selectDeck, type DeckCandidate, type Interest } from "./select-deck";

const cat = (id: string) => CATALOGUE.find((a) => a.id === id)!.category;
const count = (ids: string[], cats: string[]) =>
  ids.filter((i) => cats.includes(cat(i))).length;

describe("seededRandom", () => {
  it("is deterministic per seed, varies across seeds, stays in [0, 1)", () => {
    const first = (s: string) => { const r = seededRandom(s); return Array.from({ length: 5 }, r); };
    expect(first("a")).toEqual(first("a"));
    expect(first("a")[0]).not.toBe(first("b")[0]);
    const r = seededRandom("x");
    for (let i = 0; i < 1000; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe("selectDeck (per person)", () => {
  const me = (cats: string[], matched: string[] = []): Interest => ({ categories: cats, matchedIds: matched });
  const SEEDS_P = Array.from({ length: 20 }, (_, i) => `participant-${i}`);
  const decks = (i: Interest, cand: readonly DeckCandidate[] = CATALOGUE) =>
    SEEDS_P.map((s) => selectDeck(cand, i, s));
  const retire = (pred: (a: DeckCandidate & { slug?: string }) => boolean) =>
    CATALOGUE.map((a) => (pred(a) ? { ...a, active: false } : a));

  it("AT12: three small chips spread 2/2/1", () => {
    const cs = ["culture", "chill", "outdoors"];
    for (const d of decks(me(cs))) {
      expect(d).toHaveLength(5);
      expect(count(d, cs)).toBe(5);
      for (const k of cs) {
        expect(count(d, [k])).toBeGreaterThanOrEqual(1);
        expect(count(d, [k])).toBeLessThanOrEqual(2);
      }
    }
  });

  it("AT13: matched first, then one per chip", () => {
    for (const d of decks(me(["food-drink", "culture", "chill"], ["id-bowling", "id-karaoke"]))) {
      expect(d).toHaveLength(5);
      expect(d).toContain("id-bowling");
      expect(d).toContain("id-karaoke");
      for (const k of ["food-drink", "culture", "chill"]) expect(count(d, [k])).toBe(1);
    }
  });

  it("AT14: five matched ids are the deck", () => {
    const m = ["id-bowling", "id-karaoke", "id-hike", "id-museum", "id-spa-day"];
    for (const d of decks(me(["food-drink", "active", "entertainment"], m))) {
      expect(new Set(d)).toEqual(new Set(m));
    }
  });

  it("AT15: all six chips give five different categories", () => {
    const all = ["food-drink", "entertainment", "active", "outdoors", "culture", "chill"];
    for (const d of decks(me(all))) expect(new Set(d.map(cat)).size).toBe(5);
  });

  it("AT16: small chosen categories are topped up", () => {
    const cand = retire((a) => a.category === "chill" || a.category === "outdoors");
    for (const d of decks(me(["culture", "chill", "outdoors"]), cand)) {
      expect(d).toHaveLength(5);
      expect(count(d, ["culture"])).toBe(3);
      expect(count(d, ["chill", "outdoors"])).toBe(0);
    }
  });

  it("AT17: fewer than 5 active returns them all", () => {
    const cand = CATALOGUE.map((a, i) => ({ ...a, active: i < 4 }));
    for (const d of decks(me(["active"]), cand)) {
      expect(d).toHaveLength(4);
      expect(new Set(d)).toEqual(new Set(cand.slice(0, 4).map((a) => a.id)));
    }
  });

  it("AT17: retired activities never appear", () => {
    const cand = retire((a) => a.id === "id-museum");
    for (const d of decks(me(["culture", "chill"], ["id-museum"]), cand)) {
      expect(d).not.toContain("id-museum");
    }
  });

  it("AT4: guest chips stay within their categories", () => {
    const cs = ["active", "outdoors", "entertainment"];
    for (const d of decks(me(cs))) expect(count(d, cs)).toBe(d.length);
    for (const d of decks(me(cs, ["id-spa-day"]))) {
      expect(d.filter((i) => !cs.includes(cat(i)) && i !== "id-spa-day")).toEqual([]);
    }
  });

  it("AT18: the signature takes one person's interest only", () => {
    expect(selectDeck.length).toBe(3);
    const i = me(["culture", "chill", "outdoors"]);
    const first = selectDeck(CATALOGUE, i, "participant-0");
    for (let n = 0; n < 10; n++) expect(selectDeck(CATALOGUE, i, "participant-0")).toEqual(first);
  });

  it("AT19: same seed, same deck", () => {
    const i = me(["culture", "chill", "outdoors"]);
    expect(selectDeck(CATALOGUE, i, "s")).toEqual(selectDeck(CATALOGUE, i, "s"));
  });

  it("AT19: identical picks, different participants differ", () => {
    const ds = decks(me(["culture", "chill", "outdoors"])).map((d) => JSON.stringify(d));
    expect(new Set(ds).size).toBeGreaterThanOrEqual(2);
  });

  it("AT19: matched cards are not always first", () => {
    const ds = decks(me(["food-drink", "culture", "chill"], ["id-bowling", "id-karaoke"]));
    expect(
      ds.every((d) => d.slice(0, 2).includes("id-bowling") && d.slice(0, 2).includes("id-karaoke")),
    ).toBe(false);
  });

  it("tier 1 counts toward rotation", () => {
    for (const d of decks(me(["active", "outdoors", "culture"], ["id-bowling"]))) {
      expect(count(d, ["active"])).toBeLessThanOrEqual(2);
      expect(count(d, ["outdoors"])).toBeGreaterThanOrEqual(1);
      expect(count(d, ["culture"])).toBeGreaterThanOrEqual(1);
    }
  });

  it("independent of catalogue input order", () => {
    const i = me(["culture", "chill", "outdoors"], ["id-bowling"]);
    const rev = [...CATALOGUE].reverse();
    for (const s of SEEDS_P) expect(selectDeck(rev, i, s)).toEqual(selectDeck(CATALOGUE, i, s));
  });

  it("no active activities gives []", () => {
    expect(selectDeck(retire(() => true), me(["chill"]), "s")).toEqual([]);
  });

  it("inactive matched ids are ignored", () => {
    const cand = retire((a) => a.id === "id-museum");
    for (const d of decks(me([], ["id-museum"]), cand)) {
      expect(d).not.toContain("id-museum");
      expect(d).toHaveLength(5);
    }
  });
});
