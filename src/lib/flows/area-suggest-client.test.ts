import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AreaSuggestion } from "../core/area-suggest";
import {
  createAreaSuggester,
  makeSuggestFetch,
  type AreaSuggester,
  type SuggestFetchResult,
  type SuggestSnapshot,
} from "./area-suggest-client";

const S = (n: number): AreaSuggestion[] =>
  Array.from({ length: n }, (_, i) => ({ main: "Koregaon Park", secondary: "Pune, India", placeId: `P${i + 1}` }));
const one = (placeId: string): AreaSuggestion => ({ main: "Koregaon Park", secondary: "Pune, India", placeId });
const ok = (suggestions: AreaSuggestion[]): SuggestFetchResult => ({ kind: "ok", suggestions });
const failed: SuggestFetchResult = { kind: "failed" };

type Call = { text: string; signal: AbortSignal; resolve(r: SuggestFetchResult): void; reject(e: unknown): void };

function setup() {
  const calls: Call[] = [];
  const snaps: SuggestSnapshot[] = [];
  const s = createAreaSuggester({
    fetchSuggestions: (text, signal) =>
      new Promise<SuggestFetchResult>((resolve, reject) => {
        calls.push({ text, signal, resolve, reject });
      }),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as never),
    onChange: (x) => snaps.push(x),
  });
  return { s, calls, snaps };
}
const last = (snaps: SuggestSnapshot[]) => snaps[snaps.length - 1];
function typeEach(s: AreaSuggester, text: string) {
  for (let i = 1; i <= text.length; i++) s.input(text.slice(0, i));
}
const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);
// Types a text, waits for the debounce and resolves the call.
async function cycle(h: ReturnType<typeof setup>, text: string, r: SuggestFetchResult) {
  h.s.input(text);
  await advance(300);
  h.calls[h.calls.length - 1].resolve(r);
  await advance(0);
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createAreaSuggester", () => {
  it("AT1: none at Ko, one at Kore after 300 ms", async () => {
    const { s, calls, snaps } = setup();
    typeEach(s, "Kore");
    await advance(299);
    expect(calls).toHaveLength(0);
    await advance(1);
    expect(calls).toHaveLength(1);
    expect(calls[0].text).toBe("Kore");
    calls[0].resolve(ok(S(5)));
    await advance(0);
    expect(last(snaps).list).toHaveLength(5);
    expect(last(snaps).open).toBe(true);
    expect(last(snaps).announcement).toBe("5 suggestions available");
  });

  it("AT2: Pu sends nothing; Pun sends one", async () => {
    const { s, calls, snaps } = setup();
    s.input("Pu");
    await advance(1000);
    expect(calls).toHaveLength(0);
    expect(last(snaps).open).toBe(false);
    s.input("Pun");
    await advance(300);
    expect(calls).toHaveLength(1);
    expect(calls[0].text).toBe("Pun");
  });

  it("AT3: keystrokes every 100 ms for 2 s send one request", async () => {
    const { s, calls } = setup();
    let text = "Ko";
    for (let i = 0; i < 20; i++) {
      text += "r";
      s.input(text);
      await advance(100);
    }
    await advance(300);
    expect(calls).toHaveLength(1);
    expect(calls[0].text).toBe(text);
  });

  it("AT4: no request for refused text", async () => {
    for (const text of ["a@b.c", "www.x", "http", "call 9876543", "Pu\u0000ne", "a".repeat(61)]) {
      const { s, calls, snaps } = setup();
      s.input(text);
      await advance(1000);
      expect(calls).toHaveLength(0);
      expect(last(snaps).open).toBe(false);
      expect(last(snaps).announcement).toBe("");
    }
  });

  it("AT7: a late answer for older text is dropped and its request aborted", async () => {
    const { s, calls, snaps } = setup();
    s.input("Kor");
    await advance(300);
    s.input("Kore");
    expect(calls[0].signal.aborted).toBe(true);
    await advance(300);
    expect(calls).toHaveLength(2);
    calls[1].resolve(ok([one("P9")]));
    await advance(0);
    const n = snaps.length;
    calls[0].resolve(ok([one("P1")]));
    await advance(0);
    expect(snaps).toHaveLength(n);
    expect(last(snaps).list.map((x) => x.placeId)).toEqual(["P9"]);
  });

  it("R4: a rejected aborted request is not a failure", async () => {
    const { s, calls } = setup();
    for (const text of ["Kor1", "Kor2", "Kor3"]) {
      s.input(text);
      await advance(300);
      s.input(text + "x");
      calls[calls.length - 1].reject(new DOMException("aborted", "AbortError"));
      await advance(0);
    }
    s.input("Other");
    await advance(300);
    expect(calls[calls.length - 1].text).toBe("Other");
    expect(calls).toHaveLength(4);
  });

  it("keeps the old list while the next request is pending", async () => {
    const h = setup();
    await cycle(h, "Kore", ok(S(2)));
    h.s.input("Koreg");
    expect(last(h.snaps).list).toHaveLength(2);
    expect(last(h.snaps).open).toBe(true);
    expect(last(h.snaps).placeId).toBeNull();
  });

  it("same trimmed text doesn't refetch", async () => {
    const h = setup();
    await cycle(h, "Kore", ok(S(2)));
    h.s.input("Kore ");
    await advance(1000);
    expect(h.calls).toHaveLength(1);
  });

  it("No suggestions", async () => {
    const h = setup();
    await cycle(h, "Kore", ok([]));
    expect(last(h.snaps)).toMatchObject({ open: false, list: [], announcement: "No suggestions" });
  });

  it("AT16/AT17: a failure shows nothing", async () => {
    const h = setup();
    await cycle(h, "Kore", failed);
    expect(last(h.snaps)).toMatchObject({ open: false, list: [], announcement: "" });
    const g = setup();
    g.s.input("Kore");
    await advance(300);
    g.calls[0].reject(new TypeError("network"));
    await advance(0);
    expect(last(g.snaps)).toMatchObject({ open: false, list: [], announcement: "" });
  });

  it("AT18: 3 consecutive failures stop requests", async () => {
    const h = setup();
    for (const t of ["Aaa", "Bbb", "Ccc"]) await cycle(h, t, failed);
    h.s.input("Ddd");
    await advance(1000);
    expect(h.calls).toHaveLength(3);
    expect(last(h.snaps)).toMatchObject({ open: false, announcement: "" });
  });

  it("R15: a success resets the failure count", async () => {
    const h = setup();
    await cycle(h, "Aaa", failed);
    await cycle(h, "Bbb", failed);
    await cycle(h, "Ccc", ok(S(1)));
    await cycle(h, "Ddd", failed);
    await cycle(h, "Eee", failed);
    h.s.input("Fff");
    await advance(300);
    expect(h.calls).toHaveLength(6);
  });

  it("AT26: the 16th request is not sent", async () => {
    const h = setup();
    for (let i = 0; i < 15; i++) await cycle(h, `Text${i}`, ok(S(1)));
    expect(h.calls).toHaveLength(15);
    h.s.input("Text16");
    await advance(300);
    expect(h.calls).toHaveLength(15);
    expect(last(h.snaps).open).toBe(false);
  });

  it("AT10: select fills and records the placeId", async () => {
    const h = setup();
    await cycle(h, "Kore", ok([{ main: "Koregaon Park", secondary: "Pune, Maharashtra, India", placeId: "ChIJkp" }]));
    expect(h.s.select(0)).toBe("Koregaon Park, Pune, Maharashtra, India");
    expect(last(h.snaps)).toMatchObject({ placeId: "ChIJkp", open: false, list: [] });
    await advance(1000);
    expect(h.calls).toHaveLength(1);
    // AT12
    h.s.input("Koregaon Park, Pune, Maharashtra, Indi");
    expect(last(h.snaps).placeId).toBeNull();
  });

  it("select out of range or while closed returns null, no change", async () => {
    const h = setup();
    expect(h.s.select(0)).toBeNull();
    await cycle(h, "Kore", ok(S(2)));
    const n = h.snaps.length;
    expect(h.s.select(2)).toBeNull();
    expect(h.s.select(-1)).toBeNull();
    h.s.setOpen(false);
    const m = h.snaps.length;
    expect(h.s.select(0)).toBeNull();
    expect(h.snaps).toHaveLength(m);
    expect(m).toBe(n + 1);
  });

  it("setOpen", async () => {
    const h = setup();
    h.s.setOpen(true);
    expect(last(h.snaps)).toBeUndefined();
    await cycle(h, "Kore", ok(S(3)));
    h.s.setOpen(false);
    expect(last(h.snaps)).toMatchObject({ open: false, announcement: "" });
    expect(last(h.snaps).list).toHaveLength(3);
    h.s.setOpen(true);
    expect(last(h.snaps)).toMatchObject({ open: true, announcement: "3 suggestions available" });
    const e = setup();
    await cycle(e, "Kore", ok([]));
    e.s.setOpen(true);
    expect(last(e.snaps).open).toBe(false);
  });

  it("R1: disabled sends nothing and aborts in flight", async () => {
    const h = setup();
    h.s.setDisabled(true);
    h.s.input("Kore");
    await advance(1000);
    expect(h.calls).toHaveLength(0);
    const g = setup();
    g.s.input("Kore");
    await advance(300);
    g.s.setDisabled(true);
    expect(g.calls[0].signal.aborted).toBe(true);
  });

  it("dispose stops everything", async () => {
    const h = setup();
    h.s.input("Kore");
    h.s.dispose();
    await advance(1000);
    expect(h.calls).toHaveLength(0);
    const g = setup();
    g.s.input("Kore");
    await advance(300);
    const n = g.snaps.length;
    g.s.dispose();
    g.calls[0].resolve(ok(S(1)));
    await advance(0);
    expect(g.snaps).toHaveLength(n);
  });

  it("AT9: no state across controllers", async () => {
    const h = setup();
    for (let i = 0; i < 15; i++) await cycle(h, `Text${i}`, ok(S(1)));
    h.s.input("Text16");
    await advance(300);
    expect(h.calls).toHaveLength(15);
    const g = setup();
    g.s.input("Kore");
    await advance(300);
    expect(g.calls).toHaveLength(1);
  });
});

describe("makeSuggestFetch", () => {
  const sig = new AbortController().signal;
  const reply = (body: unknown, status = 200) => ({ status, json: async () => body }) as unknown as Response;
  const run = (res: Response | Error, text = "Kore") => {
    const f = vi.fn(async () => {
      if (res instanceof Error) throw res;
      return res;
    });
    return { f, p: makeSuggestFetch(f as unknown as typeof fetch)(text, sig) };
  };

  it("AT9/R26: request shape", async () => {
    const { f, p } = run(reply({ suggestions: [] }), "Kraków");
    await p;
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = (f.mock.calls as unknown as [string, RequestInit][])[0];
    expect(url).toBe("/area-suggestions");
    expect(url).not.toContain("?");
    expect(init).toMatchObject({
      method: "GET",
      cache: "no-store",
      credentials: "omit",
      headers: { "x-area-text": "Krak%C3%B3w" },
    });
  });

  it("ok reply gives ok", async () => {
    const s = one("P1");
    expect(await run(reply({ suggestions: [s] })).p).toEqual({ kind: "ok", suggestions: [s] });
  });

  it("AT17: failures give failed", async () => {
    const bad: Response[] = [
      reply({}, 500),
      reply({}, 404),
      reply({ suggestions: [], unavailable: true }),
      { status: 200, json: async () => { throw new SyntaxError("x"); } } as unknown as Response,
      reply({ suggestions: [], lat: 1 }),
      reply({ suggestions: S(6) }),
    ];
    for (const r of bad) expect(await run(r).p).toEqual({ kind: "failed" });
  });

  it("abort propagates", async () => {
    await expect(run(new DOMException("aborted", "AbortError")).p).rejects.toThrow();
  });
});
