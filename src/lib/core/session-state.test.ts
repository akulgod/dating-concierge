import { describe, expect, it } from "vitest";
import {
  deriveSessionState,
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
    session: { expiresAt, sharedDeck: null },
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
    const expected = { view: "waiting", round: 2, cards: [], remaining: [], finishedLast: false, results: null };
    const strip = (r: ReturnType<typeof deriveSessionState>) => {
      const { decks: _decks, ...rest } = r;
      void _decks;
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
    const session = { expiresAt, sharedDeck: deck };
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
      state({ session: { expiresAt, sharedDeck: deck }, skipShare: true, pickDecks: new Map([["c", A]]) }),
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
      state({ session: { expiresAt, sharedDeck: P, poolPending: false }, participants: [C(), G()], ...o });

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
          session: { expiresAt, sharedDeck: null, poolPending: false },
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
      const r = deriveSessionState(state({ session: { expiresAt, sharedDeck: legacy } }));
      expect(r.view).toBe("share");
    });

    it("pending hides decks", () => {
      const r = deriveSessionState(
        state({
          session: { expiresAt, sharedDeck: null, poolPending: true },
          participants: [C(), G()],
          pickDecks: both,
        }),
      );
      expect(r.view).toBe("waiting_pool");
      expect(r.cards).toEqual([]);
    });
  });
});
