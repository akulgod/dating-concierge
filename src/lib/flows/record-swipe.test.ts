import { afterEach, describe, expect, it, vi } from "vitest";
import type { SavedAnswer } from "@/lib/core/live-match";
import { computeResults } from "@/lib/core/results";
import { resolveView, type Role } from "@/lib/core/view";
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

function memorySession({ deck }: { deck: string[] | null }) {
  let now = new Date(createdAt.getTime() + MIN);
  const participants: { id: string; role: Role; finishedAt: Date | null; round2FinishedAt: Date | null }[] = [];
  const swipes = new Map<string, SavedAnswer>();
  let seq = 0;
  const reads: unknown[][] = [];
  const s = {
    failReads: false,
    participants,
    swipes,
    reads,
    inserts: 0,
    setNow(d: Date) {
      now = d;
    },
    join(role: Role) {
      const id = `${role}-${++participantCounter}`;
      participants.push({ id, role, finishedAt: null, round2FinishedAt: null });
      return id;
    },
    stored: (pid: string, aid: string) => swipes.get(`${pid}:${aid}`),
    deps(callerId: string | null): RecordSwipeDeps {
      return {
        async loadView(): Promise<SwipeContext> {
          const caller = participants.find((p) => p.id === callerId) ?? null;
          const ids = deck ?? [];
          const mine = caller ? ids.filter((a) => swipes.has(`${caller.id}:${a}`)) : [];
          const view = resolveView({
            session: { expiresAt },
            participants,
            caller,
            callerSwipeCount: mine.length,
            now,
            skipShare: true,
            // Interim (async-swipe T04): reproduces the shared-deck behaviour until T06.
            sharedDeck: deck !== null,
            callerDeckBuilt: deck !== null,
            round1Match: participants.length === 2 && participants.every((p) => p.finishedAt !== null) ? false : null,
            callerRound2Empty: true,
            otherRound2Empty: true,
            callerSubmittedPicks: false,
          });
          return {
            view,
            callerId: caller?.id ?? null,
            callerFinishedAt: caller?.finishedAt ?? null,
            otherId: caller ? (participants.find((p) => p.id !== caller.id)?.id ?? null) : null,
            deck: ids,
            swipedIds: mine,
          };
        },
        async insertSwipe(pid, aid, liked) {
          s.inserts++;
          const key = `${pid}:${aid}`;
          if (!swipes.has(key)) swipes.set(key, { liked, createdAt: new Date(now.getTime() + ++seq) });
        },
        async markFinished(pid) {
          const p = participants.find((x) => x.id === pid);
          if (p && p.finishedAt === null) p.finishedAt = now;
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
    swipe(pid: string | null, aid: string, liked: boolean) {
      return handleSwipe(s.deps(pid), { code: "abcdefghij12", activityId: aid, liked });
    },
  };
  return s;
}

function pair(deck: string[] | null = c) {
  const s = memorySession({ deck });
  const a = s.join("creator");
  const b = s.join("guest");
  return { s, a, b };
}

const reply = (match: boolean, finished = false) => ({ ok: true, finished, match });
const NOT_ALLOWED = { ok: false, reason: "not_allowed" };

describe("handleSwipe", () => {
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
    const solo = memorySession({ deck: c });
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
    const s = memorySession({ deck: legacy });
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
    const other = memorySession({ deck: c });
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
