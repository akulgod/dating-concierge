import { describe, expect, it } from "vitest";
import type { Candidate } from "./place-search";
import {
  enforceMinimums, searchMinimums, searchTarget, enforceFairness, fairTarget, labelOrder, labelPeople, preferenceOrder, rotationOrder, selectPool, shufflePool, toPoolCards, validRankRefs,
} from "./pool";

function cand(ref: number, searchIndex: number, rankInSearch: number, servedBy: string[], over: Partial<Candidate> = {}): Candidate {
  return {
    ref,
    place: { id: `p${ref}`, name: `Place ${ref}`, types: [], location: { lat: 0, lng: 0 }, businessStatus: null, rating: 4.2, ratingCount: 10, priceLevel: null },
    kind: "restaurant",
    searchIndex,
    rankInSearch,
    servedBy,
    foundBy: [searchIndex],
    ...over,
  };
}
const refs = (cs: readonly Candidate[]) => cs.map((c) => c.ref);
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const twenty = () => range(1, 20).map((r) => cand(r, Math.floor((r - 1) / 7), (r - 1) % 7, ["creator", "guest"]));

describe("pool", () => {
  it("AT25: unknown and duplicate refs", () => {
    const c = twenty();
    const valid = validRankRefs([3, 99, 5, 3, 7, 0, 1, 2, 4, 6], c);
    expect(valid).toEqual([3, 5, 7, 1, 2, 4, 6]);
    const order = refs(preferenceOrder(c, valid));
    expect(order.slice(0, 7)).toEqual(valid);
    const firstRot = rotationOrder(c).find((x) => !valid.includes(x.ref))!.ref;
    expect(order[7]).toBe(firstRot);
  });

  it("validRankRefs keeps at most 8", () => {
    expect(validRankRefs(range(1, 12), twenty())).toEqual(range(1, 8));
  });

  it("AT26: rotation", () => {
    const c = [...range(1, 4).map((r) => cand(r, 0, r - 1, ["creator"])), ...range(5, 8).map((r) => cand(r, 1, r - 5, ["creator"])), ...range(9, 12).map((r) => cand(r, 2, r - 9, ["creator"]))];
    expect(refs(rotationOrder(c))).toEqual([1, 5, 9, 2, 6, 10, 3, 7, 11, 4, 8, 12]);
    const u = [...range(1, 4).map((r) => cand(r, 0, r - 1, ["creator"])), cand(5, 1, 0, ["creator"]), ...range(9, 12).map((r) => cand(r, 2, r - 9, ["creator"]))];
    expect(refs(rotationOrder(u)).slice(0, 7)).toEqual([1, 5, 9, 2, 10, 3, 11]);
  });

  it("AT26: no ranking", () => {
    const c = twenty();
    expect(preferenceOrder(c, [])).toEqual(rotationOrder(c));
  });

  function skewed(guestServed: string[][]) {
    const creators = range(1, 10).map((r) => cand(r, 0, r - 1, ["creator"]));
    const guests = guestServed.map((s, i) => cand(11 + i, 1, i, s));
    return [...creators, ...guests];
  }

  it("AT28: guest gets at least 3", () => {
    const c = skewed([["guest"], ["guest"], ["guest"], ["guest"]]);
    const order = preferenceOrder(c, range(1, 8));
    const pool = enforceFairness(order);
    expect(pool).toHaveLength(8);
    expect(pool.filter((x) => x.servedBy.includes("guest"))).toHaveLength(3);
    expect(pool.filter((x) => x.servedBy.includes("creator"))).toHaveLength(5);
    expect(refs(pool).filter((r) => r <= 10)).toEqual([1, 2, 3, 4, 5]);
  });

  it("AT28: guest has only 2", () => {
    const c = skewed([["guest"], ["guest"]]);
    const pool = enforceFairness(preferenceOrder(c, range(1, 8)));
    expect(refs(pool)).toEqual(expect.arrayContaining([11, 12]));
    expect(pool.filter((x) => x.servedBy.includes("creator"))).toHaveLength(6);
  });

  it("AT28: a query-search card counts", () => {
    const c = skewed([["guest"], ["guest"], ["guest"]]);
    const pool = enforceFairness(preferenceOrder(c, range(1, 8)));
    expect(pool.filter((x) => x.servedBy.includes("guest"))).toHaveLength(3);
  });

  it("fairness never drops the other below target", () => {
    const order = [
      ...range(1, 3).map((r) => cand(r, 0, r - 1, ["creator"])),
      cand(4, 1, 0, ["guest"]),
      ...range(5, 8).map((r) => cand(r, 2, r - 5, [])),
      cand(9, 3, 0, ["guest"]),
      cand(10, 3, 1, ["guest"]),
    ];
    const pool = enforceFairness(order);
    expect(refs(pool)).toEqual(expect.arrayContaining([1, 2, 3, 4, 9, 10]));
    expect(pool).toHaveLength(8);
  });

  it("a shared card counts for both", () => {
    const c = range(1, 8).map((r) => cand(r, 0, r - 1, ["creator", "guest"]));
    expect(enforceFairness(c)).toEqual(c);
  });

  it("AT30: deterministic", () => {
    const c = twenty();
    expect(selectPool(c, [3, 5], "s1")).toEqual(selectPool(c, [3, 5], "s1"));
  });

  it("AT30: varies across sessions", () => {
    const c = skewed([["guest"], ["guest"], ["guest"], ["guest"]]);
    const orders = new Set<string>();
    let late = false;
    for (let i = 0; i < 20; i++) {
      const p = selectPool(c, range(1, 8), `s${i}`);
      orders.add(refs(p).join(","));
      if (p.findIndex((x) => x.servedBy.length === 1 && x.servedBy[0] === "creator") >= 3 || p.slice(3).some((x) => x.servedBy[0] === "creator" && x.servedBy.length === 1)) late = true;
    }
    expect(orders.size).toBeGreaterThanOrEqual(2);
    expect(late).toBe(true);
  });

  it("selectPool throws with 7 candidates", () => {
    expect(() => selectPool(twenty().slice(0, 7), [], "s")).toThrow();
  });

  it("labelPeople", () => {
    expect(labelPeople("a")).toEqual(labelPeople("a"));
    const seen = new Set(range(0, 19).map((i) => labelPeople(`s${i}`).join(",")));
    expect(seen).toEqual(new Set(["creator,guest", "guest,creator"]));
    expect(shufflePool(twenty().slice(0, 8), "x")).toHaveLength(8);
  });

  it("AT37: toPoolCards stores only id, kind, position", () => {
    const out = toPoolCards(twenty().slice(0, 8));
    for (const e of out) expect(Object.keys(e).sort()).toEqual(["kind", "placeId", "position"]);
    expect(out.map((e) => e.position)).toEqual(range(1, 8));
  });

  it("toPoolCards throws on a bad place id", () => {
    for (const id of ["", "a b"]) {
      const c = cand(1, 0, 0, ["creator"]);
      c.place = { ...c.place, id };
      expect(() => toPoolCards([c])).toThrow("invalid place id");
    }
  });
});

describe("pool fairness for N people", () => {
  const keys = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
  /** 8 top cards serving only p1/p2, then 2 later cards for each remaining person. */
  function pattern(ks: string[]) {
    const top = range(1, 8).map((r) => cand(r, 0, r - 1, [ks[0], ks[1]]));
    let ref = 9;
    const later = ks.slice(2).flatMap((k) => [0, 1].map(() => { const c = cand(ref, 1, ref - 9, [k]); ref++; return c; }));
    return [...top, ...later];
  }

  it("fairTarget", () => {
    expect([2, 3, 4, 5, 6].map(fairTarget)).toEqual([3, 2, 2, 1, 1]);
  });

  it("AT50: N = 4 each served by >= 2", () => {
    const ks = keys(4);
    const pool = enforceFairness(pattern(ks), ks, 2);
    expect(pool).toHaveLength(8);
    for (const k of ks) expect(pool.filter((c) => c.servedBy.includes(k)).length).toBeGreaterThanOrEqual(2);
  });

  it("AT50: N = 5 each served by >= 1", () => {
    const ks = keys(5);
    const pool = enforceFairness(pattern(ks), ks, 1);
    expect(pool).toHaveLength(8);
    for (const k of ks) expect(pool.filter((c) => c.servedBy.includes(k)).length).toBeGreaterThanOrEqual(1);
  });

  it("fairness can't be met when candidates are missing", () => {
    const ks = keys(4);
    const order = [...range(1, 8).map((r) => cand(r, 0, r - 1, ["p1", "p2"])), cand(9, 1, 0, ["p3"]), cand(10, 1, 1, ["p3"]), cand(11, 1, 2, ["p4"])];
    const pool = enforceFairness(order, ks, 2);
    const n = (k: string) => pool.filter((c) => c.servedBy.includes(k)).length;
    expect(n("p4")).toBe(1);
    expect(n("p3")).toBe(2);
    expect(n("p1")).toBeGreaterThanOrEqual(2);
    expect(n("p2")).toBeGreaterThanOrEqual(2);
  });

  it("labelOrder", () => {
    for (let i = 0; i < 20; i++) {
      const sid = `label${i}`;
      const expected = labelPeople(sid)[0] === "creator" ? ["x", "y"] : ["y", "x"];
      expect(labelOrder(["x", "y"], sid)).toEqual(expected);
    }
    const four = keys(4);
    const out = labelOrder(four, "s");
    expect([...out].sort()).toEqual(four);
    expect(labelOrder(four, "s")).toEqual(out);
  });

  it("selectPool solo has no per-person fairness", () => {
    const c = range(1, 10).map((r) => cand(r, 0, r - 1, ["solo"]));
    const expected = shufflePool(preferenceOrder(c, []).slice(0, 8), "sid");
    expect(selectPool(c, [], "sid", ["solo"])).toEqual(expected);
  });
});

describe("pool mixes every search", () => {
  /** 10 bars from search 0, 10 parks from search 1, refs 1-10 and 11-20. */
  function barsAndParks(servedBy: string[]) {
    return [
      ...range(1, 10).map((r) => cand(r, 0, r - 1, servedBy, { kind: "bar" })),
      ...range(11, 20).map((r) => cand(r, 1, r - 11, servedBy, { kind: "park" })),
    ];
  }
  const kinds = (cs: readonly Candidate[], k: string) => cs.filter((c) => c.kind === k).length;

  it("searchTarget", () => {
    expect([1, 2, 3].map(searchTarget)).toEqual([3, 3, 2]);
    expect(searchTarget(9)).toBe(1);
  });

  it("solo: the model ranks only bars, parks still get 3", () => {
    const c = barsAndParks(["solo"]);
    const pool = selectPool(c, range(1, 8), "sid", ["solo"]);
    expect(pool).toHaveLength(8);
    expect(kinds(pool, "park")).toBe(3);
    expect(kinds(pool, "bar")).toBe(5);
    // The model's best bars are kept, its least-preferred ones swapped out.
    expect(refs(pool.filter((x) => x.kind === "bar")).sort((a, b) => a - b)).toEqual(range(1, 5));
  });

  it("pair who both picked bars and parks: parks still get 3", () => {
    const pool = selectPool(barsAndParks(["creator", "guest"]), range(1, 8), "sid");
    expect(kinds(pool, "park")).toBe(3);
  });

  it("three searches including free text: each gets at least 2", () => {
    const c = [
      ...range(1, 10).map((r) => cand(r, 0, r - 1, ["solo"], { kind: "bar" })),
      ...range(11, 15).map((r) => cand(r, 1, r - 11, ["solo"], { kind: "bar" })),
      ...range(16, 20).map((r) => cand(r, 2, r - 16, ["solo"], { kind: "park" })),
    ];
    const pool = selectPool(c, range(1, 8), "sid", ["solo"]);
    for (const i of [0, 1, 2]) expect(pool.filter((x) => x.foundBy.includes(i)).length).toBeGreaterThanOrEqual(2);
  });

  it("a free-text result also found by a kind search counts for both", () => {
    const shared = cand(9, 0, 8, ["solo"], { kind: "bar", foundBy: [0, 1] });
    const c = [...range(1, 8).map((r) => cand(r, 0, r - 1, ["solo"], { kind: "bar" })), shared, ...range(10, 15).map((r) => cand(r, 2, r - 10, ["solo"], { kind: "park" }))];
    const pool = selectPool(c, range(1, 8), "sid", ["solo"]);
    expect(refs(pool)).toContain(9);
    expect(kinds(pool, "park")).toBeGreaterThanOrEqual(2);
  });

  it("a search with fewer results than its target gives what it has", () => {
    const c = [...range(1, 10).map((r) => cand(r, 0, r - 1, ["solo"], { kind: "bar" })), cand(11, 1, 0, ["solo"], { kind: "park" })];
    expect(kinds(enforceMinimums(preferenceOrder(c, range(1, 8)), searchMinimums(c)), "park")).toBe(1);
  });

  it("per-person fairness still holds alongside the search minimums", () => {
    const c = [
      ...range(1, 10).map((r) => cand(r, 0, r - 1, ["creator"], { kind: "bar" })),
      ...range(11, 20).map((r) => cand(r, 1, r - 11, ["guest"], { kind: "park" })),
    ];
    const pool = selectPool(c, range(1, 8), "sid");
    expect(pool.filter((x) => x.servedBy.includes("guest")).length).toBeGreaterThanOrEqual(3);
  });
});
