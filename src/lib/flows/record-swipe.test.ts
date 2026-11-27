import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SavedAnswer } from "@/lib/core/live-match";
import { computeResults } from "@/lib/core/results";
import { unionDecks } from "@/lib/core/rounds";
import { deriveSessionState, needsLikes, type SessionStateInput } from "@/lib/core/session-state";
import type { SwipeResult } from "@/lib/core/swipe-input";
import type { Role } from "@/lib/core/view";
import { handleSwipe, type RecordSwipeDeps, type SwipeContext } from "./record-swipe";

const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
  vi.spyOn(console, m).mockImplementation(() => {}),
);
afterEach(() => spies.forEach((s) => s.mockClear()));
const logged = () => spies.some((s) => s.mock.calls.length > 0);

const DAY = 24 * 60 * 60 * 1000;
const MIN = 60 * 1000;
const createdAt = new Date("2026-11-13T10:00:00.000Z");
const expiresAt = new Date(createdAt.getTime() + 7 * DAY);

const c = [1, 2, 3, 4, 5].map((n) => `123e4567-e89b-42d3-a456-42661417400${n}`);
const [c1, c2, c3, c4, c5] = c;
const legacy = Array.from({ length: 25 }, (_, i) => `223e4567-e89b-42d3-a456-4266141740${String(i).padStart(2, "0")}`);

// Module-wide so ids from two sessions never collide.
let participantCounter = 0;

type Participant = { id: string; role: Role; finishedAt: Date | null; round2FinishedAt: Date | null };

function memorySession({
  shared = null,
  decks = {},
  groupSize = 2,
}: { shared?: string[] | null; decks?: { creator?: string[]; guest?: string[] }; groupSize?: number } = {}) {
  let now = new Date(createdAt.getTime() + MIN);
  const participants: Participant[] = [];
  const pickDecks = new Map<string, readonly string[] | null>();
  const swipes = new Map<string, SavedAnswer>();
  let seq = 0;
  const reads: unknown[][] = [];

  const input = (callerId: string | null): Omit<SessionStateInput, "likes"> => ({
    session: { expiresAt, groupSize, sharedDeck: shared },
    participants,
    callerId,
    pickDecks,
    callerSwipedIds: callerId
      ? [...swipes.keys()].filter((k) => k.startsWith(`${callerId}:`)).map((k) => k.slice(callerId.length + 1))
      : [],
    now,
    skipShare: true,
  });
  const likesMap = () => {
    const m = new Map<string, string[]>();
    for (const [k, a] of swipes) {
      if (!a.liked) continue;
      const [pid, aid] = k.split(":");
      m.set(pid, [...(m.get(pid) ?? []), aid]);
    }
    return m;
  };

  const s = {
    failReads: false,
    participants,
    swipes,
    reads,
    inserts: 0,
    likesLoads: 0,
    /** True once anyone was in the swipe view of round 2 after a swipe call. */
    sawRound2: false,
    setNow(d: Date) {
      now = d;
    },
    join(role: Role) {
      const id = `${role}-${++participantCounter}`;
      participants.push({ id, role, finishedAt: null, round2FinishedAt: null });
      if (decks[role]) pickDecks.set(id, decks[role]);
      return id;
    },
    setDeck(pid: string, deck: string[]) {
      pickDecks.set(pid, deck);
    },
    stored: (pid: string, aid: string) => swipes.get(`${pid}:${aid}`),
    state(callerId: string | null) {
      const base = input(callerId);
      const likes = needsLikes(base) ? (s.likesLoads++, likesMap()) : null;
      return deriveSessionState({ ...base, likes });
    },
    results() {
      const st = s.state(participants[0]?.id ?? null);
      const likes = likesMap();
      const cr = participants.find((p) => p.role === "creator")!;
      const gu = participants.find((p) => p.role === "guest")!;
      const cd = st.decks.get(cr.id) ?? [];
      const gd = st.decks.get(gu.id) ?? [];
      return computeResults(unionDecks(cd, gd), likes.get(cr.id) ?? [], likes.get(gu.id) ?? []);
    },
    deps(callerId: string | null): RecordSwipeDeps {
      return {
        async loadView(): Promise<SwipeContext> {
          const caller = participants.find((p) => p.id === callerId) ?? null;
          const st = s.state(callerId);
          const swipedIds = input(callerId).callerSwipedIds;
          if (!caller) {
            return {
              view: st.view,
              sessionId: "s1",
              callerId: null,
              otherId: null,
              groupSize,
              progress: st.progress,
              round: 1,
              cards: [],
              roundFinishedAt: null,
              swipedIds,
            };
          }
          return {
            view: st.view,
            sessionId: "s1",
            callerId: caller.id,
            otherId: groupSize === 2 ? (participants.find((p) => p.id !== caller.id)?.id ?? null) : null,
            groupSize,
            progress: st.progress,
            round: st.round,
            cards: st.cards,
            roundFinishedAt: st.round === 1 ? caller.finishedAt : caller.round2FinishedAt,
            swipedIds,
          };
        },
        async insertSwipe(pid, aid, liked) {
          s.inserts++;
          const key = `${pid}:${aid}`;
          if (!swipes.has(key)) swipes.set(key, { liked, createdAt: new Date(now.getTime() + ++seq) });
        },
        async markFinished(pid, round) {
          const p = participants.find((x) => x.id === pid);
          if (!p) return;
          if (round === 1) {
            if (p.finishedAt === null) p.finishedAt = now;
          } else if (p.round2FinishedAt === null && p.finishedAt !== null) {
            p.round2FinishedAt = now;
          }
        },
        async getSavedAnswers(aid, pids) {
          reads.push([aid, pids]);
          if (s.failReads) throw new Error("db down");
          const m = new Map<string, SavedAnswer>();
          for (const pid of pids) {
            const a = swipes.get(`${pid}:${aid}`);
            if (a) m.set(pid, a);
          }
          return m;
        },
      };
    },
    async swipe(pid: string | null, aid: string, liked: boolean) {
      const r = await handleSwipe(s.deps(pid), { code: "abcdefghij12", activityId: aid, liked });
      for (const p of participants) {
        const st = s.state(p.id);
        if (st.view === "swipe" && st.round === 2) s.sawRound2 = true;
      }
      return r;
    },
    /** Swipe every card in order, liking those in `likes`; returns the last reply. */
    async walk(pid: string, deck: string[], likes: string[] = []) {
      let last: SwipeResult | undefined;
      for (const id of deck) last = await s.swipe(pid, id, likes.includes(id));
      return last!;
    },
  };
  return s;
}

function pair(deck: string[] | null = c) {
  const s = memorySession({ shared: deck });
  const a = s.join("creator");
  const b = s.join("guest");
  return { s, a, b };
}

const reply = (match: boolean, finished = false) => ({ ok: true, finished, match });
const NOT_ALLOWED = { ok: false, reason: "not_allowed" };

describe("handleSwipe", () => {
  it("AT19 waiting_pool: no swipe is recorded", async () => {
    const { s, a } = pair();
    const deps = s.deps(a);
    const r = await handleSwipe(
      { ...deps, loadView: async () => ({ ...(await deps.loadView("abcdefghij12")), view: "waiting_pool" }) },
      { code: "abcdefghij12", activityId: c1, liked: true },
    );
    expect(r).toStrictEqual(NOT_ALLOWED);
    expect(s.inserts).toBe(0);
  });

  it("AT1: second liker gets match", async () => {
    const { s, a, b } = pair();
    expect(await s.swipe(a, c2, true)).toStrictEqual(reply(false));
    expect(await s.swipe(b, c2, true)).toStrictEqual(reply(true));
    expect(logged()).toBe(false);
  });

  it("AT27: the first liker re-sending a like gets no match", async () => {
    const { s, a, b } = pair();
    await s.swipe(a, c2, true);
    await s.swipe(b, c2, true);
    const before = s.stored(a, c2)!.createdAt;
    expect(await s.swipe(a, c2, true)).toStrictEqual(reply(false));
    expect(s.stored(a, c2)!.createdAt).toStrictEqual(before);

    expect(await s.swipe(a, c3, true)).toStrictEqual(reply(false));
    expect(await s.swipe(a, c3, true)).toStrictEqual(reply(false));
    expect(await s.swipe(b, c3, true)).toStrictEqual(reply(true));
    expect(await s.swipe(a, c3, true)).toStrictEqual(reply(false));
  });

  it("AT3: other passed gives the same reply as other not swiped", async () => {
    const one = pair();
    await one.s.swipe(one.a, c3, false);
    const r1 = await one.s.swipe(one.b, c3, true);
    const two = pair();
    const r2 = await two.s.swipe(two.b, c3, true);
    expect(r1).toStrictEqual(reply(false));
    expect(r2).toStrictEqual(reply(false));
  });

  it("AT4: no pop-up for the first liker; the later liker gets it", async () => {
    const { s, a, b } = pair();
    expect(await s.swipe(b, c5, true)).toStrictEqual(reply(false));
    const before = s.stored(b, c5);
    expect(await s.swipe(a, c5, true)).toStrictEqual(reply(true));
    expect(s.stored(b, c5)).toStrictEqual(before);
  });

  it("AT5: a pass reply never depends on the other and reads nothing", async () => {
    const replies = [];
    const reads = [];
    for (const other of ["liked", "passed", "none"] as const) {
      const { s, a, b } = pair();
      if (other !== "none") await s.swipe(a, c1, other === "liked");
      const before = s.reads.length;
      replies.push(await s.swipe(b, c1, false));
      reads.push(s.reads.length - before);
    }
    const solo = memorySession({ shared: c });
    const creator = solo.join("creator");
    replies.push(await solo.swipe(creator, c1, false));
    reads.push(solo.reads.length);
    for (const r of replies) expect(r).toStrictEqual(reply(false));
    expect(reads).toStrictEqual([0, 0, 0, 0]);
  });

  it("AT6: forged like after a pass", async () => {
    const { s, a, b } = pair();
    await s.swipe(a, c2, true);
    await s.swipe(b, c2, false);
    expect(await s.swipe(b, c2, true)).toStrictEqual(reply(false));
    expect(s.stored(b, c2)!.liked).toBe(false);
  });

  it("AT7: legacy 25-card deck, creator alone first", async () => {
    const s = memorySession({ shared: legacy });
    const a = s.join("creator");
    for (const id of legacy.slice(0, 3)) expect(await s.swipe(a, id, true)).toStrictEqual(reply(false));
    expect(s.reads).toStrictEqual(legacy.slice(0, 3).map((id) => [id, [a]]));
    const b = s.join("guest");
    expect(await s.swipe(b, legacy[1], true)).toStrictEqual(reply(true));
    expect(await s.swipe(b, legacy[9], true)).toStrictEqual(reply(false));
  });

  it("AT8: finished participant is rejected with nothing about the other", async () => {
    const { s, a, b } = pair();
    let last;
    for (const [i, id] of c.entries()) last = await s.swipe(b, id, i % 2 === 0);
    expect(last).toStrictEqual(reply(false, true));
    let reads = s.reads.length;
    expect(await s.swipe(b, c1, true)).toStrictEqual(NOT_ALLOWED);
    for (const id of c) await s.swipe(a, id, true);
    reads = s.reads.length;
    expect(await s.swipe(b, c1, true)).toStrictEqual(NOT_ALLOWED);
    expect(s.reads.length).toBe(reads);
  });

  it("AT9: third browser and other session's participant", async () => {
    const { s } = pair();
    const other = memorySession({ shared: c });
    const stranger = other.join("creator");
    expect(await handleSwipe(s.deps(null), { code: "abcdefghij12", activityId: c1, liked: true })).toStrictEqual(NOT_ALLOWED);
    expect(await s.swipe(stranger, c1, true)).toStrictEqual(NOT_ALLOWED);
    expect(s.inserts).toBe(0);
  });

  it("AT10: expiry boundary", async () => {
    const { s, a, b } = pair();
    await s.swipe(a, c4, true);
    s.setNow(new Date(createdAt.getTime() + 7 * DAY - MIN));
    expect(await s.swipe(b, c4, true)).toStrictEqual(reply(true));

    const f = pair();
    await f.s.swipe(f.a, c4, true);
    f.s.setNow(new Date(createdAt.getTime() + 7 * DAY + MIN));
    expect(await f.s.swipe(f.b, c4, true)).toStrictEqual(NOT_ALLOWED);
    expect(f.s.stored(f.b, c4)).toBeUndefined();
  });

  it("AT11: deckless preferences session", async () => {
    const { s, a, b } = pair(null);
    expect(await s.swipe(a, c1, true)).toStrictEqual(NOT_ALLOWED);
    expect(await s.swipe(b, c1, true)).toStrictEqual(NOT_ALLOWED);
    expect(s.inserts).toBe(0);
    expect(s.reads).toHaveLength(0);
  });

  it("not in deck", async () => {
    const { s, a } = pair();
    expect(await s.swipe(a, "323e4567-e89b-42d3-a456-426614174000", true)).toStrictEqual({
      ok: false,
      reason: "not_in_deck",
    });
    expect(s.inserts).toBe(0);
    expect(s.reads).toHaveLength(0);
  });

  it("invalid input", async () => {
    const { s, a } = pair();
    expect(await handleSwipe(s.deps(a), { code: "x", activityId: "nope", liked: "yes" })).toStrictEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("AT14: retry of a saved like still matches", async () => {
    const { s, a, b } = pair();
    await s.swipe(a, c2, true);
    expect(await s.swipe(b, c2, true)).toStrictEqual(reply(true));
    expect(await s.swipe(b, c2, true)).toStrictEqual(reply(true));
    expect([...s.swipes.keys()].filter((k) => k === `${b}:${c2}`)).toHaveLength(1);
  });

  it("AT18: failed match read still confirms the save", async () => {
    const { s, a, b } = pair();
    await s.swipe(a, c2, true);
    s.failReads = true;
    expect(await s.swipe(b, c2, true)).toStrictEqual(reply(false));
    expect(s.stored(b, c2)!.liked).toBe(true);
    for (const id of [c1, c3, c4]) await s.swipe(b, id, false);
    expect(await s.swipe(b, c5, true)).toStrictEqual(reply(false, true));
    expect(s.participants.find((p) => p.id === b)!.finishedAt).not.toBeNull();
    expect(logged()).toBe(false);
  });

  it("AT19: last card match", async () => {
    const { s, a, b } = pair();
    await s.swipe(a, c5, true);
    for (const id of [c1, c2, c3, c4]) await s.swipe(b, id, false);
    expect(await s.swipe(b, c5, true)).toStrictEqual(reply(true, true));
    expect(s.participants.find((p) => p.id === b)!.finishedAt).not.toBeNull();
  });

  it("AT26: probing by liking everything reveals only what results reveal", async () => {
    const { s, a, b } = pair();
    const aLikes = [c1, c4];
    for (const id of c) await s.swipe(a, id, aLikes.includes(id));
    const replies = [];
    for (const id of c) replies.push(await s.swipe(b, id, true));
    expect(replies.map((r) => (r as { match: boolean }).match)).toStrictEqual([true, false, false, true, false]);
    expect((replies[4] as { finished: boolean }).finished).toBe(true);
    expect(computeResults(c, aLikes, c).matches).toStrictEqual([c1, c4]);
    expect(logged()).toBe(false);
  });

  it("reply shape (AT12 server side)", async () => {
    const { s, a, b } = pair();
    for (const r of [await s.swipe(a, c1, true), await s.swipe(b, c1, true), await s.swipe(b, c2, false)]) {
      expect(Object.keys(r).sort()).toStrictEqual(["finished", "match", "ok"]);
    }
  });
});

describe("handleSwipe: groups and solo (plan-setup)", () => {
  function group(n: number, joined: number) {
    const s = memorySession({ shared: c, groupSize: n });
    const ids = [s.join("creator")];
    for (let i = 1; i < joined; i++) ids.push(s.join("guest"));
    return { s, ids };
  }

  it("AT42: no pop-up in a group of 3, and the reply ignores others' answers", async () => {
    const one = group(3, 3);
    await one.s.swipe(one.ids[0], c1, true);
    await one.s.swipe(one.ids[1], c1, true);
    const r1 = await one.s.swipe(one.ids[2], c1, true);
    const two = group(3, 3);
    const r2 = await two.s.swipe(two.ids[2], c1, true);
    expect(r1).toStrictEqual({
      ok: true,
      finished: false,
      match: false,
      progress: { size: 3, here: 3, count: 0, kind: "finished" },
    });
    expect(r2).toStrictEqual(r1);
    expect(one.s.reads).toHaveLength(0);
    expect(logged()).toBe(false);
  });

  it("AT43: N = 4 and solo read nothing", async () => {
    for (const [n, joined] of [
      [4, 4],
      [1, 1],
    ]) {
      const { s, ids } = group(n, joined);
      await s.swipe(ids[0], c1, true);
      await s.swipe(ids[0], c2, false);
      expect(s.reads).toHaveLength(0);
    }
  });

  it("AT23: the reply carries counts", async () => {
    const { s, ids } = group(5, 4);
    await s.walk(ids[1], c);
    const r = await s.swipe(ids[0], c1, true);
    expect(r).toMatchObject({ progress: { size: 5, here: 4, count: 1, kind: "finished" } });
    await s.walk(ids[2], c);
    expect(await s.swipe(ids[0], c2, true)).toMatchObject({ progress: { count: 2 } });
    for (const id of [c3, c4]) await s.swipe(ids[0], id, false);
    const last = await s.swipe(ids[0], c5, false);
    expect(last).toMatchObject({ finished: true, progress: { count: 3 } });
  });

  it("AT23b: pair replies have no progress key", async () => {
    const { s, a, b } = pair();
    for (const r of [await s.swipe(a, c1, true), await s.swipe(b, c1, true), await s.swipe(b, c2, false)]) {
      expect("progress" in r).toBe(false);
    }
  });

  it("AT64: a visitor on a full group can't swipe", async () => {
    const { s } = group(4, 4);
    expect(await s.swipe(null, c1, true)).toStrictEqual(NOT_ALLOWED);
    expect(s.inserts).toBe(0);
    expect(s.reads).toHaveLength(0);
  });

  it("AT62: handleSwipe deps have no logger", () => {
    const { s, ids } = group(3, 3);
    expect("log" in s.deps(ids[0])).toBe(false);
  });
});

const u = (n: number) => `323e4567-e89b-42d3-a456-4266141740${String(n).padStart(2, "0")}`;
const A = [u(1), u(2), u(3), u(4), u(5)];
const B = [u(4), u(5), u(6), u(7), u(8)];
const C = [...A];

/** Round 1 done with no common like: creator likes u1, guest likes u6 (or `guestLikes`). */
async function afterRound1(guestLikes: string[] = [u(6)], creatorLikes: string[] = [u(1)]) {
  const s = memorySession({ decks: { creator: A, guest: B } });
  const cr = s.join("creator");
  const gu = s.join("guest");
  await s.walk(cr, A, creatorLikes);
  await s.walk(gu, B, guestLikes);
  return { s, cr, gu };
}

describe("handleSwipe: rounds (async-swipe)", () => {
  it("AT3: creator alone finishes round 1 -> waiting", async () => {
    const s = memorySession({ decks: { creator: A } });
    const cr = s.join("creator");
    expect(await s.walk(cr, A)).toStrictEqual(reply(false, true));
    expect(s.state(cr).view).toBe("waiting");
    expect(s.participants[0].finishedAt).not.toBeNull();
    expect(s.participants[0].round2FinishedAt).toBeNull();
  });

  it("AT5/AT33: a card in both decks liked by both -> results, no round 2", async () => {
    const s = memorySession({ decks: { creator: A, guest: B } });
    const cr = s.join("creator");
    const gu = s.join("guest");
    for (const id of A) expect(await s.swipe(cr, id, id === u(4))).toStrictEqual(reply(false, id === u(5)));
    expect(s.state(cr).view).toBe("waiting");
    expect(await s.swipe(gu, u(4), true)).toStrictEqual(reply(true));
    for (const id of B.slice(1, 4)) await s.swipe(gu, id, false);
    expect(s.state(cr).view).toBe("waiting");
    await s.swipe(gu, u(8), false);
    expect(s.state(gu).view).toBe("results");
    expect(s.state(cr).view).toBe("results");
    expect(s.results().matches).toStrictEqual([u(4)]);
    expect(s.sawRound2).toBe(false);
  });

  it("AT6: zero round-1 matches -> guest goes into round 2 with A minus B", async () => {
    const { s, gu } = await afterRound1();
    const st = s.state(gu);
    expect(st.view).toBe("swipe");
    expect(st.round).toBe(2);
    expect(st.cards).toStrictEqual([u(1), u(2), u(3)]);
    expect(st.remaining).toStrictEqual([u(1), u(2), u(3)]);
  });

  it("AT7: creator's round 2 is B minus A", async () => {
    const { s, cr } = await afterRound1();
    const st = s.state(cr);
    expect(st.view).toBe("swipe");
    expect(st.round).toBe(2);
    expect(st.cards).toStrictEqual([u(6), u(7), u(8)]);
  });

  it("AT8: guest finishes round 2 first -> waiting; then creator -> results with a cross-deck match", async () => {
    const { s, cr, gu } = await afterRound1();
    expect(await s.walk(gu, [u(1), u(2), u(3)])).toStrictEqual(reply(false, true));
    expect(s.state(gu).view).toBe("waiting");
    expect(s.participants.find((p) => p.id === gu)!.round2FinishedAt).not.toBeNull();
    expect(await s.swipe(cr, u(6), true)).toStrictEqual(reply(true));
    await s.swipe(cr, u(7), false);
    await s.swipe(cr, u(8), false);
    expect(s.state(cr).view).toBe("results");
    expect(s.state(gu).view).toBe("results");
    expect(s.results().matches).toStrictEqual([u(6)]);
  });

  it("AT9: no match after round 2 -> near-misses over all cards", async () => {
    const { s, cr, gu } = await afterRound1();
    await s.walk(gu, [u(1), u(2), u(3)]);
    await s.walk(cr, [u(6), u(7), u(8)]);
    expect(s.state(cr).view).toBe("results");
    expect(s.state(gu).view).toBe("results");
    const r = s.results();
    expect(r.matches).toStrictEqual([]);
    expect(new Set(r.nearMisses)).toStrictEqual(new Set([u(1), u(6)]));
  });

  it("AT10: identical decks, no match -> straight to results", async () => {
    const s = memorySession({ decks: { creator: A, guest: C } });
    const cr = s.join("creator");
    const gu = s.join("guest");
    await s.walk(cr, A, [u(1)]);
    await s.walk(gu, C, [u(2)]);
    expect(s.state(cr).view).toBe("results");
    expect(s.state(gu).view).toBe("results");
    expect(s.sawRound2).toBe(false);
  });

  it("AT11: guest finishes first, creator then goes straight into round 2", async () => {
    const s = memorySession({ decks: { creator: A, guest: B } });
    const cr = s.join("creator");
    const gu = s.join("guest");
    await s.swipe(cr, u(1), false);
    await s.swipe(cr, u(2), false);
    await s.walk(gu, B);
    expect(s.state(gu).view).toBe("waiting");
    await s.walk(cr, [u(3), u(4), u(5)]);
    const st = s.state(cr);
    expect(st.view).toBe("swipe");
    expect(st.round).toBe(2);
    const g = s.state(gu);
    expect(g.view).toBe("swipe");
    expect(g.round).toBe(2);
  });

  it("AT24: the server rejects cards outside the current round", async () => {
    const s = memorySession({ decks: { creator: A, guest: B } });
    s.join("creator");
    const gu = s.join("guest");
    expect(await s.swipe(gu, u(1), true)).toStrictEqual({ ok: false, reason: "not_in_deck" });
    expect(s.inserts).toBe(0);
    expect(s.stored(gu, u(1))).toBeUndefined();

    const r2 = await afterRound1();
    const before = r2.s.inserts;
    const saved = r2.s.stored(r2.gu, u(4));
    expect(saved!.liked).toBe(false);
    expect(await r2.s.swipe(r2.gu, u(4), true)).toStrictEqual({ ok: false, reason: "not_in_deck" });
    expect(await r2.s.swipe(r2.gu, u(9), true)).toStrictEqual({ ok: false, reason: "not_in_deck" });
    expect(r2.s.inserts).toBe(before);
    expect(r2.s.stored(r2.gu, u(4))).toStrictEqual(saved);
  });

  it("AT25: a finished creator can learn nothing while the guest swipes", async () => {
    const s = memorySession({ decks: { creator: A, guest: B } });
    const cr = s.join("creator");
    const gu = s.join("guest");
    await s.walk(cr, A, [u(4)]);
    await s.swipe(gu, u(4), true);
    await s.swipe(gu, u(5), false);
    const reads = s.reads.length;
    const inserts = s.inserts;
    for (const id of [u(4), u(6)]) {
      for (const liked of [true, false]) expect(await s.swipe(cr, id, liked)).toStrictEqual(NOT_ALLOWED);
    }
    expect(s.reads.length).toBe(reads);
    expect(s.inserts).toBe(inserts);
    expect(s.likesLoads).toBe(0);
  });

  it("AT34: round 2 live matches both ways; a like on a passed card replies like a pass", async () => {
    const { s, cr, gu } = await afterRound1();
    expect(await s.swipe(gu, u(1), true)).toStrictEqual(reply(true));
    const likeReply = await s.swipe(gu, u(2), true);
    expect(likeReply).toStrictEqual(reply(false));

    const twin = await afterRound1();
    await twin.s.swipe(twin.gu, u(1), true);
    const passReply = await twin.s.swipe(twin.gu, u(2), false);
    expect(likeReply).toEqual(passReply);

    expect(await s.swipe(cr, u(6), true)).toStrictEqual(reply(true));
  });

  it("AT20: a retired card in a built deck can still be swiped", async () => {
    const retired = [u(50), u(51)];
    const s = memorySession({ decks: { creator: [u(1), ...retired], guest: [u(60), u(61)] } });
    const cr = s.join("creator");
    const gu = s.join("guest");
    const replies: SwipeResult[] = [];
    for (const id of [u(1), ...retired]) replies.push(await s.swipe(cr, id, false));
    for (const id of [u(60), u(61)]) replies.push(await s.swipe(gu, id, false));
    expect(s.state(cr).round).toBe(2);
    for (const id of [u(60), u(61)]) replies.push(await s.swipe(cr, id, false));
    for (const id of [u(1), ...retired]) replies.push(await s.swipe(gu, id, false));
    for (const r of replies) expect(r.ok).toBe(true);
  });

  it("AT27: third browser and other session's participant are not allowed in any round", async () => {
    const { s } = await afterRound1();
    const fresh = memorySession({ decks: { creator: A, guest: B } });
    const stranger = fresh.join("creator");
    fresh.join("guest");
    const other = fresh.inserts;
    const inserts = s.inserts;
    expect(await s.swipe(null, u(6), true)).toStrictEqual(NOT_ALLOWED);
    expect(await s.swipe(stranger, u(6), true)).toStrictEqual(NOT_ALLOWED);
    expect(await fresh.swipe(null, u(1), true)).toStrictEqual(NOT_ALLOWED);
    expect(s.inserts).toBe(inserts);
    expect(fresh.inserts).toBe(other);
  });

  it("AT28: expiry in round 2", async () => {
    const ok = await afterRound1();
    ok.s.setNow(new Date(createdAt.getTime() + 6 * DAY + 23 * 60 * MIN));
    expect(await ok.s.swipe(ok.gu, u(1), true)).toStrictEqual(reply(true));

    const gone = await afterRound1();
    gone.s.setNow(new Date(createdAt.getTime() + 7 * DAY + MIN));
    expect(await gone.s.swipe(gone.gu, u(1), true)).toStrictEqual(NOT_ALLOWED);
    expect(gone.s.stored(gone.gu, u(1))).toBeUndefined();
  });

  it("AT38: legacy 25-card session: resume at card 11; zero matches -> results, no round 2", async () => {
    const s = memorySession({ shared: legacy });
    const cr = s.join("creator");
    const gu = s.join("guest");
    for (const id of legacy.slice(0, 10)) await s.swipe(cr, id, false);
    const st = s.state(cr);
    expect(st.remaining[0]).toBe(legacy[10]);
    expect(st.cards).toHaveLength(25);
    await s.walk(cr, legacy, [legacy[0]]);
    await s.walk(gu, legacy, [legacy[1]]);
    expect(s.state(cr).view).toBe("results");
    expect(s.state(gu).view).toBe("results");
    expect(s.sawRound2).toBe(false);
  });

  it("AT39: preferences-era shared 5-card deck -> results, no round 2", async () => {
    const s = memorySession({ shared: A });
    const cr = s.join("creator");
    const gu = s.join("guest");
    await s.walk(cr, A, [u(1)]);
    await s.walk(gu, A, [u(2)]);
    expect(s.state(cr).view).toBe("results");
    expect(s.state(gu).view).toBe("results");
    expect(s.sawRound2).toBe(false);
  });
});

describe("handleSwipe: snapshot", () => {
  const withFinished = (deps: RecordSwipeDeps, onFinished?: (id: string) => void): RecordSwipeDeps => ({
    ...deps,
    onFinished,
  });

  it("a finishing swipe schedules the snapshot once", async () => {
    const { s, a } = pair();
    const order: string[] = [];
    const deps = s.deps(a);
    const wrapped: RecordSwipeDeps = {
      ...deps,
      async markFinished(pid, round) {
        order.push("finished");
        await deps.markFinished(pid, round);
      },
      onFinished: (id) => order.push(`snapshot:${id}`),
    };
    for (const id of c) await handleSwipe(wrapped, { code: "abcdefghij12", activityId: id, liked: false });
    expect(order).toStrictEqual(["finished", "snapshot:s1"]);
  });

  it("a non-finishing swipe schedules nothing", async () => {
    const { s, a } = pair();
    const spy = vi.fn();
    await handleSwipe(withFinished(s.deps(a), spy), { code: "abcdefghij12", activityId: c1, liked: true });
    expect(spy).not.toHaveBeenCalled();
  });

  it("a refused swipe schedules nothing", async () => {
    const { s, a } = pair();
    const spy = vi.fn();
    const deps = withFinished(s.deps(a), spy);
    const r = await handleSwipe(
      { ...deps, loadView: async () => ({ ...(await deps.loadView("abcdefghij12")), view: "waiting" }) },
      { code: "abcdefghij12", activityId: c1, liked: true },
    );
    expect(r).toStrictEqual(NOT_ALLOWED);
    expect(spy).not.toHaveBeenCalled();
    expect(s.inserts).toBe(0);
  });

  async function lastReply(groupSize: number, onFinished?: (id: string) => void) {
    const s = memorySession({ shared: c, groupSize });
    const ids = [s.join("creator")];
    for (let i = 1; i < groupSize; i++) ids.push(s.join("guest"));
    const deps = withFinished(s.deps(ids[0]), onFinished);
    let last: SwipeResult | undefined;
    for (const id of c) last = await handleSwipe(deps, { code: "abcdefghij12", activityId: id, liked: false });
    return last!;
  }

  it("the reply doesn't depend on the snapshot", async () => {
    for (const size of [2, 3]) {
      const none = await lastReply(size);
      const spied = await lastReply(size, vi.fn());
      const thrown = await lastReply(size, () => {
        throw new Error("boom");
      });
      expect(spied).toStrictEqual(none);
      expect(thrown).toStrictEqual(none);
      expect("progress" in none).toBe(size === 3);
    }
  });

  it("the snapshot never reads the other person", async () => {
    const { s, a } = pair();
    await s.walk(a, c, []);
    const before = s.reads.length;
    expect(before).toBe(0);
    const { s: s2, a: a2 } = pair();
    const deps = withFinished(s2.deps(a2), vi.fn());
    for (const id of c) await handleSwipe(deps, { code: "abcdefghij12", activityId: id, liked: false });
    expect(s2.reads).toHaveLength(0);
  });
});

describe("snapshot wiring source", () => {
  const read = (p: string) => readFileSync(p, "utf8");

  it("plan-seat logs only the fixed event inside a catch", () => {
    const src = read("src/lib/plan-seat.ts");
    expect(src).toContain('import "server-only"');
    expect(src).toMatch(/catch\s*(\([^)]*\))?\s*\{[^}]*logEvent\("my_plans_snapshot_failed"\)/);
    expect(src).not.toContain("console.");
  });

  it("plan-snapshot calls the two functions and names no account table", () => {
    const src = read("src/lib/db/plan-snapshot.ts");
    expect(src).toContain('rpc("plan_snapshot_pending"');
    expect(src).toContain('rpc("record_plan_matches"');
    expect(src).not.toContain("user_id");
    expect(src).not.toContain("saved_plans");
  });

  it("the actions schedule the snapshot twice", () => {
    const src = read("src/app/s/[code]/actions.ts");
    expect(src.split("after(() => recordFinalMatches(").length - 1).toBe(2);
  });
});
