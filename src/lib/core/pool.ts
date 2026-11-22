import type { Candidate, PersonKey } from "./place-search";
import { PLACE_ID_RE, type PlaceKind } from "./places";
import { seededRandom, shuffle } from "./random";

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

/** R31: per-person fairness target; the targets always sum to at most POOL_SIZE. */
export function fairTarget(n: number): number {
  return Math.min(FAIR_MIN, Math.floor(POOL_SIZE / n));
}

/** R21, R31: each person is served by at least min(k, available) cards, swapping out the least-preferred cards nobody needs. */
export function enforceFairness(
  order: readonly Candidate[],
  people: readonly PersonKey[] = ["creator", "guest"],
  k = FAIR_MIN,
): Candidate[] {
  const idx = new Map(order.map((c, i) => [c, i]));
  const serves = (c: Candidate, p: PersonKey) => c.servedBy.includes(p);
  const served = (pool: readonly Candidate[], p: PersonKey) => pool.filter((c) => serves(c, p)).length;
  const target = (p: PersonKey) => Math.min(k, order.filter((c) => serves(c, p)).length);
  const pool = order.slice(0, POOL_SIZE);
  for (const p of people) {
    while (served(pool, p) < target(p)) {
      const add = order.find((c) => !pool.includes(c) && serves(c, p));
      const removable = pool.filter(
        (c) =>
          !serves(c, p) &&
          people.every((q) => q === p || !serves(c, q) || served(pool, q) - 1 >= target(q)),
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

/** The order people are labelled "person 1", "person 2", ... for the ranking call. */
export function labelOrder(keys: readonly PersonKey[], sessionId: string): PersonKey[] {
  if (keys.length === 2) return labelPeople(sessionId)[0] === "creator" ? [keys[0], keys[1]] : [keys[1], keys[0]];
  return shuffle(keys, seededRandom(sessionId + ":labels"));
}

export function shufflePool(cards: readonly Candidate[], sessionId: string): Candidate[] {
  return shuffle(cards, seededRandom(sessionId + ":pool"));
}

export function selectPool(
  candidates: readonly Candidate[],
  validRefs: readonly number[],
  sessionId: string,
  people: readonly PersonKey[] = ["creator", "guest"],
): Candidate[] {
  if (candidates.length < POOL_SIZE) throw new Error("not enough candidates");
  const order = preferenceOrder(candidates, validRefs);
  const chosen = people.length <= 1 ? order.slice(0, POOL_SIZE) : enforceFairness(order, people, fairTarget(people.length));
  return shufflePool(chosen, sessionId);
}

export type PoolCardInsert = { position: number; placeId: string; kind: PlaceKind };

/** R29: only the place id, kind and position are stored. */
export function toPoolCards(cards: readonly Candidate[]): PoolCardInsert[] {
  return cards.map((c, i) => {
    if (!PLACE_ID_RE.test(c.place.id)) throw new Error("invalid place id");
    return { position: i + 1, placeId: c.place.id, kind: c.kind };
  });
}
