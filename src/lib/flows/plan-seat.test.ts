import { describe, expect, it, vi } from "vitest";
import type { StateParticipant } from "@/lib/core/session-state";
import {
  finalMatches,
  seatStatus,
  type SeatDeps,
  type SeatSession,
  type SnapshotDeps,
  type SnapshotMatches,
} from "./plan-seat";

const NOW = new Date("2026-11-20T12:00:00Z");
const LATER = new Date("2026-11-25T12:00:00Z");
const DONE = new Date("2026-11-20T10:00:00Z");

const person = (id: string, over: Partial<StateParticipant> = {}): StateParticipant => ({
  id,
  role: id === "p1" ? "creator" : "guest",
  finishedAt: null,
  round2FinishedAt: null,
  ...over,
});

type World = {
  session?: Partial<SeatSession>;
  participants: StateParticipant[];
  pickDecks?: Record<string, string[] | null>;
  likes?: Record<string, string[]>;
  swiped?: string[];
  submittedAt?: Date[];
  poolIds?: string[];
  catalogueOrder?: string[];
  snapshotPending?: boolean;
};

function make(w: World) {
  const session: SeatSession = {
    id: "s1",
    code: "CODE",
    deck: null,
    expiresAt: LATER,
    areaText: "Soho",
    poolStatus: null,
    groupSize: 2,
    ...w.session,
  };
  const recorded: SnapshotMatches[] = [];
  const deps = {
    getSeatSessionId: vi.fn(async () => "s1" as string | null),
    getSessionById: vi.fn(async () => session as SeatSession | null),
    getParticipants: vi.fn(async () => w.participants),
    getPickSubmittedAt: vi.fn(async () => w.submittedAt ?? []),
    getPoolCardIds: vi.fn(async () => w.poolIds ?? []),
    getPickDecks: vi.fn(async () => new Map(Object.entries(w.pickDecks ?? {}))),
    getSwipedIds: vi.fn(async () => w.swiped ?? []),
    getLikedIds: vi.fn(async () => new Map(Object.entries(w.likes ?? {}))),
    snapshotPending: vi.fn(async () => w.snapshotPending ?? true),
    getPoolCards: vi.fn(async (_s: string, ids: readonly string[]) =>
      ids.map((id) => ({ id, placeId: "P" + id, kind: "bar" as const })),
    ),
    getCatalogueOrder: vi.fn(async (ids: string[]) =>
      (w.catalogueOrder ?? ids).map((id) => ({ id })),
    ),
    record: vi.fn(async (_s: string, m: SnapshotMatches) => {
      recorded.push(m);
    }),
  };
  return { deps: deps as SeatDeps & SnapshotDeps & typeof deps, recorded, session };
}

const pairDecks = { p1: ["a", "b"], p2: ["c", "d"] };
const bothDone = [person("p1", { finishedAt: DONE }), person("p2", { finishedAt: DONE })];

describe("seatStatus", () => {
  it("creator with no picks: your turn", async () => {
    const { deps } = make({ participants: [person("p1")] });
    expect(await seatStatus(deps, "p1", NOW)).toEqual({
      status: "your_turn",
      joined: 1,
      groupSize: 2,
      code: "CODE",
      areaText: "Soho",
    });
  });

  it("picked, cards not built: your turn", async () => {
    const { deps } = make({ participants: [person("p1"), person("p2")], pickDecks: { p1: null } });
    expect((await seatStatus(deps, "p1", NOW))?.status).toBe("your_turn");
  });

  it("done, others not: waiting", async () => {
    const { deps } = make({
      session: { groupSize: 4 },
      participants: [person("p1", { finishedAt: DONE }), person("p2"), person("p3")],
      pickDecks: { p1: ["a"], p2: ["b"], p3: ["c"] },
      swiped: ["a"],
    });
    const r = await seatStatus(deps, "p1", NOW);
    expect(r?.status).toBe("waiting");
    expect(r?.joined).toBe(3);
    expect(r?.groupSize).toBe(4);
    expect(Object.keys(r!).sort()).toEqual(["areaText", "code", "groupSize", "joined", "status"]);
    expect(deps.getLikedIds).not.toHaveBeenCalled();
  });

  it("places waiting: waiting", async () => {
    const { deps } = make({
      session: { poolStatus: "pending" },
      participants: [person("p1"), person("p2")],
      pickDecks: { p1: null, p2: null },
      submittedAt: [new Date(NOW.getTime() - 5_000), new Date(NOW.getTime() - 5_000)],
    });
    expect((await seatStatus(deps, "p1", NOW))?.status).toBe("waiting");
  });

  it("a stuck pool reads as its fallback", async () => {
    const { deps } = make({
      session: { poolStatus: "pending" },
      participants: [person("p1"), person("p2")],
      pickDecks: { p1: ["a", "b"], p2: ["c", "d"] },
      submittedAt: [new Date(NOW.getTime() - 25_000), new Date(NOW.getTime() - 25_000)],
    });
    expect((await seatStatus(deps, "p1", NOW))?.status).toBe("your_turn");
  });

  it("everyone finished with a match: results are in", async () => {
    const { deps } = make({
      participants: bothDone,
      pickDecks: { p1: ["a", "b"], p2: ["a", "c"] },
      likes: { p1: ["a"], p2: ["a"] },
    });
    expect((await seatStatus(deps, "p1", NOW))?.status).toBe("results");
    expect(deps.getLikedIds).toHaveBeenCalledTimes(1);
  });

  it("no match, round 2 cards left: your turn", async () => {
    const { deps } = make({
      participants: bothDone,
      pickDecks: pairDecks,
      likes: { p1: ["a"], p2: ["c"] },
    });
    expect((await seatStatus(deps, "p1", NOW))?.status).toBe("your_turn");
  });

  it("expired or gone: no status", async () => {
    const a = make({ session: { expiresAt: NOW }, participants: bothDone });
    expect(await seatStatus(a.deps, "p1", NOW)).toBeNull();
    const b = make({ participants: bothDone });
    b.deps.getSeatSessionId.mockResolvedValue(null);
    expect(await seatStatus(b.deps, "p1", NOW)).toBeNull();
    const c = make({ participants: bothDone });
    c.deps.getSessionById.mockResolvedValue(null);
    expect(await seatStatus(c.deps, "p1", NOW)).toBeNull();
  });
});

describe("finalMatches", () => {
  it("snapshot: nothing pending reads nothing", async () => {
    const { deps } = make({ participants: bothDone, snapshotPending: false });
    expect(await finalMatches(deps, "s1", NOW)).toBe("nothing_pending");
    expect(deps.getSessionById).not.toHaveBeenCalled();
    expect(deps.getParticipants).not.toHaveBeenCalled();
    expect(deps.getLikedIds).not.toHaveBeenCalled();
    expect(deps.record).not.toHaveBeenCalled();
  });

  it("snapshot: not final while someone hasn't finished", async () => {
    const { deps } = make({
      session: { groupSize: 4 },
      participants: [
        person("p1", { finishedAt: DONE }),
        person("p2", { finishedAt: DONE }),
        person("p3", { finishedAt: DONE }),
        person("p4"),
      ],
      pickDecks: { p1: ["a"], p2: ["a"], p3: ["a"], p4: ["a"] },
    });
    expect(await finalMatches(deps, "s1", NOW)).toBe("not_final");
    expect(deps.record).not.toHaveBeenCalled();
  });

  it("snapshot: curated matches in catalogue order", async () => {
    const { deps, recorded } = make({
      participants: bothDone,
      pickDecks: { p1: ["m1", "m2"], p2: ["m1", "m2"] },
      likes: { p1: ["m2", "m1"], p2: ["m2", "m1"] },
      catalogueOrder: ["m1", "m2"],
    });
    expect(await finalMatches(deps, "s1", NOW)).toBe("recorded");
    expect(recorded).toEqual([{ source: "catalogue", ids: ["m1", "m2"] }]);
    expect(deps.record).toHaveBeenCalledTimes(1);
  });

  it("snapshot: pool matches as place ids and kinds", async () => {
    const poolIds = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"];
    const { deps, recorded } = make({
      session: { poolStatus: "built" },
      participants: bothDone,
      poolIds,
      likes: { p1: ["c1", "c2"], p2: ["c1", "c2"] },
    });
    expect(await finalMatches(deps, "s1", NOW)).toBe("recorded");
    expect(recorded).toHaveLength(1);
    expect(recorded[0]).toEqual({ source: "places", ids: ["Pc1", "Pc2"], kinds: ["bar", "bar"] });
  });

  it("snapshot: zero round-1 matches waits for round 2", async () => {
    const decks = { p1: ["a"], p2: ["b"], p3: ["c"] };
    const world = (r2: Date | null): World => ({
      session: { groupSize: 3 },
      participants: [
        person("p1", { finishedAt: DONE, round2FinishedAt: DONE }),
        person("p2", { finishedAt: DONE, round2FinishedAt: DONE }),
        person("p3", { finishedAt: DONE, round2FinishedAt: r2 }),
      ],
      pickDecks: decks,
      likes: r2 ? { p1: ["a", "b"], p2: ["b"], p3: ["c", "b"] } : { p1: ["a"], p2: ["b"], p3: ["c"] },
    });
    const first = make(world(null));
    expect(await finalMatches(first.deps, "s1", NOW)).toBe("not_final");
    expect(first.deps.record).not.toHaveBeenCalled();
    const second = make(world(DONE));
    expect(await finalMatches(second.deps, "s1", NOW)).toBe("recorded");
    expect(second.recorded).toEqual([{ source: "catalogue", ids: ["b"] }]);
  });

  it("snapshot: zero matches records an empty list", async () => {
    const { deps, recorded } = make({
      participants: [
        person("p1", { finishedAt: DONE, round2FinishedAt: DONE }),
        person("p2", { finishedAt: DONE, round2FinishedAt: DONE }),
      ],
      pickDecks: pairDecks,
      likes: { p1: ["a"], p2: ["c"] },
    });
    expect(await finalMatches(deps, "s1", NOW)).toBe("recorded");
    expect(recorded).toEqual([{ source: "catalogue", ids: [] }]);
  });

  it("snapshot: an expired session records nothing", async () => {
    const { deps } = make({ session: { expiresAt: NOW }, participants: bothDone });
    expect(await finalMatches(deps, "s1", NOW)).toBe("gone");
    expect(deps.record).not.toHaveBeenCalled();
  });
});
