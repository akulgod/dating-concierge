import type { Candidate, PersonKey } from "./place-search";
import { PLACE_ID_RE, type PlaceKind } from "./places";
import { seededRandom, shuffle } from "./random";

export const POOL_SIZE = 8;
export const FAIR_MIN = 3;

/** Refs that belong to a candidate, first occurrence only, in the model's order, at most POOL_SIZE. */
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

/** Per-person fairness target; the targets always sum to at most POOL_SIZE. */
export function fairTarget(n: number): number {
  return Math.min(FAIR_MIN, Math.floor(POOL_SIZE / n));
}

/** Per-search target: every search (each kind and the free-text search) gets at least one card, up to FAIR_MIN. */
export function searchTarget(searches: number): number {
  return Math.max(1, Math.min(FAIR_MIN, Math.floor(POOL_SIZE / searches)));
}

/** A group of cards the pool should hold at least `min` of (fewer if fewer exist). */
export type PoolMinimum = { has: (c: Candidate) => boolean; min: number };

/**
 * Meets each minimum in turn, swapping in that group's next-preferred card for the
 * least-preferred card that no unmet or exactly-met minimum needs. Best effort when
 * the minimums conflict or candidates run out.
 */
export function enforceMinimums(order: readonly Candidate[], minimums: readonly PoolMinimum[]): Candidate[] {
  const idx = new Map(order.map((c, i) => [c, i]));
  const pool = order.slice(0, POOL_SIZE);
  const count = (m: PoolMinimum) => pool.filter(m.has).length;
  const target = (m: PoolMinimum) => Math.min(m.min, order.filter(m.has).length);
  for (const m of minimums) {
    while (count(m) < target(m)) {
      const add = order.find((c) => !pool.includes(c) && m.has(c));
      const removable = pool.filter(
        (c) => !m.has(c) && minimums.every((q) => q === m || !q.has(c) || count(q) - 1 >= target(q)),
      );
      if (!add || removable.length === 0) break;
      const remove = removable.reduce((a, b) => (idx.get(b)! > idx.get(a)! ? b : a));
      pool[pool.indexOf(remove)] = add;
    }
  }
  return pool.sort((a, b) => idx.get(a)! - idx.get(b)!);
}

const personMinimums = (people: readonly PersonKey[], k: number): PoolMinimum[] =>
  people.map((p) => ({ has: (c) => c.servedBy.includes(p), min: k }));

/** Each person is served by at least min(k, available) cards, swapping out the least-preferred cards nobody needs. */
export function enforceFairness(
  order: readonly Candidate[],
  people: readonly PersonKey[] = ["creator", "guest"],
  k = FAIR_MIN,
): Candidate[] {
  return enforceMinimums(order, personMinimums(people, k));
}

/** One minimum per search that returned at least one candidate, so every searched kind and the free-text search show up. */
export function searchMinimums(candidates: readonly Candidate[]): PoolMinimum[] {
  const searches = [...new Set(candidates.flatMap((c) => c.foundBy))].sort((a, b) => a - b);
  const min = searchTarget(searches.length);
  return searches.map((i) => ({ has: (c) => c.foundBy.includes(i), min }));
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
  const fairness = people.length <= 1 ? [] : personMinimums(people, fairTarget(people.length));
  const chosen = enforceMinimums(order, [...fairness, ...searchMinimums(candidates)]);
  return shufflePool(chosen, sessionId);
}

export type PoolCardInsert = { position: number; placeId: string; kind: PlaceKind };

/** Only the place id, kind and position are stored. */
export function toPoolCards(cards: readonly Candidate[]): PoolCardInsert[] {
  return cards.map((c, i) => {
    if (!PLACE_ID_RE.test(c.place.id)) throw new Error("invalid place id");
    return { position: i + 1, placeId: c.place.id, kind: c.kind };
  });
}
