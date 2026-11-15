import { describe, expect, it, vi } from "vitest";
import { CATALOGUE } from "@/lib/core/catalogue.fixture";
import type { LogEvent } from "@/lib/core/log-event";
import { selectSharedDeck } from "@/lib/core/select-deck";
import { ensureDeck, PICK_STALE_MS, type EnsureDeckDeps, type StoredPick } from "./ensure-deck";

const NOW = new Date("2026-11-12T12:00:00Z");
const SID = "session-1";
const C = "creator-1";
const G = "guest-1";
const input = { sessionId: SID, creatorId: C, guestId: G, now: NOW };

const pick = (participantId: string, categories: string[], matchedIds: string[] | null = [], createdAt = NOW): StoredPick => ({
  participantId, categories, matchedIds, createdAt,
});
const cPick = pick(C, ["food-drink", "culture", "chill"]);
const gPick = pick(G, ["active", "entertainment", "outdoors"]);

function makeStore(picks: StoredPick[], opts: { deck?: string[] | null; catalogue?: typeof CATALOGUE; failFirstSet?: boolean } = {}) {
  const store = {
    deck: opts.deck ?? null,
    picks: new Map(picks.map((p) => [p.participantId, p])),
    writes: 0,
    logs: [] as LogEvent[],
    setCalls: 0,
  };
  const deps: EnsureDeckDeps = {
    async getDeck() { await Promise.resolve(); return store.deck; },
    getPicks: vi.fn(async (ids: string[]) => {
      await Promise.resolve();
      return ids.flatMap((id) => (store.picks.has(id) ? [store.picks.get(id)!] : []));
    }),
    resolveStalePick: vi.fn(async (id: string) => {
      await Promise.resolve();
      const p = store.picks.get(id);
      if (p && p.matchedIds === null) store.picks.set(id, { ...p, matchedIds: [] });
    }),
    async listActiveCatalogue() { await Promise.resolve(); return [...(opts.catalogue ?? CATALOGUE)]; },
    async setDeckIfUnset(_s, deck) {
      await Promise.resolve();
      store.setCalls++;
      if (opts.failFirstSet && store.setCalls === 1) throw new Error("boom");
      if (store.deck !== null) return "already_set";
      store.deck = deck;
      store.writes++;
      return "set";
    },
    log: (e) => { store.logs.push(e); },
  };
  return { store, deps };
}

describe("ensureDeck", () => {
  it("not ready without a guest", async () => {
    const { deps } = makeStore([cPick]);
    expect(await ensureDeck(deps, { ...input, guestId: null })).toBe("not_ready");
    expect(deps.getPicks).not.toHaveBeenCalled();
  });

  it("not ready until both have submitted", async () => {
    const { deps, store } = makeStore([cPick]);
    expect(await ensureDeck(deps, input)).toBe("not_ready");
    expect(store.deck).toBeNull();
  });

  it("AT5: builds once both are ready", async () => {
    const { deps, store } = makeStore([cPick, gPick]);
    expect(await ensureDeck(deps, input)).toBe("built");
    expect(store.deck).toHaveLength(5);
    const ids = new Set(CATALOGUE.map((a) => a.id));
    store.deck!.forEach((id) => expect(ids.has(id)).toBe(true));
    expect(store.deck).toEqual(
      selectSharedDeck(CATALOGUE, { categories: cPick.categories, matchedIds: [] }, { categories: gPick.categories, matchedIds: [] }, SID),
    );
  });

  it("already built: already_built, no write", async () => {
    const { deps, store } = makeStore([cPick, gPick], { deck: ["x"] });
    expect(await ensureDeck(deps, input)).toBe("already_built");
    expect(store.writes).toBe(0);
  });

  it("AT31: two concurrent calls write exactly one deck", async () => {
    const { deps, store } = makeStore([cPick, gPick]);
    const results = await Promise.all([ensureDeck(deps, input), ensureDeck(deps, input)]);
    expect([...results].sort()).toEqual(["already_built", "built"]);
    expect(store.writes).toBe(1);
  });

  it("AT31b: concurrent calls agree on the deck", async () => {
    const solo = makeStore([cPick, gPick]);
    await ensureDeck(solo.deps, input);
    const conc = makeStore([cPick, gPick]);
    await Promise.all([ensureDeck(conc.deps, input), ensureDeck(conc.deps, input)]);
    expect(conc.store.deck).toEqual(solo.store.deck);
  });

  it("AT32: repairs after an earlier failed build", async () => {
    const { deps, store } = makeStore([cPick, gPick], { failFirstSet: true });
    await expect(ensureDeck(deps, input)).rejects.toThrow();
    expect(await ensureDeck(deps, input)).toBe("built");
    expect(store.deck).not.toBeNull();
  });

  it("pending pick younger than 30 s: not_ready, untouched", async () => {
    const pending = pick(G, gPick.categories, null, new Date(NOW.getTime() - (PICK_STALE_MS - 1)));
    const { deps, store } = makeStore([cPick, pending]);
    expect(await ensureDeck(deps, input)).toBe("not_ready");
    expect(deps.resolveStalePick).not.toHaveBeenCalled();
    expect(store.deck).toBeNull();
  });

  it("stale pending pick (>= 30 s) is resolved as no matches, then the deck builds", async () => {
    const pending = pick(G, gPick.categories, null, new Date(NOW.getTime() - PICK_STALE_MS));
    const { deps, store } = makeStore([cPick, pending]);
    expect(await ensureDeck(deps, input)).toBe("built");
    expect(deps.resolveStalePick).toHaveBeenCalledTimes(1);
    expect(deps.resolveStalePick).toHaveBeenCalledWith(G);
    expect(store.logs).toContain("deck_stale_pick_resolved");
  });

  it("matched ids count as interests", async () => {
    const { deps, store } = makeStore([
      pick(C, ["food-drink", "culture", "chill"], ["id-bowling", "id-karaoke"]),
      pick(G, ["active", "entertainment", "outdoors"]),
    ]);
    expect(await ensureDeck(deps, input)).toBe("built");
    expect(store.deck).toContain("id-bowling");
    expect(store.deck).toContain("id-karaoke");
  });

  it("no active activities: no_activities, nothing written, logs deck_no_active", async () => {
    const { deps, store } = makeStore([cPick, gPick], { catalogue: [] });
    expect(await ensureDeck(deps, input)).toBe("no_activities");
    expect(store.writes).toBe(0);
    expect(store.logs).toContain("deck_no_active");
  });

  it("never logs anything but fixed events", async () => {
    const pending = pick(G, gPick.categories, null, new Date(NOW.getTime() - PICK_STALE_MS));
    const a = makeStore([cPick, pending]);
    await ensureDeck(a.deps, input);
    const b = makeStore([cPick, gPick], { catalogue: [] });
    await ensureDeck(b.deps, input);
    const allowed: LogEvent[] = ["deck_stale_pick_resolved", "deck_no_active"];
    [...a.store.logs, ...b.store.logs].forEach((e) => expect(allowed).toContain(e));
  });
});
