import { describe, expect, it } from "vitest";
import {
  deriveSessionState,
  everyonePicked,
  needsLikes,
  type SessionStateInput,
  type StateParticipant,
} from "./session-state";

const created = new Date("2026-11-15T10:00:00Z").getTime();
const expiresAt = new Date(created + 7 * 24 * 3600_000);
const now = new Date(created + 3600_000);
const t = (n: number) => new Date(created + n * 60_000);

const A = ["a1", "a2", "a3", "a4", "a5"];
const B = ["a4", "a5", "b1", "b2", "b3"];

const mk = (role: "creator" | "guest", f: Date | null = null, r2: Date | null = null): StateParticipant => ({
  id: role === "creator" ? "c" : "g",
  role,
  finishedAt: f,
  round2FinishedAt: r2,
});
const C = (f: Date | null = null, r2: Date | null = null) => mk("creator", f, r2);
const G = (f: Date | null = null, r2: Date | null = null) => mk("guest", f, r2);

function state(o: Partial<SessionStateInput> = {}): SessionStateInput {
  return {
    session: { expiresAt, groupSize: 2, sharedDeck: null },
    participants: [C()],
    callerId: "c",
    pickDecks: new Map(),
    callerSwipedIds: [],
    likes: null,
    now,
    skipShare: false,
    ...o,
  };
}
const noMatchLikes = new Map([
  ["c", ["a1"]],
  ["g", ["b1"]],
]);
const matchLikes = new Map([
  ["c", ["a4"]],
  ["g", ["a4"]],
]);
const both = new Map<string, readonly string[] | null>([
  ["c", A],
  ["g", B],
]);

describe("deriveSessionState", () => {
  it("AT1: new session, creator alone, no picks: share; skipShare -> picks", () => {
    expect(deriveSessionState(state()).view).toBe("share");
    expect(deriveSessionState(state({ skipShare: true })).view).toBe("picks");
  });

  it("AT44: creator not started, guest joined -> picks (no share)", () => {
    const s = state({ participants: [C(), G()] });
    expect(deriveSessionState(s).view).toBe("picks");
  });

  it("AT41: a just-created session -> share", () => {
    const r = deriveSessionState(state({ participants: [C()] }));
    expect(r.view).toBe("share");
    expect(r.cards).toEqual([]);
  });

  it("AT2: creator alone with own deck, no swipes -> swipe round 1", () => {
    const r = deriveSessionState(state({ pickDecks: new Map([["c", A]]) }));
    expect(r.view).toBe("swipe");
    expect(r.round).toBe(1);
    expect(r.cards).toEqual(A);
    expect(r.remaining).toEqual(A);
  });

  it("AT21: picks submitted, deck null -> waiting_picks", () => {
    for (const participants of [[C()], [C(), G()]]) {
      const r = deriveSessionState(state({ participants, pickDecks: new Map([["c", null]]) }));
      expect(r.view).toBe("waiting_picks");
      expect(r.cards).toEqual([]);
      expect(r.remaining).toEqual([]);
    }
    const r = deriveSessionState(
      state({ participants: [C(), G()], pickDecks: new Map<string, string[] | null>([["c", null], ["g", B]]) }),
    );
    expect(r.view).toBe("waiting_picks");
    expect(r.cards).toEqual([]);
  });

  it("AT4: guest's own deck while the creator finished round 1", () => {
    const r = deriveSessionState(
      state({ participants: [C(t(1)), G()], callerId: "g", pickDecks: both }),
    );
    expect(r.view).toBe("swipe");
    expect(r.round).toBe(1);
    expect(r.cards).toEqual(B);
  });

  it("AT17: a 4-card deck gives cards of length 4", () => {
    const r = deriveSessionState(state({ pickDecks: new Map([["c", A.slice(0, 4)]]) }));
    expect(r.cards).toHaveLength(4);
  });

  it("AT25: creator finished round 1, guest mid round 1 -> waiting, no likes needed", () => {
    const s = state({ participants: [C(t(1)), G()], pickDecks: both });
    expect(needsLikes(s)).toBe(false);
    expect(deriveSessionState(s).view).toBe("waiting");
    const r = deriveSessionState({ ...s, likes: matchLikes });
    expect(r.view).toBe("waiting");
    expect(r.cards).toEqual([]);
  });

  it("needsLikes", () => {
    const base = state({ participants: [C(t(1)), G(t(2))], pickDecks: both });
    expect(needsLikes(base)).toBe(true);
    expect(needsLikes({ ...base, callerId: "g" })).toBe(true);
    expect(needsLikes({ ...base, callerId: null })).toBe(false);
    expect(needsLikes({ ...base, participants: [C(t(1)), G()] })).toBe(false);
    expect(needsLikes({ ...base, participants: [C(), G(t(2))] })).toBe(false);
    expect(needsLikes({ ...base, participants: [C(t(1))] })).toBe(false);
    expect(needsLikes({ ...base, now: expiresAt })).toBe(false);
    expect(needsLikes({ ...base, session: null })).toBe(false);
  });

  it("AT26: the done screen state doesn't depend on the other person", () => {
    const expected = { view: "waiting", round: 2, cards: [], remaining: [], finishedLast: false, results: null, progress: null };
    const strip = (r: ReturnType<typeof deriveSessionState>) => {
      const { decks: _decks, full: _f, kind: _k, otherId: _o, ...rest } = r;
      void [_decks, _f, _k, _o];
      return rest;
    };
    const withC = (extra: [string, readonly string[] | null][]) => new Map([["c", A] as const, ...extra]);
    const cases: Partial<SessionStateInput>[] = [
      // round 1: guest joined / picks pending / deck built, not finished
      { participants: [C(t(5)), G()], pickDecks: withC([]) },
      { participants: [C(t(5)), G()], pickDecks: withC([["g", null]]) },
      { participants: [C(t(5)), G()], pickDecks: withC([["g", B]]) },
      // round 2, creator finished it; the guest's markers vary (swipes are never inputs)
      { participants: [C(t(5), t(8)), G(t(6))], pickDecks: both, likes: noMatchLikes },
      { participants: [C(t(5), t(8)), G(t(6), null)], pickDecks: both, likes: new Map() },
    ];
    for (const c of cases) {
      expect(strip(deriveSessionState(state({ ...c, callerSwipedIds: A })))).toEqual(expected);
    }
  });

  it("AT45: creator never started, guest finished round 1 -> guest waiting", () => {
    const r = deriveSessionState(
      state({ participants: [C(), G(t(3))], callerId: "g", pickDecks: new Map([["g", B]]) }),
    );
    expect(r.view).toBe("waiting");
  });

  it("AT5: both finished, a shared like -> results, no cards", () => {
    const s = state({ participants: [C(t(1)), G(t(2))], pickDecks: both, likes: matchLikes });
    for (const callerId of ["c", "g"]) {
      const r = deriveSessionState({ ...s, callerId });
      expect(r.view).toBe("results");
      expect(r.cards).toEqual([]);
    }
  });

  it("AT6/AT7: no match -> guest cards [a1,a2,a3], creator cards [b1,b2,b3]", () => {
    const s = state({ participants: [C(t(1)), G(t(2))], pickDecks: both, likes: noMatchLikes });
    const g = deriveSessionState({ ...s, callerId: "g" });
    expect(g.view).toBe("swipe");
    expect(g.round).toBe(2);
    expect(g.cards).toEqual(["a1", "a2", "a3"]);
    const c = deriveSessionState(s);
    expect(c.cards).toEqual(["b1", "b2", "b3"]);
    const part = deriveSessionState({ ...s, callerSwipedIds: ["b1"] });
    expect(part.remaining).toEqual(["b2", "b3"]);
  });

  it("AT10: identical decks, no match -> results for both", () => {
    const same = new Map<string, readonly string[] | null>([["c", A], ["g", A]]);
    const s = state({ participants: [C(t(1)), G(t(2))], pickDecks: same, likes: new Map() });
    expect(deriveSessionState(s).view).toBe("results");
    expect(deriveSessionState({ ...s, callerId: "g" }).view).toBe("results");
  });

  it("AT27: visitor -> join without guest, full with guest, in every round", () => {
    const j = deriveSessionState(state({ callerId: null }));
    expect(j.view).toBe("join");
    expect(j.finishedLast).toBe(false);
    for (const participants of [
      [C(), G()],
      [C(t(1)), G(t(2))],
      [C(t(1), t(3)), G(t(2), t(4))],
    ]) {
      const r = deriveSessionState(state({ participants, callerId: null, pickDecks: both, likes: noMatchLikes }));
      expect(r.view).toBe("full");
      expect(r.cards).toEqual([]);
      expect(r.finishedLast).toBe(false);
    }
  });

  it("AT28: round 2 expiry", () => {
    const s = state({ participants: [C(t(1)), G(t(2))], pickDecks: both, likes: noMatchLikes });
    const late = new Date(expiresAt.getTime() - 3600_000 + 0);
    expect(deriveSessionState({ ...s, now: new Date(created + 7 * 24 * 3600_000 + 60_000) }).view).toBe("expired");
    expect(deriveSessionState({ ...s, callerId: "g", now: new Date(created + 7 * 24 * 3600_000 + 60_000) }).view).toBe(
      "expired",
    );
    expect(deriveSessionState({ ...s, now: late }).view).toBe("swipe");
  });

  it("AT31: finishedLast", () => {
    const m = state({ participants: [C(t(1)), G(t(2))], pickDecks: both, likes: matchLikes });
    expect(deriveSessionState({ ...m, callerId: "g" }).finishedLast).toBe(true);
    expect(deriveSessionState(m).finishedLast).toBe(false);
    const r2 = state({ participants: [C(t(1), t(4)), G(t(2), t(3))], pickDecks: both, likes: noMatchLikes });
    expect(deriveSessionState(r2).finishedLast).toBe(true);
    expect(deriveSessionState({ ...r2, callerId: "g" }).finishedLast).toBe(false);
    expect(deriveSessionState(state()).finishedLast).toBe(false);
    expect(
      deriveSessionState(state({ participants: [C(t(1)), G()], pickDecks: both })).finishedLast,
    ).toBe(false);
  });

  it("AT38: legacy 25-card shared deck", () => {
    const deck = Array.from({ length: 25 }, (_, i) => `d${i}`);
    const session = { expiresAt, groupSize: 2, sharedDeck: deck };
    expect(deriveSessionState(state({ session })).view).toBe("share");
    const sw = deriveSessionState(
      state({ session, skipShare: true, callerSwipedIds: deck.slice(0, 10) }),
    );
    expect(sw.view).toBe("swipe");
    expect(sw.cards).toHaveLength(25);
    expect(sw.remaining[0]).toBe(deck[10]);
    const done = deriveSessionState(
      state({ session, participants: [C(t(1)), G(t(2))], likes: noMatchLikes }),
    );
    expect(done.view).toBe("results");
    expect(done.cards).toEqual([]);
  });

  it("legacy ignores pickDecks", () => {
    const deck = ["x1", "x2", "x3"];
    const r = deriveSessionState(
      state({ session: { expiresAt, groupSize: 2, sharedDeck: deck }, skipShare: true, pickDecks: new Map([["c", A]]) }),
    );
    expect(r.cards).toEqual(deck);
  });

  it("AT40: in-flight session (no shared deck, picks, no deck)", () => {
    const pd = new Map([["c", null]]);
    expect(deriveSessionState(state({ participants: [C(), G()], pickDecks: pd })).view).toBe("waiting_picks");
    expect(deriveSessionState(state({ participants: [C(), G()], pickDecks: pd, callerId: "g" })).view).toBe("picks");
    expect(deriveSessionState(state({ participants: [C()], pickDecks: pd, callerId: null })).view).toBe("join");
    expect(deriveSessionState(state({ participants: [C(), G()], pickDecks: pd, callerId: null })).view).toBe("full");
  });

  it("AT36: output carries no picks data", () => {
    expect(Object.keys(deriveSessionState(state()))).toEqual([
      "view",
      "round",
      "cards",
      "remaining",
      "decks",
      "finishedLast",
      "results",
      "progress",
      "full",
      "kind",
      "otherId",
    ]);
  });

  it("results: only the overlap over both decks, null on other views", () => {
    // Round 1 match: both liked a card that is in both decks.
    const shared = A[0];
    const creatorDeck = [shared, "c2", "c3"];
    const guestDeck = [shared, "g2", "g3"];
    const likes = new Map<string, readonly string[]>([
      ["c", [shared, "c2"]],
      ["g", [shared, "g2"]],
    ]);
    const s = deriveSessionState(
      state({
        participants: [C(t(5)), G(t(6))],
        pickDecks: new Map([["c", creatorDeck], ["g", guestDeck]]),
        likes,
      }),
    );
    expect(s.view).toBe("results");
    expect(s.results?.matches).toEqual([shared]);
    expect(deriveSessionState(state()).results).toBeNull();
  });

  describe("real-places pool", () => {
    const P = Array.from({ length: 8 }, (_, i) => `p${i}`);
    const pool = (o: Partial<SessionStateInput> = {}) =>
      state({ session: { expiresAt, groupSize: 2, sharedDeck: P, poolPending: false }, participants: [C(), G()], ...o });

    it("AT18: a built pool is a shared deck", () => {
      const c = deriveSessionState(pool());
      expect(c.view).toBe("swipe");
      expect(c.round).toBe(1);
      expect(c.cards).toEqual(P);
      expect(deriveSessionState(pool({ callerId: "g" })).cards).toEqual(P);
    });

    it("AT38: zero matches → results, no round 2", () => {
      const likes = new Map([["c", ["p0"]], ["g", ["p1"]]]);
      const r = deriveSessionState(pool({ participants: [C(t(1)), G(t(2))], likes }));
      expect(r.view).toBe("results");
      expect(r.results!.matches).toEqual([]);
      expect(r.results!.nearMisses).toEqual(["p0", "p1"]);
    });

    it("AT38: matches in pool order", () => {
      const likes = new Map([["c", ["p5", "p2"]], ["g", ["p2", "p5"]]]);
      const r = deriveSessionState(pool({ participants: [C(t(1)), G(t(2))], likes }));
      expect(r.results!.matches).toEqual(["p2", "p5"]);
    });

    it("AT31: fallback → per-person decks and round 2", () => {
      const r = deriveSessionState(
        state({
          session: { expiresAt, groupSize: 2, sharedDeck: null, poolPending: false },
          participants: [C(t(1)), G(t(2))],
          pickDecks: both,
          likes: noMatchLikes,
        }),
      );
      expect(r.view).toBe("swipe");
      expect(r.round).toBe(2);
    });

    it("AT45: pre-deploy shared-deck session unchanged", () => {
      const legacy = Array.from({ length: 25 }, (_, i) => `l${i}`);
      const r = deriveSessionState(state({ session: { expiresAt, groupSize: 2, sharedDeck: legacy } }));
      expect(r.view).toBe("share");
    });

    it("pending hides decks", () => {
      const r = deriveSessionState(
        state({
          session: { expiresAt, groupSize: 2, sharedDeck: null, poolPending: true },
          participants: [C(), G()],
          pickDecks: both,
        }),
      );
      expect(r.view).toBe("waiting_pool");
      expect(r.cards).toEqual([]);
    });
  });

  describe("groups and solo (plan-setup)", () => {
    const P = (id: string, f: Date | null = null, r2: Date | null = null): StateParticipant => ({
      id,
      role: id === "c" ? "creator" : "guest",
      finishedAt: f,
      round2FinishedAt: r2,
    });
    const sized = (groupSize: number, extra: { sharedDeck?: string[] | null; poolPending?: boolean } = {}) => ({
      session: { expiresAt, groupSize, sharedDeck: null, ...extra },
    });
    const decksOf = (entries: [string, readonly string[] | null][]) =>
      new Map<string, readonly string[] | null>(entries);
    const likesOf = (entries: [string, readonly string[]][]) => new Map<string, readonly string[]>(entries);
    // Only pass likes when the real loader would (session-view loads them only on needsLikes).
    const derive = (o: Partial<SessionStateInput>) => {
      const s = state(o);
      return deriveSessionState({ ...s, likes: needsLikes(s) ? s.likes : null });
    };
    const nums = (...n: number[]) => n.map(String);
    const A3 = nums(1, 2, 3, 4, 5);
    const B3 = nums(4, 5, 6, 7, 8);
    const C3 = nums(8, 9, 10, 11, 12);
    const three = decksOf([["c", A3], ["g1", B3], ["g2", C3]]);
    // x is in all three decks; liked by all three it's a round-1 match.
    const withX = decksOf([["c", ["x", "1"]], ["g1", ["x", "2"]], ["g2", ["x", "3"]]]);
    const allLikeX = likesOf([["c", ["x"]], ["g1", ["x"]], ["g2", ["x"]]]);

    it("AT37: round-1 match for 4", () => {
      const pickDecks = decksOf([
        ["c", ["x", "c1"]],
        ["g1", ["x", "g1a"]],
        ["g2", ["x", "g2a"]],
        ["g3", ["y", "g3a"]],
      ]);
      const participants = [P("c", t(1)), P("g1", t(2)), P("g2", t(3)), P("g3", t(4))];
      const likes = likesOf([["c", ["x"]], ["g1", ["x"]], ["g2", ["x"]], ["g3", []]]);
      for (const callerId of ["c", "g1", "g2", "g3"]) {
        const r = derive({ ...sized(4), participants, pickDecks, likes, callerId });
        expect(r.view).toBe("results");
        expect(r.results?.matches).toContain("x");
        expect(r.cards).toEqual([]);
      }
    });

    it("AT38: round-2 cards for 3", () => {
      const participants = [P("c", t(1)), P("g1", t(2)), P("g2", t(3))];
      const likes = likesOf([["c", ["1"]], ["g1", ["6"]], ["g2", ["8"]]]);
      const r = derive({ ...sized(3), participants, pickDecks: three, likes });
      expect(r.view).toBe("swipe");
      expect(r.round).toBe(2);
      expect(r.cards).toEqual(nums(6, 7, 8, 9, 10, 11, 12));
    });

    it("AT39: empty round 2 means done", () => {
      const X = ["a", "b", "c"];
      const pickDecks = decksOf([["c", X], ["g1", X], ["g2", X]]);
      const likes = likesOf([["c", ["a"]], ["g1", ["b"]], ["g2", []]]);
      const partly = [P("c", t(1)), P("g1", t(2)), P("g2")];
      for (const callerId of ["c", "g1"]) {
        expect(derive({ ...sized(3), participants: partly, pickDecks, likes, callerId }).view).toBe("waiting");
      }
      const all = [P("c", t(1)), P("g1", t(2)), P("g2", t(3))];
      for (const callerId of ["c", "g1", "g2"]) {
        const r = derive({ ...sized(3), participants: all, pickDecks, likes, callerId });
        expect(r.view).toBe("results");
        expect(r.results?.matches).toEqual([]);
      }
    });

    it("AT51 (curated or pool, N = 5)", () => {
      const deck = Array.from({ length: 8 }, (_, i) => `p${i}`);
      const ids = ["c", "g1", "g2", "g3", "g4"];
      const participants = ids.map((id, i) => P(id, t(i + 1)));
      const likes = likesOf(ids.map((id, i) => [id, i < 4 ? ["p3"] : ["p5"]]));
      const r = derive({ ...sized(5, { sharedDeck: deck }), participants, likes });
      expect(r.view).toBe("results");
      expect(r.results?.matches).toContain("p3");
      expect(r.results?.matches).not.toContain("p5");
    });

    describe("AT26: solo", () => {
      const solo = sized(1);
      it("no picks → picks", () => {
        expect(derive({ ...solo, participants: [P("c")] }).view).toBe("picks");
      });
      it("deck built → swipe", () => {
        const r = derive({ ...solo, participants: [P("c")], pickDecks: decksOf([["c", A]]) });
        expect(r.view).toBe("swipe");
        expect(r.cards).toEqual(A);
      });
      it("finished with 2 likes → results in deck order", () => {
        const r = derive({
          ...solo,
          participants: [P("c", t(1))],
          pickDecks: decksOf([["c", A]]),
          likes: likesOf([["c", ["a4", "a2"]]]),
          callerSwipedIds: A,
        });
        expect(r.view).toBe("results");
        expect(r.results).toEqual({ matches: ["a2", "a4"], nearMisses: [] });
        expect(r.finishedLast).toBe(false);
        expect(r.progress).toBeNull();
      });
      it("finished with 0 likes → results with empty lists", () => {
        const r = derive({
          ...solo,
          participants: [P("c", t(1))],
          pickDecks: decksOf([["c", A]]),
          likes: likesOf([["c", []]]),
          callerSwipedIds: A,
        });
        expect(r.view).toBe("results");
        expect(r.results).toEqual({ matches: [], nearMisses: [] });
        expect(r.finishedLast).toBe(false);
      });
    });

    it("AT21: progress while not full", () => {
      const r = derive({
        ...sized(4),
        participants: [P("c", t(1)), P("g1"), P("g2")],
        pickDecks: decksOf([["c", A], ["g1", B]]),
      });
      expect(r.view).toBe("waiting");
      expect(r.progress).toEqual({ size: 4, here: 3, count: 1, kind: "finished" });
    });

    it("AT27: progress when full", () => {
      const r = derive({
        ...sized(4),
        participants: [P("c", t(1)), P("g1"), P("g2", t(2)), P("g3")],
        pickDecks: decksOf([["c", A], ["g1", B], ["g2", B], ["g3", A]]),
      });
      expect(r.view).toBe("waiting");
      expect(r.progress).toEqual({ size: 4, here: 4, count: 2, kind: "finished" });
    });

    it("AT24: round-2 count restarts", () => {
      const likes = likesOf([["c", ["1"]], ["g1", ["6"]], ["g2", ["8"]]]);
      const before = derive({
        ...sized(3),
        participants: [P("c", t(1)), P("g1", t(2)), P("g2", t(3))],
        pickDecks: three,
        likes,
      });
      expect(before.view).toBe("swipe");
      expect(before.progress).toEqual({ size: 3, here: 3, count: 0, kind: "finished" });
      const after = derive({
        ...sized(3),
        participants: [P("c", t(1), t(5)), P("g1", t(2)), P("g2", t(3))],
        pickDecks: three,
        likes,
      });
      expect(after.view).toBe("waiting");
      expect(after.progress).toEqual({ size: 3, here: 3, count: 1, kind: "finished" });
    });

    it("AT41: no round info", () => {
      const r = derive({
        ...sized(3),
        participants: [P("c", t(1), t(5)), P("g1", t(2)), P("g2", t(3))],
        pickDecks: three,
        likes: likesOf([["c", []], ["g1", []], ["g2", []]]),
      });
      expect(r.view).toBe("waiting");
      expect(Object.keys(r)).toEqual(["view", "round", "cards", "remaining", "decks", "finishedLast", "results", "progress", "full", "kind", "otherId"]);
      expect(Object.keys(r.progress!)).toEqual(["size", "here", "count", "kind"]);
      expect(r.round).toBe(2);
    });

    it("AT45/AT52: picked count", () => {
      const r = derive({
        ...sized(4, { poolPending: true }),
        participants: [P("c"), P("g1"), P("g2")],
        callerId: "g1",
        pickDecks: decksOf([["c", null], ["g1", null], ["g2", null]]),
      });
      expect(r.view).toBe("waiting_pool");
      expect(r.progress).toEqual({ size: 4, here: 3, count: 3, kind: "picked" });
      const fewer = derive({
        ...sized(4, { poolPending: true }),
        participants: [P("c"), P("g1"), P("g2")],
        pickDecks: decksOf([["c", null]]),
      });
      expect(fewer.progress).toEqual({ size: 4, here: 3, count: 1, kind: "picked" });
    });

    it("AT46: solo pool pending", () => {
      const r = derive({ ...sized(1, { poolPending: true }), participants: [P("c")], pickDecks: decksOf([["c", null]]) });
      expect(r.view).toBe("waiting_pool");
      expect(r.progress).toBeNull();
    });

    it("AT23b: no progress for pairs or solo", () => {
      const pairCases: Partial<SessionStateInput>[] = [
        {},
        { skipShare: true },
        { participants: [C(), G()] },
        { pickDecks: new Map([["c", A]]) },
        { participants: [C(), G()], pickDecks: new Map([["c", null]]) },
        { participants: [C(t(1)), G()], pickDecks: both },
        { participants: [C(t(1)), G(t(2))], pickDecks: both, likes: noMatchLikes },
        { participants: [C(t(1), t(3)), G(t(2))], pickDecks: both, likes: noMatchLikes },
        { participants: [C(t(1), t(3)), G(t(2), t(4))], pickDecks: both, likes: noMatchLikes },
        { participants: [C(t(1)), G(t(2))], pickDecks: both, likes: matchLikes },
        { session: { expiresAt, groupSize: 2, sharedDeck: null, poolPending: true }, participants: [C(), G()], pickDecks: new Map([["c", null]]) },
      ];
      const seen = new Set<string>();
      for (const c of pairCases) {
        for (const callerId of ["c", "g", null]) {
          const r = derive({ ...c, callerId });
          seen.add(r.view);
          expect(r.progress).toBeNull();
        }
      }
      for (const v of ["swipe", "waiting", "waiting_pool", "results"]) expect(seen).toContain(v);
      for (const c of [
        { participants: [P("c")] },
        { participants: [P("c")], pickDecks: decksOf([["c", A]]) },
        { participants: [P("c", t(1))], pickDecks: decksOf([["c", A]]), likes: likesOf([["c", []]]) },
      ]) {
        expect(derive({ ...sized(1), ...c }).progress).toBeNull();
      }
    });

    it("progress only on swipe, waiting and waiting_pool", () => {
      const share = derive({ ...sized(4), participants: [P("c"), P("g1")] });
      expect(share.view).toBe("share");
      expect(share.progress).toBeNull();
      const picks = derive({ ...sized(4), participants: [P("c"), P("g1")], callerId: "g1" });
      expect(picks.view).toBe("picks");
      expect(picks.progress).toBeNull();
      const results = derive({
        ...sized(3),
        participants: [P("c", t(1)), P("g1", t(2)), P("g2", t(3))],
        pickDecks: withX,
        likes: allLikeX,
      });
      expect(results.view).toBe("results");
      expect(results.progress).toBeNull();
    });

    it("needsLikes for groups", () => {
      const pickDecks = decksOf([["c", A], ["g1", A], ["g2", A], ["g3", A]]);
      const base = state({ ...sized(4), pickDecks });
      expect(needsLikes({ ...base, participants: [P("c", t(1)), P("g1", t(2)), P("g2", t(3))] })).toBe(false);
      expect(
        needsLikes({ ...base, participants: [P("c", t(1)), P("g1", t(2)), P("g2", t(3)), P("g3")] }),
      ).toBe(false);
      const all = [P("c", t(1)), P("g1", t(2)), P("g2", t(3)), P("g3", t(4))];
      expect(needsLikes({ ...base, participants: all })).toBe(true);
      expect(needsLikes({ ...base, participants: all, callerId: "zz" })).toBe(false);
    });

    it("likes passed while not all have finished are ignored", () => {
      const r = deriveSessionState(
        state({
          ...sized(3),
          participants: [P("c", t(1)), P("g1", t(2)), P("g2")],
          pickDecks: withX,
          likes: allLikeX,
        }),
      );
      expect(r.view).toBe("waiting");
      expect(r.results).toBeNull();
    });

    it("AT36 via state", () => {
      const participants = [P("c", t(1)), P("g1", t(3)), P("g2", t(2))];
      const last = ["c", "g1", "g2"].map(
        (callerId) => derive({ ...sized(3), participants, pickDecks: withX, likes: allLikeX, callerId }).finishedLast,
      );
      expect(last).toEqual([false, true, false]);
    });

    it("decks are keyed by participant id", () => {
      const r = derive({ ...sized(3), participants: [P("c"), P("g1"), P("g2")], pickDecks: decksOf([["c", A3], ["g1", null]]) });
      expect([...r.decks.entries()]).toEqual([["c", A3], ["g1", null], ["g2", null]]);
    });
  });
});

describe("everyonePicked", () => {
  it("is true only when the picked count reaches the group size", () => {
    expect(everyonePicked({ size: 4, here: 4, count: 4, kind: "picked" })).toBe(true);
    expect(everyonePicked({ size: 4, here: 4, count: 3, kind: "picked" })).toBe(false);
    expect(everyonePicked({ size: 4, here: 4, count: 4, kind: "finished" })).toBe(false);
    expect(everyonePicked(null)).toBe(false);
  });
});

describe("deriveSessionState: full, kind, otherId", () => {
  const p = (id: string, role: "creator" | "guest" = "guest"): StateParticipant => ({ id, role, finishedAt: null, round2FinishedAt: null });
  const grp = (size: number, ids: string[], callerId: string | null) =>
    deriveSessionState(
      state({
        session: { expiresAt, groupSize: size, sharedDeck: null },
        participants: ids.map((id, i) => p(id, i === 0 ? "creator" : "guest")),
        callerId,
      }),
    );

  it("pair: full once both are in, otherId is the other person", () => {
    const s = grp(2, ["c", "g"], "c");
    expect(s).toMatchObject({ full: true, kind: "pair", otherId: "g" });
    expect(grp(2, ["c"], "c")).toMatchObject({ full: false, kind: "pair", otherId: null });
  });
  it("pair: a non-participant gets no otherId", () => {
    expect(grp(2, ["c", "g"], "x").otherId).toBeNull();
    expect(grp(2, ["c", "g"], null).otherId).toBeNull();
  });
  it("group: full only at N, never an otherId", () => {
    expect(grp(4, ["c", "a", "b"], "c")).toMatchObject({ full: false, kind: "group", otherId: null });
    expect(grp(4, ["c", "a", "b", "d"], "c")).toMatchObject({ full: true, kind: "group", otherId: null });
  });
  it("solo: full with one person, no otherId", () => {
    expect(grp(1, ["c"], "c")).toMatchObject({ full: true, kind: "solo", otherId: null });
  });
  it("no session: not full, pair, no otherId", () => {
    expect(deriveSessionState(state({ session: null, participants: [], callerId: null }))).toMatchObject({ full: false, kind: "pair", otherId: null });
  });

  it("moved passes through and reads nothing", () => {
    const input = state({
      participants: [C(t(1)), G(t(2))],
      callerId: null,
      callerMoved: true,
      pickDecks: both,
    });
    expect(needsLikes(input)).toBe(false);
    const s = deriveSessionState(input);
    expect(s).toMatchObject({ view: "moved", round: 1, cards: [], remaining: [], progress: null, finishedLast: false, results: null, otherId: null });
  });

  it("no flag, no change", () => {
    const input = state({ participants: [C()], callerId: null });
    expect(deriveSessionState(input)).toEqual(deriveSessionState({ ...input, callerMoved: false }));
  });
});
