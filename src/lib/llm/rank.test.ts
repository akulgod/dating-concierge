import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PlaceKind } from "@/lib/core/places";
import { LLM_MODEL, OPENAI_CHAT_COMPLETIONS_URL } from "./interpret";
import { RANK_PROMPT, buildRankRequest, rankPrompt, rankPlaces, type RankCandidate, type RankPerson } from "./rank";

const KEY = "test-key";
type Call = { url: string; init: RequestInit };
function stub(responder: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const call = { url: String(url), init: init ?? {} };
    calls.push(call);
    return responder(call);
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}
const choice = (finish_reason: string, content: string | null, refusal: string | null = null) =>
  new Response(JSON.stringify({ choices: [{ finish_reason, message: { content, refusal } }] }), {
    status: 200,
  });
const ok = (content: string) => choice("stop", content);

const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
  vi.spyOn(console, m).mockImplementation(() => {}),
);
afterEach(() => {
  vi.useRealTimers();
  spies.forEach((s) => s.mockClear());
});

const KINDS: PlaceKind[] = ["restaurant", "bar", "cafe", "park", "museum"];
const candidates: RankCandidate[] = Array.from({ length: 20 }, (_, i) => ({
  ref: i + 1,
  name: `Place ${i + 1}`,
  kind: KINDS[i % KINDS.length],
  rating: i % 3 === 0 ? null : 4 + (i % 10) / 10,
  ratingCount: i % 4 === 0 ? null : 100 + i,
  priceLevel: ([1, 2, 3, 4, null] as const)[i % 5],
}));
const people: [RankPerson, RankPerson] = [
  { label: "person 1", chips: ["Eat", "Parks", "Museums"], text: "ramen please, near my office" },
  { label: "person 2", chips: ["Eat", "Drinks", "Games"], text: null },
];
const opts = (fetch: typeof globalThis.fetch) => ({ apiKey: KEY, fetch });

describe("rankPlaces request", () => {
  it("AT24: exact request", async () => {
    const { fetch, calls } = stub(() => ok('{"refs":[1]}'));
    await rankPlaces(candidates, people, opts(fetch));
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(OPENAI_CHAT_COMPLETIONS_URL);
    expect(calls[0].init.headers).toEqual({
      Authorization: "Bearer test-key",
      "Content-Type": "application/json",
    });
    const body = JSON.parse(String(calls[0].init.body));
    expect(Object.keys(body).sort()).toEqual([
      "max_completion_tokens",
      "messages",
      "model",
      "reasoning_effort",
      "response_format",
      "store",
    ]);
    expect(body.store).toBe(false);
    expect(body.model).toBe(LLM_MODEL.id);
    expect(body.reasoning_effort).toBe(LLM_MODEL.reasoningEffort);
    expect(body.max_completion_tokens).toBe(500);
    const js = body.response_format.json_schema;
    expect(js.name).toBe("place_choice");
    expect(js.strict).toBe(true);
    expect(js.schema.additionalProperties).toBe(false);
    expect(js.schema.required).toEqual(["refs"]);
    expect(js.schema.properties.refs.maxItems).toBe(8);
    expect(js.schema.properties.refs.items).toEqual({
      type: "integer",
      enum: Array.from({ length: 20 }, (_, i) => i + 1),
    });
    expect(body.messages).toHaveLength(2);
    expect(body.messages[0].role).toBe("developer");
    expect(body.messages[1].role).toBe("user");
    const user = JSON.parse(body.messages[1].content);
    expect(user).toEqual({ people, candidates });
    expect(Object.keys(user.candidates[0])).toEqual([
      "ref", "name", "kind", "rating", "ratingCount", "priceLevel",
    ]);
    expect(Object.keys(user.people[0])).toEqual(["label", "chips", "text"]);
  });

  it("AT24: nothing else is sent", async () => {
    const { fetch, calls } = stub(() => ok('{"refs":[]}'));
    await rankPlaces(candidates, people, opts(fetch));
    const raw = String(calls[0].init.body);
    for (const k of ['\\"query\\"', '\\"placeId\\"', '\\"area\\"', '\\"session\\"', "ChIJ"]) {
      expect(raw).not.toContain(k);
    }
  });

  it("returns refs as the model sent them", async () => {
    const { fetch } = stub(() => ok('{"refs":[3,99,5,3]}'));
    expect(await rankPlaces(candidates, people, opts(fetch))).toEqual([3, 99, 5, 3]);
  });
});

describe("rankPlaces failures", () => {
  const cases: [string, () => Response][] = [
    ["500", () => new Response("", { status: 500 })],
    ["refusal", () => choice("stop", null, "no")],
    ["not json", () => ok("not json")],
    ["wrong shape", () => ok('{"refs":"x"}')],
  ];
  it.each(cases)("AT26: %s -> null", async (_n, responder) => {
    const { fetch, calls } = stub(responder);
    expect(await rankPlaces(candidates, people, opts(fetch))).toBeNull();
    expect(calls).toHaveLength(1);
    expect(spies.flatMap((s) => s.mock.calls)).toEqual([]);
  });

  it("AT26: timeout -> null", async () => {
    vi.useFakeTimers();
    const { fetch, calls } = stub(
      (c) =>
        new Promise<Response>((_res, rej) => {
          (c.init.signal as AbortSignal).addEventListener("abort", () => rej(new Error("aborted")));
        }),
    );
    const p = rankPlaces(candidates, people, opts(fetch));
    await vi.advanceTimersByTimeAsync(3001);
    expect(await p).toBeNull();
    expect(calls).toHaveLength(1);
    expect(spies.flatMap((s) => s.mock.calls)).toEqual([]);
  });

  it("no key -> null, no fetch", async () => {
    const { fetch, calls } = stub(() => ok('{"refs":[1]}'));
    expect(await rankPlaces(candidates, people, { apiKey: undefined, fetch })).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

describe("AT42: never logged", () => {
  it("rank.ts has no record hook or call-log import", () => {
    const src = readFileSync("src/lib/llm/rank.ts", "utf8");
    expect(src).not.toContain("record");
    expect(src).not.toContain("llm-call-log");
  });
  it("rankPlacesWithEnv has no call-log wiring", () => {
    const src = readFileSync("src/lib/llm/server.ts", "utf8");
    const body = src.slice(src.indexOf("export function rankPlacesWithEnv"));
    expect(body.length).toBeGreaterThan(50);
    expect(body).not.toContain("LLM_CALL_LOG");
    expect(body).not.toContain("llmCallRecorder");
  });
});

describe("rank prompts for N people", () => {
  it("pairs: request unchanged", () => {
    expect(rankPrompt(2)).toBe(RANK_PROMPT);
    const req = buildRankRequest(candidates, people) as { messages: { content: string }[] };
    expect(req.messages[0].content).toBe(RANK_PROMPT);
  });

  it("AT49: four people", () => {
    const four: RankPerson[] = [1, 2, 3, 4].map((i) => ({ label: `person ${i}`, chips: ["Eat"], text: i === 1 ? "hi" : null }));
    const req = buildRankRequest(candidates, four) as { messages: { content: string }[] };
    expect(JSON.parse(req.messages[1].content).people.map((p: RankPerson) => p.label)).toEqual([
      "person 1", "person 2", "person 3", "person 4",
    ]);
    expect(req.messages[0].content).toBe(rankPrompt(4));
    expect(req.messages[0].content).toContain("a group of 4 people");
    const raw = JSON.stringify(req);
    for (const bad of ["query", "place_id", "ChIJ", "areaText", "p-uuid-1"]) expect(raw).not.toContain(bad);
  });

  it("solo prompt", () => {
    expect(rankPrompt(1).startsWith("You pick 8 places for one person")).toBe(true);
  });
});
