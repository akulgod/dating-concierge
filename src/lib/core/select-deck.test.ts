import { describe, expect, it } from "vitest";
import { CATALOGUE } from "./catalogue.fixture";
import { seededRandom } from "./random";
import { DECK_SIZE, selectDeck, selectSharedDeck, type DeckCandidate, type Interest } from "./select-deck";

const chips = (...c: string[]): Interest => ({ categories: c, matchedIds: [] });
const cat = (id: string) => CATALOGUE.find((a) => a.id === id)!.category;
const SEEDS = Array.from({ length: 20 }, (_, i) => `seed-${i}`);
const count = (ids: string[], cats: string[]) =>
  ids.filter((i) => cats.includes(cat(i))).length;
const run = (c: Interest, g: Interest, cand: readonly DeckCandidate[] = CATALOGUE) =>
  SEEDS.map((s) => selectSharedDeck(cand, c, g, s));

describe("selectSharedDeck (legacy, removed in T08)", () => {
  it("AT8: full overlap fills from the one shared category", () => {
    for (const d of run(chips("food-drink", "outdoors", "chill"), chips("food-drink", "active", "culture"))) {
      expect(new Set(d)).toEqual(new Set(CATALOGUE.filter((a) => a.category === "food-drink").map((a) => a.id)));
    }
  });

  it("AT9: shared first, then one per side", () => {
    for (const d of run(chips("culture", "chill", "outdoors"), chips("culture", "active", "entertainment"))) {
      expect(d).toHaveLength(5);
      expect(count(d, ["culture"])).toBe(3);
      expect(count(d, ["chill", "outdoors"])).toBe(1);
      expect(count(d, ["active", "entertainment"])).toBe(1);
    }
  });

  it("AT10: no overlap splits 3/2 with distinct categories per side", () => {
    const cc = ["food-drink", "entertainment", "active"];
    const gc = ["outdoors", "culture", "chill"];
    for (const d of run(chips(...cc), chips(...gc))) {
      expect(d).toHaveLength(5);
      const a = d.filter((i) => cc.includes(cat(i)));
      const b = d.filter((i) => gc.includes(cat(i)));
      expect([a.length, b.length].sort()).toEqual([2, 3]);
      expect(new Set(a.map(cat)).size).toBe(a.length);
      expect(new Set(b.map(cat)).size).toBe(b.length);
    }
  });

  it("AT11: typed matches are included, rest splits 2/1", () => {
    const c: Interest = { categories: ["food-drink", "culture", "chill"], matchedIds: ["id-bowling", "id-karaoke"] };
    const g = chips("active", "entertainment", "outdoors");
    for (const d of run(c, g)) {
      expect(d).toContain("id-bowling");
      expect(d).toContain("id-karaoke");
      const rest = d.filter((i) => i !== "id-bowling" && i !== "id-karaoke");
      const cn = rest.filter((i) => ["food-drink", "culture", "chill"].includes(cat(i))).length;
      const gn = rest.filter((i) => ["active", "entertainment", "outdoors"].includes(cat(i))).length;
      expect([cn, gn].sort()).toEqual([1, 2]);
    }
  });

  it("AT12: rotates across shared categories", () => {
    const cs = ["culture", "chill", "active"];
    for (const d of run(chips(...cs), chips(...cs))) {
      expect(d).toHaveLength(5);
      for (const k of cs) {
        const n = count(d, [k]);
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(2);
      }
    }
  });

  it("AT13: small interests are topped up from the rest", () => {
    const cand: DeckCandidate[] = [
      ...["c1", "c2"].map((id, i) => ({ id, category: "culture", position: i + 1, active: true })),
      { id: "h1", category: "chill", position: 3, active: true },
      ...["f1", "f2", "f3", "f4", "f5"].map((id, i) => ({ id, category: "food-drink", position: i + 4, active: true })),
    ];
    const x = chips("culture", "chill", "outdoors");
    for (const d of run(x, x, cand)) {
      expect(d).toEqual(expect.arrayContaining(["c1", "c2", "h1"]));
      expect(d.filter((i) => i.startsWith("f"))).toHaveLength(2);
    }
  });

  it("AT14: fewer than 5 active returns them all", () => {
    const cand = CATALOGUE.slice(0, 7).map((a, i) => ({ ...a, active: i < 4 }));
    for (const d of run(chips("active"), chips("chill"), cand)) {
      expect(d).toHaveLength(4);
      expect(new Set(d)).toEqual(new Set(cand.slice(0, 4).map((a) => a.id)));
    }
  });

  it("AT15: inactive activities are never picked", () => {
    const cand = CATALOGUE.map((a) => (a.slug === "museum" ? { ...a, active: false } : a));
    const x = chips("culture", "chill", "outdoors");
    for (const d of run(x, x, cand)) expect(d).not.toContain("id-museum");
  });

  it("AT15b: matched ids of inactive activities are ignored", () => {
    const cand = CATALOGUE.map((a) => (a.slug === "museum" ? { ...a, active: false } : a));
    const c: Interest = { categories: [], matchedIds: ["id-museum"] };
    for (const d of run(c, chips("outdoors"), cand)) expect(d).not.toContain("id-museum");
  });

  it("AT16a: same inputs and seed give the same deck", () => {
    const a = selectSharedDeck(CATALOGUE, chips("culture", "chill", "outdoors"), chips("culture", "active", "entertainment"), "s");
    const b = selectSharedDeck(CATALOGUE, chips("culture", "chill", "outdoors"), chips("culture", "active", "entertainment"), "s");
    expect(a).toEqual(b);
  });

  const at9 = () => run(chips("culture", "chill", "outdoors"), chips("culture", "active", "entertainment"));

  it("AT16b: different seeds give different decks", () => {
    expect(new Set(at9().map((d) => JSON.stringify(d))).size).toBeGreaterThanOrEqual(2);
  });

  it("AT17: order is shuffled", () => {
    const culture = new Set(CATALOGUE.filter((a) => a.category === "culture").map((a) => a.id));
    expect(at9().some((d) => !d.slice(0, 3).every((i) => culture.has(i)))).toBe(true);
  });

  it("text priority within both", () => {
    const c: Interest = { categories: ["entertainment", "food-drink", "active"], matchedIds: ["id-karaoke"] };
    for (const d of run(c, chips("entertainment", "food-drink", "active"))) expect(d).toContain("id-karaoke");
  });

  it("text priority within one side", () => {
    const c: Interest = { categories: ["food-drink", "culture", "chill"], matchedIds: ["id-hike"] };
    const food = new Set(CATALOGUE.filter((a) => a.category === "food-drink").map((a) => a.id));
    for (const d of run(c, chips("food-drink", "active", "entertainment"))) expect(new Set(d)).toEqual(food);
    for (const d of run(c, chips("active", "entertainment", "culture"))) expect(d).toContain("id-hike");
  });

  it("AT42: deck stays 5 and interests are untouched", () => {
    const c: Interest = {
      categories: ["food-drink", "entertainment", "active"],
      matchedIds: ["id-bowling", "id-karaoke", "id-arcade", "id-museum", "id-hike"],
    };
    const g = chips("outdoors", "culture", "chill");
    const cBefore = structuredClone(c);
    const gBefore = structuredClone(g);
    for (const s of SEEDS) expect(selectSharedDeck(CATALOGUE, c, g, s)).toHaveLength(DECK_SIZE);
    expect(c).toEqual(cBefore);
    expect(g).toEqual(gBefore);
  });

  it("is pure and independent of catalogue order", () => {
    const cand = [...CATALOGUE];
    const copy = structuredClone(cand);
    const c = chips("culture", "chill", "outdoors");
    const g = chips("culture", "active", "entertainment");
    const shuffled = [...cand].reverse().sort((a, b) => (a.id < b.id ? -1 : 1));
    for (const s of SEEDS) {
      expect(selectSharedDeck(shuffled, c, g, s)).toEqual(selectSharedDeck(cand, c, g, s));
    }
    expect(cand).toEqual(copy);
  });

  it("returns [] with no active activities", () => {
    expect(selectSharedDeck(CATALOGUE.map((a) => ({ ...a, active: false })), chips("chill"), chips("chill"), "s")).toEqual([]);
  });
});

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
