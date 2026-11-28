import { describe, expect, it } from "vitest";
import {
  BOUNDS_COPY_MAX_MS,
  canCopyBounds,
  classifyArea,
  collectCandidates,
  inBounds,
  planGroupSearches,
  planSearches,
  toTextSearch,
  type PlannedSearch,
  type SearchPerson,
} from "./place-search";
import { PLACE_KINDS, placeKindsFor, type PlaceKind, type RawPlace } from "./places";
import { seededRandom, shuffle } from "./random";

const B = { south: 18.53, west: 73.88, north: 18.55, east: 73.91 };
const place = (id: string, over: Partial<RawPlace> = {}): RawPlace => ({
  id,
  name: `Place ${id}`,
  types: ["restaurant"],
  location: { lat: 18.54, lng: 73.9 },
  businessStatus: "OPERATIONAL",
  rating: 4,
  ratingCount: 10,
  priceLevel: null,
  ...over,
});
const C = (kinds: readonly PlaceKind[], query: string | null = null): SearchPerson => ({ key: "creator", kinds, query });
const G = (kinds: readonly PlaceKind[], query: string | null = null): SearchPerson => ({ key: "guest", kinds, query });
const area = (types: string[], over: Record<string, unknown> = {}) => ({ id: "ChIJx", types, viewport: B, ...over });
const sids = Array.from({ length: 20 }, (_, i) => `session-${i}`);
const creatorFirst = (sid: string) => seededRandom(sid + ":people")() < 0.5;

describe("classifyArea", () => {
  it("AT4: precise types are too_precise, and precise wins", () => {
    for (const types of [["street_address"], ["route"], ["premise"], ["establishment", "point_of_interest", "restaurant"], ["postal_code"], ["sublocality", "political", "postal_code"]]) {
      expect(classifyArea(area(types))).toEqual({ kind: "too_precise" });
    }
  });
  it("AT5: not found cases", () => {
    expect(classifyArea(null)).toEqual({ kind: "not_found" });
    expect(classifyArea(area(["country", "political"]))).toEqual({ kind: "not_found" });
    expect(classifyArea(area(["locality"], { viewport: null }))).toEqual({ kind: "not_found" });
    expect(classifyArea(area(["locality"], { id: "a b" }))).toEqual({ kind: "not_found" });
  });
  it("AT3: accepted areas", () => {
    expect(classifyArea(area(["sublocality_level_1", "sublocality", "political"]))).toEqual({ kind: "ok", placeId: "ChIJx", bounds: B });
    expect(classifyArea(area(["neighborhood"])).kind).toBe("ok");
    expect(classifyArea(area(["locality", "political"])).kind).toBe("ok");
  });
});

describe("canCopyBounds", () => {
  const now = new Date("2026-11-16T12:00:00Z");
  it("AT57: exactly 20 days -> copy", () => {
    expect(canCopyBounds(new Date(now.getTime() - BOUNDS_COPY_MAX_MS), now)).toBe(true);
  });
  it("AT57: 20 days and 1 minute -> no", () => {
    expect(canCopyBounds(new Date(now.getTime() - BOUNDS_COPY_MAX_MS - 60_000), now)).toBe(false);
  });
  it("AT57: null -> no; a moment ago -> yes", () => {
    expect(canCopyBounds(null, now)).toBe(false);
    expect(canCopyBounds(new Date(now.getTime() - 1000), now)).toBe(true);
  });
});

describe("planSearches", () => {
  it("AT22: shared first, then both queries", () => {
    const c = C(placeKindsFor(["eat", "parks", "museums"]), "ramen");
    const g = G(placeKindsFor(["eat", "drinks", "games"]), "rooftop bar");
    const seen = new Set<boolean>();
    for (const sid of sids) {
      const plan = planSearches(c, g, sid);
      expect(plan).toHaveLength(3);
      expect(plan[0]).toEqual({ type: "kind", kind: "restaurant", servedBy: ["creator", "guest"] });
      const cf = creatorFirst(sid);
      seen.add(cf);
      expect(plan[1]).toEqual(cf ? { type: "query", text: "ramen", servedBy: ["creator"] } : { type: "query", text: "rooftop bar", servedBy: ["guest"] });
      expect(plan[2]).toEqual(cf ? { type: "query", text: "rooftop bar", servedBy: ["guest"] } : { type: "query", text: "ramen", servedBy: ["creator"] });
    }
    expect(seen.size).toBe(2);
  });
  it("AT22: no queries, no shared kinds -> alternate", () => {
    const c = C(["park", "museum"]);
    const g = G(["bar", "cafe"]);
    for (const sid of sids) {
      const plan = planSearches(c, g, sid);
      expect(plan).toHaveLength(3);
      const roles = plan.map((s) => {
        expect(s.type).toBe("kind");
        expect(s.servedBy).toHaveLength(1);
        return s.servedBy[0];
      });
      const [a, b] = creatorFirst(sid) ? ["creator", "guest"] : ["guest", "creator"];
      expect(roles).toEqual([a, b, a]);
    }
  });
  it("AT22: same query twice -> one search", () => {
    const plan = planSearches(C(["park"], "Ramen "), G(["bar"], "ramen"), "s");
    const queries = plan.filter((s) => s.type === "query");
    expect(queries).toHaveLength(1);
    expect(queries[0].servedBy).toEqual(["creator", "guest"]);
  });
  it("AT22: only the guest has a query", () => {
    const c = C(["restaurant", "park"]);
    const g = G(["restaurant", "bar"], "tacos");
    for (const sid of sids) {
      const plan = planSearches(c, g, sid);
      expect(plan[0]).toEqual({ type: "kind", kind: "restaurant", servedBy: ["creator", "guest"] });
      expect(plan[1]).toEqual({ type: "query", text: "tacos", servedBy: ["guest"] });
      const firstKind = creatorFirst(sid) ? "park" : "bar";
      expect(plan[2]).toMatchObject({ type: "kind", kind: firstKind });
    }
  });
  it("R44: no queries at all -> kinds only", () => {
    const plan = planSearches(C(placeKindsFor(["eat", "games"])), G(placeKindsFor(["eat", "drinks"])), "s");
    expect(plan.every((s) => s.type === "kind")).toBe(true);
  });
  it("at most 3, no duplicates", () => {
    const all = ["restaurant", "bar", "cafe", "park", "museum"] as const;
    const plan = planSearches(C(all, "a"), G(all, "b"), "s");
    expect(plan).toHaveLength(3);
    const keys = plan.map((s) => (s.type === "kind" ? s.kind : "q:" + s.text));
    expect(new Set(keys).size).toBe(3);
  });
  it("deterministic and varies by session", () => {
    const c = C(["restaurant", "bar", "cafe"]);
    const g = G(["restaurant", "bar", "cafe"]);
    expect(planSearches(c, g, "x")).toEqual(planSearches(c, g, "x"));
    const firsts = new Set(sids.map((sid) => (planSearches(c, g, sid)[0] as { kind: string }).kind));
    expect(firsts.size).toBeGreaterThanOrEqual(2);
  });
  it("toTextSearch", () => {
    const k = (kind: PlaceKind): PlannedSearch => ({ type: "kind", kind, servedBy: ["creator"] });
    expect(toTextSearch(k("escape_room"), B)).toEqual({ textQuery: "escape room", includedType: null, bounds: B });
    expect(toTextSearch(k("arcade"), B)).toMatchObject({ textQuery: "arcade", includedType: "video_arcade" });
    expect(toTextSearch(k("restaurant"), B).includedType).toBe("restaurant");
    expect(toTextSearch({ type: "query", text: "ramen", servedBy: ["guest"] }, B)).toEqual({ textQuery: "ramen", includedType: null, bounds: B });
  });
});

describe("collectCandidates", () => {
  const kindSearch = (kind: PlaceKind, servedBy: ("creator" | "guest")[] = ["creator"]): PlannedSearch => ({ type: "kind", kind, servedBy });
  const querySearch = (servedBy: ("creator" | "guest")[] = ["guest"]): PlannedSearch => ({ type: "query", text: "x", servedBy });

  it("AT23: eligibility and dedupe", () => {
    const okA = place("okA");
    const arcade = place("arc", { types: ["video_arcade"] });
    const parkP = place("prk", { types: ["city_park"] });
    const noStatus = place("ns", { businessStatus: null });
    const unspec = place("un", { businessStatus: "BUSINESS_STATUS_UNSPECIFIED" });
    const results = [
      place("c1", { businessStatus: "CLOSED_PERMANENTLY" }),
      place("c2", { businessStatus: "CLOSED_TEMPORARILY" }),
      place("c3", { businessStatus: "FUTURE_OPENING" }),
      place("out", { location: { lat: 18.6, lng: 73.9 } }),
      place("blank", { name: "  " }),
      place("gym", { types: ["climbing_gym"] }),
      place("noloc", { location: null }),
      place("A".repeat(301)),
      place("a b"),
      okA, arcade, parkP, noStatus, unspec,
    ];
    const out = collectCandidates([querySearch(["creator"]), querySearch(["guest"])], [results, [okA]], B);
    expect(out.map((c) => c.place.id)).toEqual(["okA", "arc", "prk", "ns", "un"]);
    expect(out.map((c) => c.ref)).toEqual([1, 2, 3, 4, 5]);
    expect(out[1].kind).toBe("arcade");
    expect(out[2].kind).toBe("park");
    expect(out[0].servedBy).toEqual(["creator", "guest"]);
    expect(out[1].servedBy).toEqual(["creator"]);
  });
  it("first occurrence fixes kind and search", () => {
    const p = place("p", { types: ["amusement_center"] });
    const out = collectCandidates([kindSearch("escape_room", ["creator"]), querySearch(["guest"])], [[p], [p]], B);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ kind: "escape_room", searchIndex: 0, rankInSearch: 0, servedBy: ["creator", "guest"], foundBy: [0, 1] });
  });
  it("query search uses global kinds", () => {
    const out = collectCandidates([querySearch()], [[place("a", { types: ["amusement_center"] }), place("b", { types: ["tourist_attraction"] })]], B);
    expect(out.map((c) => [c.place.id, c.kind])).toEqual([["a", "arcade"]]);
  });
  it("trims the name", () => {
    const out = collectCandidates([querySearch()], [[place("a", { name: "  Cafe X " })]], B);
    expect(out[0].place.name).toBe("Cafe X");
  });
  it("inBounds", () => {
    expect(inBounds({ lat: 18.54, lng: 73.9 }, B)).toBe(true);
    expect(inBounds({ lat: 18.53, lng: 73.88 }, B)).toBe(true);
    expect(inBounds({ lat: 18.56, lng: 73.9 }, B)).toBe(false);
    expect(inBounds({ lat: 18.54, lng: 74 }, B)).toBe(false);
    const W = { south: 0, north: 10, west: 170, east: -170 };
    expect(inBounds({ lat: 5, lng: 175 }, W)).toBe(true);
    expect(inBounds({ lat: 5, lng: -175 }, W)).toBe(true);
    expect(inBounds({ lat: 5, lng: 0 }, W)).toBe(false);
  });
  it("refs follow first appearance", () => {
    const s = [kindSearch("restaurant"), kindSearch("restaurant"), kindSearch("restaurant")];
    const r = [0, 1, 2].map((i) => [place(`p${i}a`), place(`p${i}b`)]);
    const out = collectCandidates(s, r, B);
    expect(out.map((c) => [c.ref, c.place.id])).toEqual([[1, "p0a"], [2, "p0b"], [3, "p1a"], [4, "p1b"], [5, "p2a"], [6, "p2b"]]);
  });
});

describe("planGroupSearches", () => {
  const P = (key: string, kinds: readonly PlaceKind[], query: string | null = null): SearchPerson => ({ key, kinds, query });

  it("pairs delegate", () => {
    const rng = seededRandom("pairs-delegate");
    const kinds = (): PlaceKind[] => PLACE_KINDS.filter(() => rng() < 0.4);
    const query = () => (rng() < 0.5 ? `query ${Math.floor(rng() * 3)}` : null);
    for (let i = 0; i < 50; i++) {
      const c = C(kinds(), query());
      const g = G(kinds(), query());
      expect(planGroupSearches([c, g], `s${i}`)).toEqual(planSearches(c, g, `s${i}`));
    }
  });

  it("AT48: six people with six queries make at most 3 searches", () => {
    const sid = "at48";
    const people = [
      P("a", ["bar", "cafe"], "qa"), P("b", ["bar", "park"], "qb"), P("c", ["bar", "museum"], "qc"),
      P("d", ["bar", "arcade"], "qd"), P("e", ["cafe"], "qe"), P("f", ["park"], "qf"),
    ];
    const out = planGroupSearches(people, sid);
    const order = shuffle(people, seededRandom(sid + ":people"));
    expect(out.length).toBeLessThanOrEqual(3);
    expect(out[0]).toMatchObject({ type: "kind", kind: "bar", servedBy: ["a", "b", "c", "d"] });
    expect(out[1]).toEqual({ type: "query", text: order[0].query, servedBy: [order[0].key] });
    expect(out[2]).toEqual({ type: "query", text: order[1].query, servedBy: [order[1].key] });
  });

  it("identical queries are searched once", () => {
    const out = planGroupSearches([P("a", [], "Rooftop bar"), P("b", [], "other"), P("c", [], "rooftop  bar")], "s");
    const q = out.filter((s) => s.type === "query" && s.text.toLowerCase().replace(/\s+/g, " ") === "rooftop bar");
    expect(q).toHaveLength(1);
    expect(q[0].servedBy).toEqual(["a", "c"]);
  });

  it("most-shared kind first, ties fixed per session", () => {
    const people = [P("a", ["bar", "cafe"]), P("b", ["bar", "cafe"]), P("c", ["bar", "cafe"])];
    const first = (sid: string) => (planGroupSearches(people, sid)[0] as { kind: PlaceKind }).kind;
    expect(first("t1")).toBe(first("t1"));
    const seen = new Set<PlaceKind>();
    for (let i = 0; i < 50; i++) seen.add(first(`tie${i}`));
    expect(seen).toEqual(new Set(["bar", "cafe"]));
  });

  it("AT69: no shared kind", () => {
    const out = planGroupSearches([P("a", ["bar"]), P("b", ["cafe"], "jazz club"), P("c", ["park"])], "s");
    expect(out[0]).toEqual({ type: "query", text: "jazz club", servedBy: ["b"] });
    expect(out).toHaveLength(3);
  });

  it("AT69: solo", () => {
    const out = planGroupSearches([P("a", ["cafe", "park"], "jazz club")], "solo");
    expect(out).toHaveLength(3);
    expect(["cafe", "park"]).toContain((out[0] as { kind: PlaceKind }).kind);
    expect(out[1]).toEqual({ type: "query", text: "jazz club", servedBy: ["a"] });
    expect(out[2].type).toBe("kind");
    expect((out[2] as { kind: PlaceKind }).kind).not.toBe((out[0] as { kind: PlaceKind }).kind);
    for (const s of out) expect(s.servedBy).toEqual(["a"]);
  });

  it("deterministic", () => {
    const people = [P("a", ["bar", "cafe"], "x"), P("b", ["park"], "y"), P("c", ["museum"], "z")];
    expect(planGroupSearches(people, "d")).toEqual(planGroupSearches(people, "d"));
  });
});
