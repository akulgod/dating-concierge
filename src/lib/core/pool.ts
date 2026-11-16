import type { Candidate } from "./place-search";
import { PLACE_ID_RE, type PlaceKind } from "./places";
import { seededRandom, shuffle } from "./random";
import type { Role } from "./view";

export const POOL_SIZE = 8;
export const FAIR_MIN = 3;

/** R19: refs that belong to a candidate, first occurrence only, in the model's order, at most POOL_SIZE. */
export function validRankRefs(refs: readonly number[], candidates: readonly Candidate[]): number[] {
  const known = new Set(candidates.map((c) => c.ref));
  const seen = new Set<number>();
  const out: number[] = [];
  for (const r of refs) {
    if (out.length >= POOL_SIZE) break;
    if (!known.has(r) || seen.has(r)) continue;
    seen.add(r);
    out.push(r);
  }
  return out;
}

/** Round-robin across searches (by searchIndex), each search in its own result order. */
export function rotationOrder(candidates: readonly Candidate[]): Candidate[] {
  const groups = new Map<number, Candidate[]>();
  for (const c of candidates) {
    const g = groups.get(c.searchIndex);
    if (g) g.push(c);
    else groups.set(c.searchIndex, [c]);
  }
  const lists = [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, g]) => [...g].sort((a, b) => a.rankInSearch - b.rankInSearch));
  const out: Candidate[] = [];
  for (let pass = 0; out.length < candidates.length; pass++) {
    for (const l of lists) if (pass < l.length) out.push(l[pass]);
  }
  return out;
}

export function preferenceOrder(candidates: readonly Candidate[], validRefs: readonly number[]): Candidate[] {
  const byRef = new Map(candidates.map((c) => [c.ref, c]));
  const chosen = validRefs.map((r) => byRef.get(r)).filter((c): c is Candidate => c !== undefined);
  const taken = new Set(chosen.map((c) => c.ref));
  return [...chosen, ...rotationOrder(candidates.filter((c) => !taken.has(c.ref)))];
}

const ROLES: readonly Role[] = ["creator", "guest"];

/** R21: each person is served by at least min(3, available) cards, swapping out the least-preferred other cards. */
export function enforceFairness(order: readonly Candidate[]): Candidate[] {
  const idx = new Map(order.map((c, i) => [c, i]));
  const serves = (c: Candidate, r: Role) => c.servedBy.includes(r);
  const served = (pool: readonly Candidate[], r: Role) => pool.filter((c) => serves(c, r)).length;
  const target = (r: Role) => Math.min(FAIR_MIN, order.filter((c) => serves(c, r)).length);
  const pool = order.slice(0, POOL_SIZE);
  for (const p of ROLES) {
    const q: Role = p === "creator" ? "guest" : "creator";
    while (served(pool, p) < target(p)) {
      const add = order.find((c) => !pool.includes(c) && serves(c, p));
      const removable = pool.filter(
        (c) => !serves(c, p) && served(pool, q) - (serves(c, q) ? 1 : 0) >= target(q),
      );
      if (!add || removable.length === 0) break;
      const remove = removable.reduce((a, b) => (idx.get(b)! > idx.get(a)! ? b : a));
      pool[pool.indexOf(remove)] = add;
    }
  }
  return pool.sort((a, b) => idx.get(a)! - idx.get(b)!);
}

export function labelPeople(sessionId: string): ["creator", "guest"] | ["guest", "creator"] {
  return seededRandom(sessionId + ":labels")() < 0.5 ? ["creator", "guest"] : ["guest", "creator"];
}

export function shufflePool(cards: readonly Candidate[], sessionId: string): Candidate[] {
  return shuffle(cards, seededRandom(sessionId + ":pool"));
}

export function selectPool(candidates: readonly Candidate[], validRefs: readonly number[], sessionId: string): Candidate[] {
  if (candidates.length < POOL_SIZE) throw new Error("not enough candidates");
  return shufflePool(enforceFairness(preferenceOrder(candidates, validRefs)), sessionId);
}

export type PoolCardInsert = { position: number; placeId: string; kind: PlaceKind };

/** R29: only the place id, kind and position are stored. */
export function toPoolCards(cards: readonly Candidate[]): PoolCardInsert[] {
  return cards.map((c, i) => {
    if (!PLACE_ID_RE.test(c.place.id)) throw new Error("invalid place id");
    return { position: i + 1, placeId: c.place.id, kind: c.kind };
  });
}
