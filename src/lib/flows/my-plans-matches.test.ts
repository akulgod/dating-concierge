import { describe, expect, it, vi } from "vitest";
import type { UserCheck } from "@/lib/core/account";
import type { SavedPlanRecord } from "@/lib/core/my-plans";
import type { PlaceDetails } from "@/lib/core/places";
import type { DeckActivity } from "@/lib/db/swipes";
import { handleRetryMatch, handleShowMatches, type MatchesDeps } from "./my-plans-matches";

const USER: UserCheck = {
  kind: "user",
  user: {
    id: "u1",
    email: "a@example.invalid",
    created_at: "2026-11-01T00:00:00Z",
    user_metadata: {},
    app_metadata: { providers: ["email"] },
  },
};
const ID = "6f1c1c1e-8f0e-4a55-9a3a-0b1f6f3a2b11";
const OTHER = "7f1c1c1e-8f0e-4a55-9a3a-0b1f6f3a2b22";

const act = (id: string): DeckActivity => ({ id, title: id, category: "food", emoji: "x", blurb: "b" });
const details = (name: string): PlaceDetails => ({
  name, shortArea: null, rating: null, ratingCount: null, priceLevel: null, priceCurrency: null, photo: null,
}) as PlaceDetails;

const catalogue = (over: Partial<SavedPlanRecord> = {}): SavedPlanRecord => ({
  id: ID, participantId: null, savedAt: new Date(), setup: null, groupSize: 2,
  matchSource: "catalogue", matchIds: ["a2", "a1"], matchKinds: null, ...over,
});
const places = (over: Partial<SavedPlanRecord> = {}): SavedPlanRecord =>
  catalogue({ matchSource: "places", matchIds: ["P1", "P2"], matchKinds: ["bar", "park"], ...over });

function mk(plan: SavedPlanRecord | null, over: Partial<MatchesDeps> = {}) {
  const getUser = vi.fn(async () => USER);
  const getPlan = vi.fn(async (_u: string, id: string) => (plan !== null && id === plan.id ? plan : null));
  const seatLive = vi.fn(async () => false);
  const beginRequest = vi.fn(async () => true);
  const activities = vi.fn(async (ids: string[]) => ids.map(act));
  const detailsFn = vi.fn(async (id: string): Promise<PlaceDetails | null> => details(`Name ${id}`));
  const log = vi.fn();
  const deps: MatchesDeps = {
    available: true, auth: { getUser }, getPlan, seatLive, beginRequest, activities, details: detailsFn, log, ...over,
  };
  return { deps, getUser, getPlan, seatLive, beginRequest, activities, details: detailsFn, log };
}

describe("show matches", () => {
  it("curated past plan shows its activities in order", async () => {
    const m = mk(catalogue());
    const r = await handleShowMatches(m.deps, ID);
    expect(m.activities).toHaveBeenCalledWith(["a2", "a1"]);
    expect(r).toEqual({ kind: "ok", items: [act("a2"), act("a1")].map((a) => ({ kind: "activity", activity: a })) });
    expect(m.beginRequest).not.toHaveBeenCalled();
    expect(m.details).not.toHaveBeenCalled();
  });

  it("places past plan fetches fresh details, no photo", async () => {
    const m = mk(places());
    const r = await handleShowMatches(m.deps, ID);
    expect(m.beginRequest).toHaveBeenCalledTimes(1);
    expect(m.beginRequest).toHaveBeenCalledWith("u1");
    expect(m.details).toHaveBeenCalledWith("P1");
    expect(m.details).toHaveBeenCalledWith("P2");
    if (r.kind !== "ok") throw new Error("not ok");
    for (const it of r.items) {
      expect(it.kind).toBe("place");
      if (it.kind === "place") {
        expect(it.view.status).toBe("ok");
        if (it.view.status === "ok") expect(it.view.photo).toBeNull();
      }
    }
  });

  it("one place failing shows couldn't-load for it only", async () => {
    const m = mk(places());
    m.details.mockImplementation(async (id: string) => (id === "P2" ? null : details("N")));
    const r = await handleShowMatches(m.deps, ID);
    if (r.kind !== "ok") throw new Error("not ok");
    const [a, b] = r.items;
    expect(a.kind === "place" && a.view.status).toBe("ok");
    expect(b.kind === "place" && b.view.status).toBe("unavailable");
    expect(m.log).toHaveBeenCalledTimes(1);
    expect(m.log).toHaveBeenCalledWith("my_plans_matches_failed");
    expect(JSON.stringify(m.log.mock.calls)).not.toContain("P2");
  });

  it("Try again fetches only that place", async () => {
    const m = mk(places());
    const r = await handleRetryMatch(m.deps, ID, 1);
    expect(m.details).toHaveBeenCalledTimes(1);
    expect(m.details).toHaveBeenCalledWith("P2");
    expect(r.kind).toBe("ok_one");
    if (r.kind === "ok_one") expect(r.item.kind === "place" && r.item.index).toBe(1);
  });

  it("twenty an hour, then no Google call", async () => {
    const m = mk(places());
    m.beginRequest.mockResolvedValue(false);
    expect(await handleShowMatches(m.deps, ID)).toEqual({ kind: "limited" });
    expect(m.details).not.toHaveBeenCalled();
  });

  it("another account's plan shows nothing", async () => {
    const m = mk(places());
    expect(await handleShowMatches(m.deps, OTHER)).toEqual({ kind: "failed" });
    expect(m.getPlan).toHaveBeenCalledWith("u1", OTHER);
    expect(m.seatLive).not.toHaveBeenCalled();
    expect(m.beginRequest).not.toHaveBeenCalled();
    expect(m.details).not.toHaveBeenCalled();
    expect(m.activities).not.toHaveBeenCalled();
  });

  it("a live plan shows no matches", async () => {
    const m = mk(catalogue({ participantId: "p1" }));
    m.seatLive.mockResolvedValue(true);
    expect(await handleShowMatches(m.deps, ID)).toEqual({ kind: "failed" });
    expect(m.activities).not.toHaveBeenCalled();
    m.seatLive.mockResolvedValue(false);
    expect((await handleShowMatches(m.deps, ID)).kind).toBe("ok");
  });

  it("no matches or not final: nothing to show", async () => {
    for (const matchIds of [[], null]) {
      const m = mk(catalogue({ matchIds }));
      expect(await handleShowMatches(m.deps, ID)).toEqual({ kind: "failed" });
      expect(m.activities).not.toHaveBeenCalled();
    }
  });

  it("bad input", async () => {
    const m = mk(places());
    expect(await handleShowMatches(m.deps, "nope")).toEqual({ kind: "failed" });
    for (const i of [-1, 30, 1.5, "1"]) expect(await handleRetryMatch(m.deps, ID, i)).toEqual({ kind: "failed" });
    expect(await handleRetryMatch(m.deps, ID, 2)).toEqual({ kind: "failed" });
    expect(m.getPlan).toHaveBeenCalledTimes(1);
    expect(m.details).not.toHaveBeenCalled();
  });

  it("signed out", async () => {
    const m = mk(places());
    m.getUser.mockResolvedValue({ kind: "none" } as never);
    expect(await handleShowMatches(m.deps, ID)).toEqual({ kind: "signed_out" });
    expect(m.getPlan).not.toHaveBeenCalled();
  });
});
