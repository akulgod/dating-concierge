// Builds a session's place pool from two complete picks: exactly one outcome, 8 place ids or a fallback.
// No server-only import and no db imports: dependencies are injected so this is unit-testable.
// Search results live in memory only; nothing here logs anything but fixed event names (R29).
import type { LogEvent, PlacesFailure } from "@/lib/core/log-event";
import { collectCandidates, planSearches, toTextSearch } from "@/lib/core/place-search";
import {
  PLACES_CHIP_IDS,
  chipLabel,
  placeKindsFor,
  type Bounds,
  type PlacesChipId,
  type RawPlace,
  type TextSearchRequest,
} from "@/lib/core/places";
import { POOL_SIZE, labelPeople, selectPool, toPoolCards, validRankRefs, type PoolCardInsert } from "@/lib/core/pool";
import type { Role } from "@/lib/core/view";
import type { RankCandidate, RankPerson } from "@/lib/llm/rank";

export type PoolPerson = { role: Role; chips: string[]; freeText: string | null; query: string | null };
export type PoolBuildInputs = { bounds: Bounds; creator: PoolPerson; guest: PoolPerson };
export type PlacesSearchResult = { ok: true; value: RawPlace[] } | { ok: false; reason: PlacesFailure };
export type BuildPoolDeps = {
  loadInputs(sessionId: string): Promise<PoolBuildInputs | null>;
  claim(sessionId: string): Promise<boolean>;
  hasKey: boolean;
  search(req: TextSearchRequest): Promise<PlacesSearchResult>;
  rank(candidates: RankCandidate[], people: [RankPerson, RankPerson]): Promise<number[] | null>;
  saveBuilt(sessionId: string, cards: PoolCardInsert[]): Promise<boolean>;
  saveFallback(sessionId: string): Promise<boolean>;
  log(event: LogEvent): void;
};
export type BuildPoolResult = "not_ready" | "already_claimed" | "built" | "fallback" | "lost_race";

const isChipId = (c: string): c is PlacesChipId => (PLACES_CHIP_IDS as readonly string[]).includes(c);

export async function buildPool(deps: BuildPoolDeps, sessionId: string): Promise<BuildPoolResult> {
  const inputs = await deps.loadInputs(sessionId);
  if (!inputs) return "not_ready";
  if (!(await deps.claim(sessionId))) return "already_claimed";

  const fallback = async (reason: "no_key" | "too_few" | PlacesFailure): Promise<BuildPoolResult> => {
    if (await deps.saveFallback(sessionId)) deps.log(`places_fallback:${reason}`);
    return "fallback";
  };

  if (!deps.hasKey) return fallback("no_key");

  const { bounds, creator, guest } = inputs;
  const planned = planSearches(
    { role: "creator", kinds: placeKindsFor(creator.chips), query: creator.query },
    { role: "guest", kinds: placeKindsFor(guest.chips), query: guest.query },
    sessionId,
  );
  if (planned.length === 0) return fallback("too_few");

  const results = await Promise.all(
    planned.map((s) =>
      deps.search(toTextSearch(s, bounds)).catch((): PlacesSearchResult => ({ ok: false, reason: "network" })),
    ),
  );
  const values: RawPlace[][] = [];
  for (const r of results) {
    if (!r.ok) return fallback(r.reason);
    values.push(r.value);
  }

  const candidates = collectCandidates(planned, values, bounds);
  if (candidates.length < POOL_SIZE) return fallback("too_few");

  const [firstRole, secondRole] = labelPeople(sessionId);
  const byRole = { creator, guest };
  const person = (role: Role, label: RankPerson["label"]): RankPerson => ({
    label,
    chips: byRole[role].chips.filter(isChipId).map(chipLabel),
    text: byRole[role].freeText,
  });
  const people: [RankPerson, RankPerson] = [person(firstRole, "person 1"), person(secondRole, "person 2")];
  const rankCandidates: RankCandidate[] = candidates.map((c) => ({
    ref: c.ref,
    name: c.place.name,
    kind: c.kind,
    rating: c.place.rating,
    ratingCount: c.place.ratingCount,
    priceLevel: c.place.priceLevel,
  }));

  const refs = await deps.rank(rankCandidates, people).catch(() => null);
  const valid = validRankRefs(refs ?? [], candidates);
  if (valid.length < POOL_SIZE) deps.log("places_rank_fallback");

  const cards = toPoolCards(selectPool(candidates, valid, sessionId));
  return (await deps.saveBuilt(sessionId, cards)) ? "built" : "lost_race";
}

/** Row shape of decide_pool_built's p_cards. */
export function toPoolCardRows(cards: readonly PoolCardInsert[]): { position: number; place_id: string; kind: string }[] {
  return cards.map((c) => ({ position: c.position, place_id: c.placeId, kind: c.kind }));
}
