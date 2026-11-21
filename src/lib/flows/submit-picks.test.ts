import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LogEvent } from "@/lib/core/log-event";
import type { View } from "@/lib/core/view";
import type { ChipSet } from "@/lib/core/places";
import { CATALOGUE, byTitle } from "@/lib/core/catalogue.fixture";
import { matchInterests } from "@/lib/llm/interpret";
import { llmCallRecorder } from "./llm-call-log";
import type { LlmCallRow } from "@/lib/core/llm-call-log";
import { handlePicksSubmission, type SubmitPicksDeps } from "./submit-picks";

const spies = (["log", "info", "warn", "error"] as const).map((m) =>
  vi.spyOn(console, m).mockImplementation(() => {}),
);
afterEach(() => spies.forEach((s) => s.mockClear()));
const allLogged = () =>
  spies.flatMap((s) => s.mock.calls.flat()).map((a) => String(a)).join(" ");

type Opts = { view?: View; participantId?: string | null; chipSet?: ChipSet; poolPending?: boolean };

function fake({ view = "picks", participantId = "p1", chipSet = "classic", poolPending = false }: Opts = {}) {
  const claimed = new Map<string, { categories: string[]; pending: boolean }>();
  const calls = { loadView: [] as unknown[][], claim: [] as unknown[][], match: [] as unknown[][], fill: [] as unknown[][], ensureDeck: [] as unknown[][], schedule: [] as unknown[][] };
  const events: LogEvent[] = [];
  const o: { claimErr?: Error; loadErr?: Error; fillErr?: Error; matchErr?: Error; deckErr?: Error; pid: string | null; scheduleErr?: Error; result: { ids: string[]; query: string | null } } = { pid: participantId, result: { ids: ["id-bowling"], query: null } };
  const deps: SubmitPicksDeps = {
    async loadView(...a) {
      calls.loadView.push(a);
      if (o.loadErr) throw o.loadErr;
      return { view, sessionId: "s1", participantId: o.pid, chipSet, poolPending };
    },
    async claim(pid, categories, pending) {
      calls.claim.push([pid, categories, pending]);
      await Promise.resolve();
      if (o.claimErr) throw o.claimErr;
      if (claimed.has(pid)) return "exists";
      claimed.set(pid, { categories, pending });
      return "claimed";
    },
    async matchInterests(...a) {
      calls.match.push(a);
      if (o.matchErr) throw o.matchErr;
      return o.result;
    },
    async fill(...a) {
      calls.fill.push(a);
      if (o.fillErr) throw o.fillErr;
    },
    async ensureDeck(...a) {
      calls.ensureDeck.push(a);
      if (o.deckErr) throw o.deckErr;
    },
    schedulePoolBuild(...a) {
      calls.schedule.push(a);
      if (o.scheduleErr) throw o.scheduleErr;
    },
    log: (e) => void events.push(e),
  };
  return { deps, calls, claimed, events, o };
}

const raw = { code: "abcdefghij12", categories: ["food-drink", "outdoors", "chill"], text: "Bowling!!" };

function expectNothing(f: ReturnType<typeof fake>) {
  expect(f.calls.claim).toHaveLength(0);
  expect(f.calls.match).toHaveLength(0);
  expect(f.calls.fill).toHaveLength(0);
  expect(f.calls.ensureDeck).toHaveLength(0);
}

describe("handlePicksSubmission", () => {
  beforeEach(() => spies.forEach((s) => s.mockClear()));

  it("happy path with text", async () => {
    const f = fake();
    expect(await handlePicksSubmission(f.deps, raw)).toBe("done");
    expect(f.calls.claim).toEqual([["p1", raw.categories, true]]);
    expect(f.calls.match).toEqual([["Bowling!!", "s1", false]]);
    expect(f.calls.fill).toEqual([["p1", { matchedIds: ["id-bowling"], freeText: null, query: null }]]);
    expect(f.calls.ensureDeck).toEqual([["p1"]]);
  });

  it("ensureDeck gets the participant id, not the session id", async () => {
    for (const text of ["Bowling!!", "   "]) {
      const f = fake();
      await handlePicksSubmission(f.deps, { ...raw, text });
      expect(f.calls.ensureDeck).toEqual([["p1"]]);
    }
  });

  it("AT46: no text -> claim with pending=false, no LLM", async () => {
    const f = fake();
    expect(await handlePicksSubmission(f.deps, { ...raw, text: "   " })).toBe("done");
    expect(f.calls.claim[0][2]).toBe(false);
    expect(f.calls.match).toHaveLength(0);
    expect(f.calls.fill).toHaveLength(0);
    expect(f.calls.ensureDeck).toHaveLength(1);
  });

  it("AT22: 201 chars after trim -> invalid, no deps called", async () => {
    const f = fake();
    expect(await handlePicksSubmission(f.deps, { ...raw, text: ` ${"a".repeat(201)} ` })).toBe("invalid");
    expect(f.calls.loadView).toHaveLength(0);
    expectNothing(f);
  });

  it("AT22: exactly 200 chars -> done", async () => {
    const f = fake();
    const text = "a".repeat(200);
    expect(await handlePicksSubmission(f.deps, { ...raw, text })).toBe("done");
    expect(f.calls.match).toEqual([[text, "s1", false]]);
  });

  it.each([
    ["2 chips", ["food-drink", "outdoors"]],
    ["7 values", ["food-drink", "outdoors", "chill", "culture", "active", "games", "music"]],
    ["duplicate", ["food-drink", "food-drink", "chill"]],
    ["nightlife", ["food-drink", "outdoors", "nightlife"]],
  ])("AT23: %s -> invalid, no deps called", async (_n, categories) => {
    const f = fake();
    expect(await handlePicksSubmission(f.deps, { ...raw, categories })).toBe("invalid");
    expect(f.calls.loadView).toHaveLength(0);
    expectNothing(f);
  });

  it("AT24: second submission is ignored", async () => {
    const f = fake();
    await handlePicksSubmission(f.deps, raw);
    const second = await handlePicksSubmission(f.deps, { ...raw, categories: ["culture", "chill", "active"], text: "karaoke" });
    expect(second).toBe("done");
    expect(f.claimed.get("p1")?.categories).toEqual(raw.categories);
    expect(f.calls.match).toHaveLength(1);
    expect(f.calls.fill).toHaveLength(1);
  });

  it("AT47: 5 concurrent submissions from one participant -> 1 LLM call", async () => {
    const f = fake();
    const out = await Promise.all(Array.from({ length: 5 }, () => handlePicksSubmission(f.deps, raw)));
    expect(f.calls.match).toHaveLength(1);
    expect(out.every((o) => o === "done")).toBe(true);
  });

  it("AT47: both participants concurrently -> 2 LLM calls", async () => {
    const a = fake();
    // One fake (shared claimed map) whose loadView alternates between two participants.
    let n = 0;
    const deps: SubmitPicksDeps = {
      ...a.deps,
      loadView: async () => ({ view: "picks", sessionId: "s1", participantId: n++ % 2 === 0 ? "p1" : "p2", chipSet: "classic", poolPending: false }),
    };
    await Promise.all(Array.from({ length: 10 }, () => handlePicksSubmission(deps, raw)));
    expect(a.calls.match).toHaveLength(2);
  });

  it.each([
    ["AT25: full", "full", null],
    ["AT26: expired", "expired", null],
    ["AT27: other session's participant is a visitor", "join", null],
    ["waiting_picks", "waiting_picks", "p1"],
    ["swipe", "swipe", "p1"],
  ] as const)("%s -> done, nothing stored", async (_n, view, participantId) => {
    const f = fake({ view, participantId });
    expect(await handlePicksSubmission(f.deps, raw)).toBe("done");
    expectNothing(f);
  });

  it("claim throws -> failed, logs picks_failed only", async () => {
    const f = fake();
    f.o.claimErr = new Error("db down: Bowling!!");
    expect(await handlePicksSubmission(f.deps, raw)).toBe("failed");
    expect(f.events).toEqual(["picks_failed"]);
    expect(allLogged()).not.toContain("Bowling");
  });

  it("loadView throws -> failed", async () => {
    const f = fake();
    f.o.loadErr = new Error("x");
    expect(await handlePicksSubmission(f.deps, raw)).toBe("failed");
    expect(f.events).toEqual(["picks_failed"]);
  });

  it("fill throws -> still done; logs picks_fill_failed; ensureDeck still called", async () => {
    const f = fake();
    f.o.fillErr = new Error("x");
    expect(await handlePicksSubmission(f.deps, raw)).toBe("done");
    expect(f.events).toEqual(["picks_fill_failed"]);
    expect(f.calls.ensureDeck).toHaveLength(1);
  });

  it("matchInterests throws -> done; fill gets []; logs picks_match_failed", async () => {
    const f = fake();
    f.o.matchErr = new Error("x");
    expect(await handlePicksSubmission(f.deps, raw)).toBe("done");
    expect(f.calls.fill).toEqual([["p1", { matchedIds: [], freeText: null, query: null }]]);
    expect(f.events).toEqual(["picks_match_failed"]);
  });

  it("ensureDeck throws -> still done; logs deck_build_failed", async () => {
    const f = fake();
    f.o.deckErr = new Error("x");
    expect(await handlePicksSubmission(f.deps, raw)).toBe("done");
    expect(f.events).toEqual(["deck_build_failed"]);
  });

  it("AT21 (LLM_CALL_LOG off): the text never reaches logs or any dep except matchInterests", async () => {
    const text = "call me on 07700 900123";
    const err = new Error(`boom ${text}`);
    const setups: ((f: ReturnType<typeof fake>) => void)[] = [
      () => {},
      (f) => (f.o.claimErr = err),
      (f) => (f.o.loadErr = err),
      (f) => (f.o.fillErr = err),
      (f) => (f.o.matchErr = err),
      (f) => (f.o.deckErr = err),
    ];
    for (const setup of setups) {
      const f = fake();
      setup(f);
      await handlePicksSubmission(f.deps, { ...raw, text });
      expect(f.events.join(" ")).not.toContain("07700");
      for (const k of ["claim", "fill", "ensureDeck", "loadView"] as const) {
        expect(JSON.stringify(f.calls[k])).not.toContain("07700");
      }
    }
    expect(allLogged()).not.toContain("07700");
  });

  it("llm-call-log: matchInterests gets the session id from loadView", async () => {
    const f = fake();
    await handlePicksSubmission(f.deps, raw);
    expect(f.calls.match[0]).toEqual(["Bowling!!", "s1", false]);
    const b = fake();
    let n = 0;
    const deps: SubmitPicksDeps = {
      ...b.deps,
      loadView: async () => ({ view: "picks", sessionId: "s1", participantId: n++ % 2 === 0 ? "p1" : "p2", chipSet: "classic", poolPending: false }),
    };
    await Promise.all(Array.from({ length: 10 }, () => handlePicksSubmission(deps, raw)));
    expect(b.calls.match).toEqual([["Bowling!!", "s1", false], ["Bowling!!", "s1", false]]);
  });
});

describe("places sessions", () => {
  const places = { chipSet: "places", poolPending: true } as const;
  const pchips = ["eat", "drinks", "coffee"];
  const praw = { code: "abcdefghij12", categories: pchips, text: "Japanese food, somewhere cosy" };

  it("AT9: wrong chip set rejected", async () => {
    const a = fake(places);
    expect(await handlePicksSubmission(a.deps, { ...praw, categories: ["chill", "active", "culture"] })).toBe("invalid");
    expect(a.calls.claim).toHaveLength(0);
    const b = fake();
    expect(await handlePicksSubmission(b.deps, { ...praw, categories: pchips })).toBe("invalid");
    expect(b.calls.claim).toHaveLength(0);
    expectNothing(b);
  });

  it("AT9: 2 chips / duplicate rejected before loadView", async () => {
    for (const categories of [["eat", "drinks"], ["eat", "eat", "coffee"]]) {
      const f = fake(places);
      expect(await handlePicksSubmission(f.deps, { ...praw, categories })).toBe("invalid");
      expect(f.calls.loadView).toHaveLength(0);
    }
  });

  it("AT45: classic session unchanged", async () => {
    const f = fake();
    await handlePicksSubmission(f.deps, { ...raw, categories: ["chill", "active", "culture"], text: "pottery" });
    expect(f.calls.match).toEqual([["pottery", "s1", false]]);
    expect(f.calls.fill[0][1]).toMatchObject({ freeText: null, query: null });
    expect(f.calls.schedule).toHaveLength(0);
  });

  it("AT6: places chips without an area", async () => {
    const f = fake({ chipSet: "places", poolPending: false });
    expect(await handlePicksSubmission(f.deps, praw)).toBe("done");
    expect(f.calls.match).toEqual([[praw.text, "s1", false]]);
    expect(f.calls.fill[0][1]).toMatchObject({ freeText: null, query: null });
    expect(f.calls.schedule).toHaveLength(0);
  });

  it("AT10/AT11: pending uses places variant; text and query stored; schedule after ensureDeck", async () => {
    const f = fake(places);
    f.o.result = { ids: ["x"], query: "japanese restaurant" };
    const order: string[] = [];
    const ed = f.deps.ensureDeck;
    f.deps.ensureDeck = async (id) => { order.push("deck"); await ed(id); };
    const sch = f.deps.schedulePoolBuild;
    f.deps.schedulePoolBuild = (id) => { order.push("schedule"); sch(id); };
    expect(await handlePicksSubmission(f.deps, praw)).toBe("done");
    expect(f.calls.match).toEqual([[praw.text, "s1", true]]);
    expect(f.calls.fill).toEqual([["p1", { matchedIds: ["x"], freeText: praw.text, query: "japanese restaurant" }]]);
    expect(f.calls.schedule).toEqual([["s1"]]);
    expect(order).toEqual(["deck", "schedule"]);
  });

  it.each(["call me 9876543210", "me@x.com", "see www.x.in"])("AT12: contact-like text %j not kept", async (text) => {
    const f = fake(places);
    await handlePicksSubmission(f.deps, { ...praw, text });
    expect(f.calls.match).toHaveLength(1);
    expect(f.calls.fill[0][1]).toMatchObject({ freeText: null });
  });

  it("AT12: contact-like text with a query keeps the query", async () => {
    const f = fake(places);
    f.o.result = { ids: [], query: "japanese restaurant" };
    await handlePicksSubmission(f.deps, { ...praw, text: "call me 9876543210, japanese food" });
    expect(f.calls.fill[0][1]).toEqual({ matchedIds: [], freeText: null, query: "japanese restaurant" });
  });

  it("AT12: blank text -> no match, no fill, still schedules", async () => {
    const f = fake(places);
    await handlePicksSubmission(f.deps, { ...praw, text: "   " });
    expect(f.calls.match).toHaveLength(0);
    expect(f.calls.fill).toHaveLength(0);
    expect(f.calls.claim[0][2]).toBe(false);
    expect(f.calls.schedule).toEqual([["s1"]]);
  });

  it("AT53: no query", async () => {
    const f = fake(places);
    f.o.result = { ids: ["x"], query: null };
    expect(await handlePicksSubmission(f.deps, praw)).toBe("done");
    expect(f.calls.fill[0][1]).toEqual({ matchedIds: ["x"], freeText: praw.text, query: null });
    expect(f.events).toEqual([]);
  });

  it("matchInterests throws -> fill gets keepable text, no ids", async () => {
    const f = fake(places);
    f.o.matchErr = new Error("x");
    await handlePicksSubmission(f.deps, praw);
    expect(f.events).toEqual(["picks_match_failed"]);
    expect(f.calls.fill[0][1]).toEqual({ matchedIds: [], freeText: praw.text, query: null });
  });

  it("schedule throws -> places_build_failed, still done", async () => {
    const f = fake(places);
    f.o.scheduleErr = new Error("x");
    expect(await handlePicksSubmission(f.deps, praw)).toBe("done");
    expect(f.events).toEqual(["places_build_failed"]);
  });

  it("AT41: no text in logs", async () => {
    const f = fake(places);
    f.o.fillErr = new Error("Japanese near my office");
    f.o.result = { ids: [], query: "japanese restaurant" };
    await handlePicksSubmission(f.deps, { ...praw, text: "Japanese near my office" });
    expect(f.events).toEqual(["picks_fill_failed"]);
    expect(allLogged()).not.toMatch(/Japanese|japanese|Error/);
  });

  it("AT48: one free-text call per participant", async () => {
    const f = fake(places);
    await handlePicksSubmission(f.deps, praw);
    await handlePicksSubmission(f.deps, praw);
    expect(f.calls.match).toHaveLength(1);
  });
});

// Composed deps: the real matchInterests + recorder around a fake fetch, switch passed explicitly.
const S1 = "eeeeeeee-0000-0000-0000-000000000001";
const P1 = "dddddddd-0000-0000-0000-0000000000a1";
const H1 = "cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e";

function composed(sw: string | undefined, opts: { writeFails?: boolean } = {}) {
  const f = fake();
  const fetchCalls: unknown[] = [];
  const fetchStub = (async (...a: unknown[]) => {
    fetchCalls.push(a);
    return new Response(
      JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: '{"ids":["bowling"]}', refusal: null } }] }),
      { status: 200 },
    );
  }) as unknown as typeof fetch;
  const tasks: Promise<void>[] = [];
  const logEvents: LogEvent[] = [];
  const write = vi.fn(async (...args: [LlmCallRow, AbortSignal]) => {
    void args;
    if (opts.writeFails) throw new Error("row quote 07700 900123");
  });
  const logDeps = {
    schedule: (t: () => Promise<void>) => void tasks.push(t()),
    write,
    log: (e: LogEvent) => void logEvents.push(e),
  };
  const deps: SubmitPicksDeps = {
    ...f.deps,
    loadView: async () => ({ view: "picks", sessionId: S1, participantId: P1, chipSet: "classic", poolPending: false }),
    matchInterests: async (text, sid) => ({
      query: null,
      ids: await matchInterests(text, CATALOGUE, {
        apiKey: "test-key",
        fetch: fetchStub,
        record: llmCallRecorder(sw, sid, logDeps),
      }),
    }),
  };
  return { f, deps, fetchCalls, tasks, logEvents, write };
}

describe("llm-call-log wiring", () => {
  it.each([undefined, "off"])("AT21 (LLM_CALL_LOG off): the log writer is never called (%j)", async (sw) => {
    const c = composed(sw);
    const text = "call me on 07700 900123";
    expect(await handlePicksSubmission(c.deps, { ...raw, text })).toBe("done");
    expect(c.write).not.toHaveBeenCalled();
    expect(c.tasks).toHaveLength(0);
    expect(c.f.events.join(" ")).not.toContain("07700");
    expect(c.logEvents.join(" ")).not.toContain("07700");
    for (const k of ["claim", "fill", "ensureDeck", "loadView"] as const) {
      expect(JSON.stringify(c.f.calls[k])).not.toContain("07700");
    }
    expect(allLogged()).not.toContain("07700");
  });

  it("llm-call-log AT5/AT21/AT27 (on): one row with the text and hash, nothing else leaks", async () => {
    const c = composed("on");
    const text = "call me on 07700 900123";
    const result = await handlePicksSubmission(c.deps, { ...raw, text });
    expect(result).toBe("done");
    await Promise.all(c.tasks);
    expect(c.write).toHaveBeenCalledTimes(1);
    const row = c.write.mock.calls[0][0];
    expect(row.sessionHash).toBe(H1);
    expect((row.request as { messages: { content: string }[] }).messages[1].content).toBe(text);
    const json = JSON.stringify(row);
    for (const secret of [S1, P1, raw.code]) expect(json).not.toContain(secret);
    expect(JSON.stringify(c.f.calls.fill)).toBe(JSON.stringify([[P1, { matchedIds: [byTitle("Bowling").id], freeText: null, query: null }]]));
    const visible = [JSON.stringify(result), c.f.events.join(" "), c.logEvents.join(" "), allLogged()].join(" ");
    expect(visible).not.toContain(H1);
    expect(visible).not.toContain("07700");
  });

  it.each(["", "   ", "\n\t ", null])(
    "llm-call-log AT22: blank text with switch on -> no OpenAI call, no row (%j)",
    async (text) => {
      const c = composed("on");
      expect(await handlePicksSubmission(c.deps, { ...raw, text })).toBe("done");
      expect(c.fetchCalls).toHaveLength(0);
      expect(c.write).not.toHaveBeenCalled();
      expect(c.tasks).toHaveLength(0);
    },
  );

  it("llm-call-log R6: write failure doesn't change the submission", async () => {
    const off = composed(undefined);
    await handlePicksSubmission(off.deps, raw);
    const c = composed("on", { writeFails: true });
    expect(await handlePicksSubmission(c.deps, raw)).toBe("done");
    await Promise.all(c.tasks);
    expect(c.f.calls.fill).toEqual(off.f.calls.fill);
    expect(c.logEvents).toEqual(["llm_log_failed"]);
  });
});
