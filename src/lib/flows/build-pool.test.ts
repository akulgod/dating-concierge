import { afterEach, describe, expect, it, vi } from "vitest";
import type { PlacesFailure } from "@/lib/core/log-event";
import { KIND_INFO, placeKindsFor, PLACES_CHIPS, type Bounds, type PlacesChipId, type RawPlace, type TextSearchRequest } from "@/lib/core/places";
import { collectCandidates, planGroupSearches, toTextSearch } from "@/lib/core/place-search";
import { labelOrder, labelPeople, selectPool, toPoolCards, validRankRefs, type PoolCardInsert } from "@/lib/core/pool";
import { logEvent } from "@/lib/core/log-event";
import type { RankCandidate, RankPerson } from "@/lib/llm/rank";
import {
  buildPool,
  toPoolCardRows,
  withMixInPeople,
  type BuildPoolDeps,
  type PlacesSearchResult,
  type PoolBuildInputs,
} from "./build-pool";

const spies = (["log", "info", "warn", "error"] as const).map((m) =>
  vi.spyOn(console, m).mockImplementation(() => {}),
);
const logged = () => spies.flatMap((s) => s.mock.calls.flat()).map((a) => String(a));
const LOG_OK = /^\[preferences\] (places_fallback:[a-z_]+|places_rank_fallback)$/;
afterEach(() => {
  for (const l of logged()) expect(l).toMatch(LOG_OK);
  spies.forEach((s) => s.mockClear());
  vi.useRealTimers();
});

const SID = "5c1e8f0a-1111-4222-8333-444455556666";
const B: Bounds = { south: 18.53, west: 73.88, north: 18.55, east: 73.91 };
const inputs = (over: Partial<{ cq: string | null; gq: string | null }> = {}): PoolBuildInputs => ({
  bounds: B,
  people: [
    { key: "creator", chips: ["eat", "parks", "museums"], freeText: "ramen please, near my office", query: over.cq === undefined ? "ramen" : over.cq },
    { key: "guest", chips: ["eat", "drinks", "games"], freeText: "rooftop bar with Sam", query: over.gq === undefined ? "rooftop bar" : over.gq },
  ],
});

function places(n: number, prefix: string, type = "restaurant"): RawPlace[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `ChIJ${prefix}${i}`,
    name: `Place ${prefix}${i}`,
    types: [type],
    location: { lat: 18.54, lng: 73.89 },
    businessStatus: "OPERATIONAL",
    rating: 4.5,
    ratingCount: 100,
    priceLevel: 2,
  }));
}

function typeFor(req: TextSearchRequest): string {
  const hit = Object.values(KIND_INFO).find((k) => k.term === req.textQuery);
  return hit?.acceptedTypes[0] ?? "restaurant";
}

type Over = Partial<BuildPoolDeps> & { in?: PoolBuildInputs | null };
function fake(over: Over = {}) {
  const calls: string[] = [];
  const searches: TextSearchRequest[] = [];
  const ranks: { candidates: RankCandidate[]; people: RankPerson[] }[] = [];
  const saved: PoolCardInsert[][] = [];
  let claims = 0;
  const letters = "abcdefg";
  const deps: BuildPoolDeps = {
    async loadInputs() {
      calls.push("loadInputs");
      return over.in === undefined ? inputs() : over.in;
    },
    async claim() {
      calls.push("claim");
      await Promise.resolve();
      return claims++ === 0;
    },
    hasKey: true,
    async search(req) {
      calls.push("search");
      const n = searches.push(req);
      return { ok: true, value: places(20, letters[n - 1], typeFor(req)) };
    },
    async rank(candidates, people) {
      calls.push("rank");
      ranks.push({ candidates, people });
      return [1, 2, 3, 4, 5, 6, 7, 8];
    },
    async saveBuilt(_s, cards) {
      calls.push("saveBuilt");
      saved.push(cards);
      return true;
    },
    async saveFallback() {
      calls.push("saveFallback");
      return true;
    },
    log: logEvent,
    ...over,
  };
  delete (deps as Partial<Over>).in;
  const count = (n: string) => calls.filter((c) => c === n).length;
  return { deps, calls, searches, ranks, saved, count };
}

const FAILS: PlacesFailure[] = ["timeout", "network", "quota", "rate_limit", "auth", "server_error", "invalid_response"];

describe("buildPool", () => {
  it("happy path builds 8 cards with no log line", async () => {
    const f = fake();
    expect(await buildPool(f.deps, SID)).toBe("built");
    expect(f.count("saveBuilt")).toBe(1);
    expect(f.saved[0].map((c) => c.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(f.count("saveFallback")).toBe(0);
    expect(logged()).toEqual([]);
  });

  it("AT13: the only write is saveBuilt, called last", async () => {
    const f = fake();
    await buildPool(f.deps, SID);
    expect(f.calls[f.calls.length - 1]).toBe("saveBuilt");
    expect(f.calls.filter((c) => /save|erase|clear/i.test(c))).toEqual(["saveBuilt"]);
  });

  it("AT20: concurrent builds claim once", async () => {
    const f = fake();
    const r = await Promise.all([buildPool(f.deps, SID), buildPool(f.deps, SID)]);
    expect([...r].sort()).toEqual(["already_claimed", "built"]);
    expect(f.count("search")).toBeLessThanOrEqual(3);
    expect(f.count("rank")).toBe(1);
  });

  it("not_ready: nothing claimed or called", async () => {
    const f = fake({ in: null });
    expect(await buildPool(f.deps, SID)).toBe("not_ready");
    expect(f.calls).toEqual(["loadInputs"]);
  });

  it("AT21: what reaches Google", async () => {
    const f = fake();
    await buildPool(f.deps, SID);
    const terms = Object.values(KIND_INFO).map((k) => k.term);
    for (const s of f.searches) {
      expect(Object.keys(s).sort()).toEqual(["bounds", "includedType", "textQuery"]);
      expect(s.bounds).toEqual(B);
      expect([...terms, "ramen", "rooftop bar"]).toContain(s.textQuery);
    }
    const all = JSON.stringify(f.searches);
    for (const bad of ["near my office", "Sam", "Koregaon", SID, "eat", "parks", "museums", "drinks", "games"]) {
      expect(all).not.toContain(bad);
    }
    expect(all).not.toContain('"ramen","rooftop bar"');
  });

  it("AT22: plan through the flow", async () => {
    const f = fake();
    await buildPool(f.deps, SID);
    expect(f.searches).toHaveLength(3);
    expect(f.searches[0].textQuery).toBe("restaurant");
    expect(f.searches.slice(1).map((s) => s.textQuery).sort()).toEqual(["ramen", "rooftop bar"]);
  });

  it("AT22/R44: no queries gives kind terms only", async () => {
    const f = fake({ in: inputs({ cq: null, gq: null }) });
    await buildPool(f.deps, SID);
    const terms = Object.values(KIND_INFO).map((k) => k.term);
    expect(f.searches.length).toBeGreaterThan(0);
    for (const s of f.searches) expect(terms).toContain(s.textQuery);
  });

  it("AT24: what reaches the ranking call", async () => {
    const f = fake();
    await buildPool(f.deps, SID);
    const { candidates, people } = f.ranks[0];
    const [firstRole] = labelPeople(SID);
    const inp = inputs();
    const [creatorP, guestP] = inp.people;
    const first = firstRole === "creator" ? creatorP : guestP;
    const second = firstRole === "creator" ? guestP : creatorP;
    expect(people[0]).toEqual({ label: "person 1", chips: first.chips.map(chipLabelOf), text: first.freeText });
    expect(people[1]).toEqual({ label: "person 2", chips: second.chips.map(chipLabelOf), text: second.freeText });
    for (const c of candidates) {
      expect(Object.keys(c).sort()).toEqual(["kind", "name", "priceLevel", "rating", "ratingCount", "ref"]);
    }
    const s = JSON.stringify(f.ranks[0]);
    expect(s).not.toContain('"query"');
    expect(s).not.toContain("ChIJ");
    expect(s).not.toContain("18.5");
    expect(s).not.toContain("73.8");
  });

  it("AT25: partial ranking keeps the valid refs", async () => {
    const f = fake({ async rank() { return [2, 99, 2, 5]; } });
    expect(await buildPool(f.deps, SID)).toBe("built");
    expect(f.saved[0]).toHaveLength(8);
    const ids = f.saved[0].map((c) => c.placeId);
    expect(ids).toContain("ChIJa1");
    expect(ids).toContain("ChIJa4");
    expect(logged()).toEqual(["[preferences] places_rank_fallback"]);
  });

  it.each([["rejects", async () => { throw new Error("boom"); }], ["null", async () => null]])(
    "AT26: ranking %s still builds from the rotation",
    async (_n, rank) => {
      const f = fake({ rank });
      expect(await buildPool(f.deps, SID)).toBe("built");
      expect(f.saved[0]).toHaveLength(8);
      expect(logged()).toEqual(["[preferences] places_rank_fallback"]);
    },
  );

  it.each(FAILS)("AT27/AT14: search failure %s falls back", async (reason) => {
    const f = fake({ async search(): Promise<PlacesSearchResult> { return { ok: false, reason }; } });
    expect(await buildPool(f.deps, SID)).toBe("fallback");
    expect(f.count("saveFallback")).toBe(1);
    expect(f.count("saveBuilt")).toBe(0);
    expect(f.count("rank")).toBe(0);
    expect(f.calls[f.calls.length - 1]).toBe("saveFallback");
    expect(logged()).toEqual([`[preferences] places_fallback:${reason}`]);
  });

  it("AT27: the first failure in plan order names the reason", async () => {
    let n = 0;
    const f = fake({
      async search(): Promise<PlacesSearchResult> {
        const i = n++;
        return i === 1 ? { ok: false, reason: "quota" } : i === 2 ? { ok: false, reason: "auth" } : { ok: true, value: places(20, "z") };
      },
    });
    await buildPool(f.deps, SID);
    expect(logged()).toEqual(["[preferences] places_fallback:quota"]);
  });

  it("AT27/AT14: no key falls back with zero searches", async () => {
    const f = fake({ hasKey: false });
    expect(await buildPool(f.deps, SID)).toBe("fallback");
    expect(f.count("search")).toBe(0);
    expect(f.count("saveBuilt")).toBe(0);
    expect(f.calls[f.calls.length - 1]).toBe("saveFallback");
    expect(logged()).toEqual(["[preferences] places_fallback:no_key"]);
  });

  it("AT27: 7 eligible places fall back as too_few", async () => {
    const f = fake({
      async search(req) {
        return { ok: true, value: req.textQuery === "restaurant" ? places(7, "a") : [] };
      },
    });
    expect(await buildPool(f.deps, SID)).toBe("fallback");
    expect(f.count("rank")).toBe(0);
    expect(logged()).toEqual(["[preferences] places_fallback:too_few"]);
  });

  it("fallback lost the race logs nothing", async () => {
    const f = fake({ hasKey: false, async saveFallback() { return false; } });
    expect(await buildPool(f.deps, SID)).toBe("fallback");
    expect(logged()).toEqual([]);
  });

  it("lost_race when saveBuilt returns false", async () => {
    const f = fake({ async saveBuilt() { return false; } });
    expect(await buildPool(f.deps, SID)).toBe("lost_race");
  });

  it("a throwing search counts as network", async () => {
    const f = fake({ async search() { throw new Error("x"); } });
    expect(await buildPool(f.deps, SID)).toBe("fallback");
    expect(logged()).toEqual(["[preferences] places_fallback:network"]);
  });

  it("AT29: timing stays within 10 s", async () => {
    vi.useFakeTimers();
    const wait = () => new Promise<void>((r) => setTimeout(r, 2900));
    const f = fake({
      async search(req) { await wait(); return { ok: true, value: places(20, req.textQuery.slice(0, 2), typeFor(req)) }; },
      async rank() { await wait(); return [1, 2, 3, 4, 5, 6, 7, 8]; },
    });
    const p = buildPool(f.deps, SID);
    await vi.advanceTimersByTimeAsync(5800);
    expect(await p).toBe("built");
  });

  it("AT37: only place id, kind and position are saved", async () => {
    const f = fake();
    await buildPool(f.deps, SID);
    for (const c of f.saved[0]) expect(Object.keys(c).sort()).toEqual(["kind", "placeId", "position"]);
    const offered = new Set(
      f.searches.flatMap((_s, i) => places(20, "abcdefg"[i]).map((p) => p.id)),
    );
    for (const c of f.saved[0]) expect(offered.has(c.placeId)).toBe(true);
  });

  it("AT41: a throwing save rejects and logs nothing sensitive", async () => {
    const f = fake({ async saveBuilt() { throw new Error("Japanese near my office Koregaon"); } });
    await expect(buildPool(f.deps, SID)).rejects.toThrow();
    expect(logged().join(" ")).not.toMatch(/Koregaon|office|ramen|Place |ChIJ|Error/);
  });

  it("AT48: call counts", async () => {
    const f = fake();
    await buildPool(f.deps, SID);
    expect(f.count("search")).toBeLessThanOrEqual(3);
    expect(f.count("rank")).toBe(1);
  });
});

const person = (key: string, chips: string[], q: string | null, text: string | null = `text of ${key}`) => ({
  key,
  chips,
  freeText: text,
  query: q,
});

describe("buildPool for N people", () => {
  it("AT45: not ready", async () => {
    const f = fake({ in: null });
    expect(await buildPool(f.deps, SID)).toBe("not_ready");
    expect(f.calls).toEqual(["loadInputs"]);
  });

  it("AT46: solo builds", async () => {
    const f = fake({ in: { bounds: B, people: [person("solo", ["eat", "coffee", "parks"], null)] } });
    expect(await buildPool(f.deps, SID)).toBe("built");
    expect(f.count("rank")).toBe(1);
    expect(f.ranks[0].people.map((p) => p.label)).toEqual(["person 1"]);
    expect(f.saved[0]).toHaveLength(8);
  });

  const six = () => ({
    bounds: B,
    people: ["a", "b", "c", "d", "e", "f"].map((k, i) =>
      person(`p-${k}`, ["eat", "drinks", "parks", "museums", "games", "coffee"].slice(i % 3, (i % 3) + 3), `query ${k}`),
    ),
  });

  it("AT48: six people", async () => {
    const inp = six();
    const f = fake({ in: inp });
    expect(await buildPool(f.deps, SID)).toBe("built");
    expect(f.count("search")).toBeLessThanOrEqual(3);
    const terms = Object.values(KIND_INFO).map((k) => k.term);
    for (const s of f.searches) expect([...terms, ...inp.people.map((p) => p.query)]).toContain(s.textQuery);
    expect(f.count("rank")).toBe(1);
    const keys = inp.people.map((p) => p.key);
    expect(f.ranks[0].people.map((p) => p.label)).toEqual(keys.map((_, i) => `person ${i + 1}`));
    expect(f.ranks[0].people.map((p) => p.text)).toEqual(
      labelOrder(keys, SID).map((k) => inp.people.find((p) => p.key === k)!.freeText),
    );
  });

  it("AT63: one ranking call and at most 3 searches for six", async () => {
    const f = fake({ in: six() });
    await buildPool(f.deps, SID);
    expect(f.count("search")).toBeLessThanOrEqual(3);
    expect(f.count("rank")).toBe(1);
    expect(f.count("saveBuilt")).toBe(1);
    expect(logged()).toEqual([]);
  });

  it("AT50 via build: every person is served by at least 2 places", async () => {
    const inp = {
      bounds: B,
      people: [
        person("w", ["eat"], null),
        person("x", ["eat"], null),
        person("y", ["parks"], null),
        person("z", ["drinks"], null),
      ],
    };
    const f = fake({
      in: inp,
      async search(req) {
        f.searches.push(req);
        return { ok: true, value: places(20, `s${f.searches.length}`, typeFor(req)) };
      },
      async rank() { return [1, 2, 3, 4, 5, 6, 7, 8]; },
    });
    expect(await buildPool(f.deps, SID)).toBe("built");
    const ids = f.saved[0].map((c) => c.placeId);
    const kinds = new Set(f.saved[0].map((c) => c.kind));
    expect(ids).toHaveLength(8);
    // the top 8 are all from the first search; fairness must pull in the other kinds
    expect(kinds.size).toBeGreaterThan(1);
  });

  it("the pair labels are unchanged", async () => {
    for (let i = 0; i < 20; i++) {
      const sid = `5c1e8f0a-1111-4222-8333-4444555566${String(i).padStart(2, "0")}`;
      const f = fake();
      await buildPool(f.deps, sid);
      const expected = labelPeople(sid).map((r) => (r === "creator" ? "ramen please, near my office" : "rooftop bar with Sam"));
      expect(f.ranks[0].people.map((p) => p.text)).toEqual(expected);
    }
  });
});

describe("mix-in people", () => {
  const creator = person("creator-id", ["coffee", "museums"], "quiet cafe", "quiet");
  const withSets = (sets: string[][]) => ({ bounds: B, people: withMixInPeople([creator], sets) });

  it("no mix-ins: same people", () => {
    const people = [creator];
    expect(withMixInPeople(people, [])).toBe(people);
  });

  it("appends chips-only people", () => {
    const out = withMixInPeople([creator], [["eat", "games"], ["parks"]]);
    expect(out).toHaveLength(3);
    expect(out.slice(1)).toEqual([
      { key: "mix-1", chips: ["eat", "games"], freeText: null, query: null },
      { key: "mix-2", chips: ["parks"], freeText: null, query: null },
    ]);
  });

  it("mix-ins plan as extra people", async () => {
    const inp = withSets([["eat", "games"], ["parks"]]);
    const f = fake({ in: inp });
    expect(await buildPool(f.deps, SID)).toBe("built");
    const planned = planGroupSearches(
      inp.people.map((p) => ({ key: p.key, kinds: placeKindsFor(p.chips), query: p.query })),
      SID,
    );
    expect(f.searches).toEqual(planned.map((s) => toTextSearch(s, B)));
    expect(f.searches.length).toBeLessThanOrEqual(3);
    const setOnly = new Set(placeKindsFor(["eat", "games", "parks"]));
    for (const k of placeKindsFor(["coffee", "museums"])) setOnly.delete(k);
    expect(planned.some((s) => s.type === "kind" && setOnly.has(s.kind))).toBe(true);
  });

  it("ranking sees person 1 to 3, chips only", async () => {
    const f = fake({ in: withSets([["eat", "games"], ["parks"]]) });
    await buildPool(f.deps, SID);
    expect(f.ranks).toHaveLength(1);
    const ppl = f.ranks[0].people;
    expect(ppl.map((p) => p.label)).toEqual(["person 1", "person 2", "person 3"]);
    expect(ppl.filter((p) => p.text === "quiet")).toHaveLength(1);
    const sets = ppl.filter((p) => p.text === null);
    expect(sets.map((p) => p.chips).sort()).toEqual([["eat", "games"], ["parks"]].map((c) => c.map(chipLabelOf)).sort());
    const all = JSON.stringify([f.ranks, f.searches]);
    expect(all).not.toContain("mix-1");
    expect(all).not.toContain("mix-2");
  });

  it("fairness counts the sets", async () => {
    const inp = withSets([["eat", "games"], ["parks"]]);
    const f = fake({ in: inp });
    await buildPool(f.deps, SID);
    const planned = planGroupSearches(
      inp.people.map((p) => ({ key: p.key, kinds: placeKindsFor(p.chips), query: p.query })),
      SID,
    );
    const letters = "abcdefg";
    const values = planned.map((s, i) => places(20, letters[i], typeFor(toTextSearch(s, B))));
    const keys = inp.people.map((p) => p.key);
    const cands = collectCandidates(planned, values, B, keys);
    const valid = validRankRefs([1, 2, 3, 4, 5, 6, 7, 8], cands);
    expect(f.saved[0]).toEqual(toPoolCards(selectPool(cands, valid, SID, ["creator-id", "mix-1", "mix-2"])));
  });

  it("five sets make six people", async () => {
    const f = fake({ in: withSets([["eat"], ["parks"], ["drinks"], ["games"], ["coffee"]]) });
    expect(await buildPool(f.deps, SID)).toBe("built");
    expect(f.ranks[0].people.map((p) => p.label)).toEqual([1, 2, 3, 4, 5, 6].map((n) => `person ${n}`));
    expect(f.searches.length).toBeLessThanOrEqual(3);
  });
});

describe("toPoolCardRows", () => {
  it("maps to the RPC's exact keys", () => {
    expect(toPoolCardRows([{ position: 1, placeId: "ChIJa", kind: "bar" }])).toEqual([
      { position: 1, place_id: "ChIJa", kind: "bar" },
    ]);
  });
});

function chipLabelOf(id: string): string {
  return PLACES_CHIPS[id as PlacesChipId].label;
}
