import { describe, expect, it } from "vitest";
import {
  EMPTY_MATCH_QUEUE as EMPTY,
  EMPTY_MATCH_QUEUE,
  addMatch,
  currentMatch,
  deckSettled,
  dismissMatch,
} from "./match-queue";

const M = { ok: true, finished: false, match: true } as const;
const N = { ok: true, finished: false, match: false } as const;
const R = { ok: false, reason: "not_allowed" } as const;

describe("match queue", () => {
  it("adds a match", () => {
    expect(currentMatch(addMatch(EMPTY, "a", M))).toBe("a");
  });

  it("ignores no-match and rejected replies", () => {
    expect(currentMatch(addMatch(EMPTY, "a", N))).toBeNull();
    expect(currentMatch(addMatch(EMPTY, "a", R))).toBeNull();
  });

  it("AT14: the same card is shown at most once per mount", () => {
    let q = addMatch(addMatch(EMPTY, "a", M), "a", M);
    expect(q.queue).toEqual(["a"]);
    q = dismissMatch(q).q;
    q = addMatch(q, "a", M);
    expect(currentMatch(q)).toBeNull();
  });

  it("AT13: one at a time, in arrival (deck) order", () => {
    let q = addMatch(addMatch(EMPTY, "a", M), "b", M);
    expect(currentMatch(q)).toBe("a");
    q = dismissMatch(q).q;
    expect(currentMatch(q)).toBe("b");
    q = dismissMatch(q).q;
    expect(currentMatch(q)).toBeNull();
  });

  it("AT19: finish deferred until the last pop-up closes", () => {
    const q0 = addMatch(addMatch(EMPTY, "a", M), "b", M);
    const s = deckSettled(q0, "done");
    expect(s.runNow).toBe("none");
    const d1 = dismissMatch(s.q);
    expect(d1.runNow).toBe("none");
    const d2 = dismissMatch(d1.q);
    expect(d2.runNow).toBe("done");
    expect(d2.q.after).toBe("none");
  });

  it("settles immediately when no pop-up is pending", () => {
    expect(deckSettled(EMPTY, "refresh").runNow).toBe("refresh");
    expect(deckSettled(EMPTY, "done").runNow).toBe("done");
  });

  it("done wins over refresh", () => {
    const q = addMatch(EMPTY, "a", M);
    const a = deckSettled(q, "done").q;
    const b = deckSettled(a, "refresh").q;
    expect(dismissMatch(b).runNow).toBe("done");
  });

  it("refresh deferred too", () => {
    const s = deckSettled(addMatch(EMPTY, "a", M), "refresh");
    expect(s.runNow).toBe("none");
    expect(dismissMatch(s.q).runNow).toBe("refresh");
  });

  it("dismiss on empty is a no-op", () => {
    const d = dismissMatch(EMPTY);
    expect(d.runNow).toBe("none");
    expect(currentMatch(d.q)).toBeNull();
  });

  it("does not mutate its input", () => {
    addMatch(EMPTY_MATCH_QUEUE, "a", M);
    expect(EMPTY_MATCH_QUEUE.queue.length).toBe(0);
    expect(EMPTY_MATCH_QUEUE.shown.size).toBe(0);
  });
});
