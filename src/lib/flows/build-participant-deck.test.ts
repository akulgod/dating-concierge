import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CATALOGUE } from "@/lib/core/catalogue.fixture";
import type { LogEvent } from "@/lib/core/log-event";
import { toCatalogueCategories } from "@/lib/core/places";
import { selectDeck } from "@/lib/core/select-deck";
import { buildParticipantDeck, PICK_STALE_MS, type BuildDeckDeps, type ParticipantPick } from "./build-participant-deck";

const NOW = new Date("2026-11-15T12:00:00Z");
const input = (participantId: string) => ({ participantId, now: NOW });

const pick = (categories: string[], matchedIds: string[] | null = [], createdAt = NOW, deck: string[] | null = null, mixIns: string[][] = []): ParticipantPick => ({
  categories, matchedIds, createdAt, deck, mixIns,
});
const P1 = pick(["food-drink", "culture", "chill"]);

function makeStore(picks: Record<string, ParticipantPick>, opts: { catalogue?: typeof CATALOGUE; failFirstSet?: boolean } = {}) {
  const store = {
    picks: new Map(Object.entries(picks)),
    writes: 0,
    setCalls: 0,
    logs: [] as LogEvent[],
    getPickIds: [] as string[],
  };
  const deps: BuildDeckDeps = {
    getPick: vi.fn(async (id: string) => {
      await Promise.resolve();
      store.getPickIds.push(id);
      return store.picks.get(id) ?? null;
    }),
    resolveStalePick: vi.fn(async (id: string) => {
      await Promise.resolve();
      const p = store.picks.get(id);
      if (p && p.matchedIds === null) store.picks.set(id, { ...p, matchedIds: [] });
    }),
    async listActiveCatalogue() { await Promise.resolve(); return [...(opts.catalogue ?? CATALOGUE)]; },
    async setDeckIfUnset(id, deck) {
      await Promise.resolve();
      store.setCalls++;
      if (opts.failFirstSet && store.setCalls === 1) throw new Error("boom");
      const p = store.picks.get(id)!;
      if (p.deck !== null) return "already_set";
      store.picks.set(id, { ...p, deck });
      store.writes++;
      return "set";
    },
    log: (e) => { store.logs.push(e); },
  };
  return { store, deps };
}

const spies = (["log", "error", "warn", "info", "debug"] as const).map((m) => vi.spyOn(console, m));

describe("buildParticipantDeck", () => {
  beforeEach(() => spies.forEach((s) => s.mockClear()));
  afterEach(() => spies.forEach((s) => expect(s).not.toHaveBeenCalled()));

  it("no picks -> not_ready, nothing written", async () => {
    const { deps, store } = makeStore({});
    expect(await buildParticipantDeck(deps, input("p1"))).toBe("not_ready");
    expect(store.writes).toBe(0);
  });

  it("AT2: builds from the participant's own picks", async () => {
    const { deps, store } = makeStore({ p1: P1 });
    expect(await buildParticipantDeck(deps, input("p1"))).toBe("built");
    const deck = store.picks.get("p1")!.deck!;
    expect(deck).toHaveLength(5);
    expect(deck).toEqual(selectDeck(CATALOGUE, { categories: P1.categories, matchedIds: [] }, "p1"));
  });

  it("already built -> already_built, no write", async () => {
    const { deps, store } = makeStore({ p1: pick(P1.categories, [], NOW, ["x"]) });
    expect(await buildParticipantDeck(deps, input("p1"))).toBe("already_built");
    expect(store.writes).toBe(0);
  });

  it("AT23: five concurrent builds write exactly one deck", async () => {
    const solo = makeStore({ p1: P1 });
    await buildParticipantDeck(solo.deps, input("p1"));
    const { deps, store } = makeStore({ p1: P1 });
    const results = await Promise.all(Array.from({ length: 5 }, () => buildParticipantDeck(deps, input("p1"))));
    expect(results.filter((r) => r === "built")).toHaveLength(1);
    expect(store.writes).toBe(1);
    expect(store.picks.get("p1")!.deck).toEqual(solo.store.picks.get("p1")!.deck);
  });

  it("AT18: the other participant's picks never matter", async () => {
    const base = makeStore({ p1: P1 });
    await buildParticipantDeck(base.deps, input("p1"));
    const expected = base.store.picks.get("p1")!.deck;
    const others = [
      ["active"], ["entertainment"], ["outdoors"], ["food-drink"], ["culture"],
      ["chill"], ["active", "culture"], [], ["food-drink", "chill", "culture"], ["outdoors", "active"],
    ].map((c, i) => pick(c, i % 2 ? ["id-bowling"] : [], NOW, i % 3 ? null : ["z"]));
    for (const other of others) {
      const { deps, store } = makeStore({ p1: P1, p2: other });
      await buildParticipantDeck(deps, input("p1"));
      expect(store.picks.get("p1")!.deck).toEqual(expected);
      expect(new Set(store.getPickIds)).toEqual(new Set(["p1"]));
    }
  });

  it("seed is the participant id", async () => {
    const { deps, store } = makeStore({ p1: P1, p2: P1 });
    await buildParticipantDeck(deps, input("p1"));
    await buildParticipantDeck(deps, input("p2"));
    const i = { categories: P1.categories, matchedIds: [] };
    expect(store.picks.get("p1")!.deck).toEqual(selectDeck(CATALOGUE, i, "p1"));
    expect(store.picks.get("p2")!.deck).toEqual(selectDeck(CATALOGUE, i, "p2"));
  });

  it("AT22: pending pick younger than 30 s -> not_ready, untouched", async () => {
    const pending = pick(P1.categories, null, new Date(NOW.getTime() - (PICK_STALE_MS - 1)));
    const { deps, store } = makeStore({ p1: pending });
    expect(await buildParticipantDeck(deps, input("p1"))).toBe("not_ready");
    expect(deps.resolveStalePick).not.toHaveBeenCalled();
    expect(store.picks.get("p1")!.deck).toBeNull();
  });

  it("stale pending pick (>= 30 s) -> resolved as no matches, then built", async () => {
    const pending = pick(P1.categories, null, new Date(NOW.getTime() - PICK_STALE_MS));
    const { deps, store } = makeStore({ p1: pending });
    expect(await buildParticipantDeck(deps, input("p1"))).toBe("built");
    expect(deps.resolveStalePick).toHaveBeenCalledTimes(1);
    expect(deps.resolveStalePick).toHaveBeenCalledWith("p1");
    expect(store.logs).toEqual(["deck_stale_pick_resolved"]);
  });

  it("AT21: repairs after a failed build", async () => {
    const { deps, store } = makeStore({ p1: P1 }, { failFirstSet: true });
    await expect(buildParticipantDeck(deps, input("p1"))).rejects.toThrow();
    expect(await buildParticipantDeck(deps, input("p1"))).toBe("built");
    expect(store.picks.get("p1")!.deck).not.toBeNull();
  });

  it("matched ids are included", async () => {
    const { deps, store } = makeStore({ p1: pick(P1.categories, ["id-bowling", "id-karaoke"]) });
    await buildParticipantDeck(deps, input("p1"));
    const deck = store.picks.get("p1")!.deck!;
    expect(deck).toContain("id-bowling");
    expect(deck).toContain("id-karaoke");
  });

  it("no active activities -> no_activities, logs deck_no_active, nothing written", async () => {
    const { deps, store } = makeStore({ p1: P1 }, { catalogue: [] });
    expect(await buildParticipantDeck(deps, input("p1"))).toBe("no_activities");
    expect(store.writes).toBe(0);
    expect(store.logs).toEqual(["deck_no_active"]);
  });

  it("never logs anything but fixed events", async () => {
    const a = makeStore({ p1: pick(P1.categories, null, new Date(NOW.getTime() - PICK_STALE_MS)) });
    await buildParticipantDeck(a.deps, input("p1"));
    const b = makeStore({ p1: P1 }, { catalogue: [] });
    await buildParticipantDeck(b.deps, input("p1"));
    const allowed: LogEvent[] = ["deck_stale_pick_resolved", "deck_no_active"];
    [...a.store.logs, ...b.store.logs].forEach((e) => expect(allowed).toContain(e));
  });

  it("AT16/AT27: places chips map to catalogue categories", async () => {
    const s = makeStore({ p1: pick(["eat", "drinks", "coffee"], []) });
    await buildParticipantDeck(s.deps, input("p1"));
    expect(s.store.picks.get("p1")?.deck).toEqual(selectDeck(CATALOGUE, { categories: ["food-drink", "chill"], matchedIds: [] }, "p1"));
  });

  it("classic chips unchanged", async () => {
    const s = makeStore({ p1: pick(["chill", "active", "culture"], []) });
    await buildParticipantDeck(s.deps, input("p1"));
    const expected = selectDeck(CATALOGUE, { categories: ["chill", "active", "culture"], matchedIds: [] }, "p1");
    expect(s.store.picks.get("p1")?.deck).toEqual(expected);
  });

  it("mix-ins widen the curated categories", async () => {
    const inSets = CATALOGUE.filter((c) => c.category === "food-drink" || c.category === "culture");
    expect(inSets.length).toBeGreaterThanOrEqual(5);
    const s = makeStore({ p1: pick(["eat"], [], NOW, null, [["museums"]]) });
    await buildParticipantDeck(s.deps, input("p1"));
    const deck = s.store.picks.get("p1")!.deck!;
    expect(deck).toEqual(selectDeck(CATALOGUE, { categories: ["food-drink", "culture"], matchedIds: [] }, "p1"));
    for (const id of deck) expect(["food-drink", "culture"]).toContain(CATALOGUE.find((c) => c.id === id)!.category);
  });

  it("realistic picks plus two sets", async () => {
    const s = makeStore({ p1: pick(["eat", "drinks", "coffee"], [], NOW, null, [["parks"], ["games"]]) });
    await buildParticipantDeck(s.deps, input("p1"));
    const categories = toCatalogueCategories(["eat", "drinks", "coffee", "parks", "games"]);
    expect(s.store.picks.get("p1")!.deck).toEqual(selectDeck(CATALOGUE, { categories, matchedIds: [] }, "p1"));
  });

  it("free text stays the creator's own", async () => {
    const s = makeStore({ p1: pick(["eat"], ["id-bowling"], NOW, null, [["museums"]]) });
    await buildParticipantDeck(s.deps, input("p1"));
    expect(s.store.picks.get("p1")!.deck).toEqual(
      selectDeck(CATALOGUE, { categories: ["food-drink", "culture"], matchedIds: ["id-bowling"] }, "p1"),
    );
  });

  it("no mix-ins: same deck as before", async () => {
    const p = pick(["eat", "drinks"], ["id-karaoke"]);
    const s = makeStore({ p1: p });
    await buildParticipantDeck(s.deps, input("p1"));
    expect(s.store.picks.get("p1")!.deck).toEqual(
      selectDeck(CATALOGUE, { categories: toCatalogueCategories(p.categories), matchedIds: p.matchedIds! }, "p1"),
    );
  });
});
