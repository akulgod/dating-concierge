import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CATALOGUE, byTitle } from "@/lib/core/catalogue.fixture";
import { isLlmCallLogOn, type LlmCallRecord, type LlmCallRow } from "@/lib/core/llm-call-log";
import { logEvent, type LogEvent } from "@/lib/core/log-event";
import { LLM_MODEL, matchInterests } from "@/lib/llm/interpret";
import { LLM_LOG_WRITE_TIMEOUT_MS, llmCallRecorder, type LlmCallLogDeps } from "./llm-call-log";

const S1 = "eeeeeeee-0000-0000-0000-000000000001";
const H1 = "cca577db39fb7e1edeb8da659b7804b096114f674fec90c1fe98c6638ecbef0e";
const S2 = "eeeeeeee-0000-0000-0000-000000000002";
const H2 = "e4e13751d62c4c004b8bb650139bbd13f9c02675f39c45bdf75966c7c2269155";
const KEY = "test-key";
const TEXT = "call me on 07700 900123";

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
const choice = (finish_reason: string, content: string | null) =>
  new Response(JSON.stringify({ choices: [{ finish_reason, message: { content, refusal: null } }] }), {
    status: 200,
  });
const ok = (content: string) => choice("stop", content);
const delayed = (ms: number, make: () => Response) => () =>
  new Promise<Response>((resolve) => setTimeout(() => resolve(make()), ms));

const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
  vi.spyOn(console, m).mockImplementation(() => {}),
);
afterEach(() => {
  vi.useRealTimers();
  spies.forEach((s) => s.mockClear());
});
const allLogged = () =>
  spies.flatMap((s) => s.mock.calls.flat()).map((a) => String(a)).join(" ");
const warnSpy = spies[2];

function fakeDeps(write?: LlmCallLogDeps["write"]) {
  const tasks: Promise<void>[] = [];
  const events: LogEvent[] = [];
  const schedule = vi.fn((t: () => Promise<void>) => {
    tasks.push(t());
  });
  const w = vi.fn(write ?? (async () => {}));
  const deps: LlmCallLogDeps = { schedule, write: w, log: (e) => events.push(e) };
  return { deps, tasks, events, schedule, write: w };
}

function rec(overrides: Partial<LlmCallRecord> = {}): LlmCallRecord {
  return {
    request: { messages: [{ role: "user", content: "x" }] },
    response: "{}",
    latencyMs: 100,
    model: "gpt-6-luna",
    outcome: "ok",
    chosenSlugs: ["bowling"],
    ...overrides,
  };
}
type Msgs = { messages: { role: string; content: string }[] };

describe("switch", () => {
  it.each([undefined, "", "off", "ON", "true", "1", " on", "on "])(
    "AT11: switch %j -> no recorder, no deps touched",
    (v) => {
      const { deps, schedule, write } = fakeDeps();
      const log = vi.spyOn(deps, "log");
      expect(llmCallRecorder(v, S1, deps)).toBeUndefined();
      expect(schedule).not.toHaveBeenCalled();
      expect(write).not.toHaveBeenCalled();
      expect(log).not.toHaveBeenCalled();
    },
  );

  it("AT17: switch off end to end -> no deps touched, result unchanged", async () => {
    const { deps, schedule, write } = fakeDeps();
    const s = stub(() => ok('{"ids":["bowling"]}'));
    const withOff = await matchInterests("bowling", CATALOGUE, {
      apiKey: KEY,
      fetch: s.fetch,
      record: llmCallRecorder("off", S1, deps),
    });
    const s2 = stub(() => ok('{"ids":["bowling"]}'));
    const without = await matchInterests("bowling", CATALOGUE, { apiKey: KEY, fetch: s2.fetch });
    expect(withOff).toEqual(without);
    expect(withOff).toEqual([byTitle("Bowling").id]);
    expect(schedule).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });
});

describe("recorder", () => {
  it("on: one scheduled write with the row plus hash", async () => {
    const { deps, tasks, events, schedule, write } = fakeDeps();
    llmCallRecorder("on", S1, deps)!(rec());
    await Promise.all(tasks);
    expect(schedule).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith({ ...rec(), sessionHash: H1 }, expect.any(AbortSignal));
    expect(events).toEqual([]);
  });

  it("AT1/AT5 (composed): ok call through matchInterests writes the full row", async () => {
    vi.useFakeTimers();
    const { deps, tasks, write } = fakeDeps();
    const raw = '{"ids":["bowling"]}';
    const body = JSON.stringify({
      choices: [{ finish_reason: "stop", message: { content: raw, refusal: null } }],
    });
    const s = stub(delayed(120, () => new Response(body, { status: 200 })));
    const p = matchInterests("bowling or karaoke", CATALOGUE, {
      apiKey: KEY,
      fetch: s.fetch,
      record: llmCallRecorder("on", S1, deps),
      now: () => Date.now(),
    });
    await vi.advanceTimersByTimeAsync(120);
    await p;
    await Promise.all(tasks);
    expect(write).toHaveBeenCalledTimes(1);
    const row = write.mock.calls[0][0] as LlmCallRow;
    expect(row.model).toBe(LLM_MODEL.id);
    expect(row.outcome).toBe("ok");
    expect(row.chosenSlugs).toEqual(["bowling"]);
    expect(row.latencyMs).toBe(120);
    expect(row.sessionHash).toBe(H1);
    expect(JSON.stringify(row.request)).toBe(String(s.calls[0].init.body));
    expect((row.request as Msgs).messages[1].content).toBe("bowling or karaoke");
    expect(row.response).toBe(body);
    // AT5
    expect(JSON.stringify(row)).not.toContain(S1);
    expect(Object.keys(row).sort()).toEqual([
      "chosenSlugs", "latencyMs", "model", "outcome", "request", "response", "sessionHash",
    ]);
  });

  it("AT4: no key with switch on -> nothing scheduled", async () => {
    const { deps, schedule, write } = fakeDeps();
    const s = stub(() => ok('{"ids":["bowling"]}'));
    const result = await matchInterests("bowling", CATALOGUE, {
      apiKey: undefined,
      fetch: s.fetch,
      record: llmCallRecorder("on", S1, deps),
    });
    const baseline = await matchInterests("bowling", CATALOGUE, { apiKey: undefined, fetch: s.fetch });
    expect(s.calls).toHaveLength(0);
    expect(schedule).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
    expect(result).toEqual(baseline);
  });

  it("AT23: same session -> same hash, other session -> different", async () => {
    const { deps, tasks, write } = fakeDeps();
    const run = (sid: string, text: string) =>
      matchInterests(text, CATALOGUE, {
        apiKey: KEY,
        fetch: stub(() => ok('{"ids":["bowling"]}')).fetch,
        record: llmCallRecorder("on", sid, deps),
      });
    await run(S1, "bowling");
    await run(S1, "karaoke");
    await run(S2, "bowling");
    await Promise.all(tasks);
    const rows = write.mock.calls.map((c) => c[0] as LlmCallRow);
    expect(rows.map((r) => r.sessionHash)).toEqual([H1, H1, H2]);
    const strip = (r: LlmCallRow) => ({ ...r, sessionHash: undefined, request: undefined });
    expect(strip(rows[0])).toEqual(strip(rows[2]));
    expect(Object.keys(rows[0]).sort()).toEqual(Object.keys(rows[2]).sort());
  });
});

describe("failure and timing", () => {
  it("AT6: write rejects -> result unchanged, only llm_log_failed logged", async () => {
    const { tasks, write, schedule } = fakeDeps(async () => {
      throw new Error("db down");
    });
    const deps: LlmCallLogDeps = { schedule, write, log: logEvent };
    const mk = (record?: (c: LlmCallRecord) => void) =>
      matchInterests("bowling", CATALOGUE, {
        apiKey: KEY,
        fetch: stub(() => ok('{"ids":["bowling"]}')).fetch,
        record,
      });
    const baseline = await mk();
    const result = await mk(llmCallRecorder("on", S1, deps));
    expect(result).toEqual(baseline);
    await Promise.all(tasks);
    expect(warnSpy.mock.calls).toEqual([["[preferences] llm_log_failed"]]);
    expect(spies.filter((s) => s !== warnSpy).flatMap((s) => s.mock.calls)).toEqual([]);
  });

  it("AT7: hanging write -> returns at fetch time, dropped after 5 s, no retry", async () => {
    vi.useFakeTimers();
    let captured: AbortSignal | undefined;
    const { deps, tasks, events, write } = fakeDeps((_row, signal) => {
      captured = signal;
      return new Promise(() => {});
    });
    const s = stub(delayed(120, () => ok('{"ids":["bowling"]}')));
    let settled = false;
    const p = matchInterests("bowling", CATALOGUE, {
      apiKey: KEY,
      fetch: s.fetch,
      record: llmCallRecorder("on", S1, deps),
      now: () => Date.now(),
    }).then(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(120);
    await p;
    expect(settled).toBe(true);
    expect(events).toEqual([]);
    await vi.advanceTimersByTimeAsync(LLM_LOG_WRITE_TIMEOUT_MS - 1);
    expect(events).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(events).toEqual(["llm_log_failed"]);
    expect(captured!.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(write).toHaveBeenCalledTimes(1);
    expect(events).toHaveLength(1);
    await expect(Promise.all(tasks)).resolves.toBeDefined();
  });

  it("R7: fast write clears its timer", async () => {
    vi.useFakeTimers();
    const { deps, tasks, events } = fakeDeps();
    llmCallRecorder("on", S1, deps)!(rec());
    await Promise.all(tasks);
    expect(vi.getTimerCount()).toBe(0);
    expect(events).toEqual([]);
  });

  it("R7: no retry after failure", async () => {
    vi.useFakeTimers();
    const { deps, tasks, write } = fakeDeps(async () => {
      throw new Error("x");
    });
    llmCallRecorder("on", S1, deps)!(rec());
    await Promise.all(tasks);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("AT8: p95 on vs off within 50 ms", async () => {
    const { deps, tasks } = fakeDeps(() => new Promise((r) => setTimeout(r, 200)));
    const timeRuns = async (record?: (c: LlmCallRecord) => void) => {
      const times: number[] = [];
      for (let i = 0; i < 50; i++) {
        const s = stub(delayed(5, () => ok('{"ids":["bowling"]}')));
        const t0 = performance.now();
        await matchInterests("bowling", CATALOGUE, { apiKey: KEY, fetch: s.fetch, record });
        times.push(performance.now() - t0);
      }
      times.sort((a, b) => a - b);
      return times[Math.ceil(0.95 * 50) - 1];
    };
    const off = await timeRuns();
    const on = await timeRuns(llmCallRecorder("on", S1, deps));
    expect(Math.abs(on - off)).toBeLessThanOrEqual(50);
    await Promise.all(tasks);
  }, 20_000);

  const leakCases: [string, (e: Error) => Partial<LlmCallLogDeps>][] = [
    ["write rejects", (e) => ({ write: async () => { throw e; } })],
    ["write throws synchronously", (e) => ({ write: (() => { throw e; }) as LlmCallLogDeps["write"] })],
    ["schedule throws", (e) => ({ schedule: () => { throw e; } })],
  ];
  it.each(leakCases)("AT9/AT27: failing write leaks nothing (%s)", async (_name, make) => {
    const err = new Error(`new row violates check constraint; Failing row contains (${TEXT}, ${H1})`);
    const base = fakeDeps();
    const events: LogEvent[] = [];
    const deps: LlmCallLogDeps = {
      ...base.deps,
      log: (e) => {
        events.push(e);
        logEvent(e);
      },
      ...make(err),
    };
    const result = await matchInterests(TEXT, CATALOGUE, {
      apiKey: KEY,
      fetch: stub(() => ok('{"ids":["bowling"]}')).fetch,
      record: llmCallRecorder("on", S1, deps),
    });
    await expect(Promise.all(base.tasks)).resolves.toBeDefined();
    expect(events).toEqual(["llm_log_failed"]);
    const logged = allLogged();
    for (const bad of ["07700", H1, "Failing row"]) expect(logged).not.toContain(bad);
    const out = JSON.stringify(result);
    expect(out).not.toContain("07700");
    expect(out).not.toContain(H1);
  });
});

describe("switch isolation", () => {
  it("AT12: tests run with the switch off", () => {
    // CI and test runs never set LLM_CALL_LOG, so no test can write a row through env.
    expect(isLlmCallLogOn(process.env.LLM_CALL_LOG)).toBe(false);
  });

  it("AT12/R9: only src/lib/llm/server.ts reads LLM_CALL_LOG", () => {
    const srcDir = new URL("../../", import.meta.url);
    const files = readdirSync(srcDir, { recursive: true, encoding: "utf8" })
      .map((rel) => "src/" + rel.split(path.sep).join("/"))
      .filter((p) => /\.tsx?$/.test(p) && !p.endsWith(".test.ts") && !p.endsWith(".test.tsx"));
    expect(files).toContain("src/lib/llm/interpret.ts");
    const re = /process\.env\.LLM_CALL_LOG|process\.env\[\s*["']LLM_CALL_LOG/;
    const found = files.filter((p) => re.test(readFileSync(new URL(p.slice(4), srcDir), "utf8")));
    expect(found.filter((p) => p !== "src/lib/llm/server.ts")).toEqual([]);
  });
});
