import { afterEach, describe, expect, it, vi } from "vitest";
import { AREA_ID_FIELD_MASK, lookupAreaById } from "./area-by-id";

const KEY = "test-key";

type Call = { url: string; init: RequestInit };
function stub(responder: (call: Call, n: number) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const call = { url: String(url), init: init ?? {} };
    calls.push(call);
    return responder(call, calls.length);
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
const status = (s: number, body = "") => new Response(body, { status: s });

const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
  vi.spyOn(console, m).mockImplementation(() => {}),
);
afterEach(() => {
  vi.useRealTimers();
  const called = spies.some((s) => s.mock.calls.length > 0);
  spies.forEach((s) => s.mockClear());
  expect(called).toBe(false);
});

const hood = {
  id: "ChIJkp1",
  types: ["sublocality_level_1", "sublocality", "political"],
  viewport: { low: { latitude: 18.53, longitude: 73.88 }, high: { latitude: 18.55, longitude: 73.91 } },
};

describe("lookupAreaById", () => {
  for (const apiKey of [undefined, ""]) {
    it(`no key ${JSON.stringify(apiKey)} -> no_key, zero calls`, async () => {
      const { fetch, calls } = stub(() => json(hood));
      expect(await lookupAreaById("ChIJkp1", { apiKey, fetch })).toEqual({ ok: false, reason: "no_key" });
      expect(calls).toHaveLength(0);
    });
  }

  it("AT13: malformed id -> invalid_response, zero calls", async () => {
    for (const id of ["../x", "a b", "", "x".repeat(301), "ChIJ?x=1"]) {
      const { fetch, calls } = stub(() => json(hood));
      expect(await lookupAreaById(id, { apiKey: KEY, fetch })).toEqual({ ok: false, reason: "invalid_response" });
      expect(calls).toHaveLength(0);
    }
  });

  it("AT10: request contents", async () => {
    const { fetch, calls } = stub(() => json(hood));
    await lookupAreaById("ChIJkp1", { apiKey: KEY, fetch });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://places.googleapis.com/v1/places/ChIJkp1?languageCode=en");
    expect(calls[0].init.method).toBe("GET");
    expect(calls[0].init.redirect).toBe("error");
    expect(calls[0].init.cache).toBe("no-store");
    const headers = calls[0].init.headers as Record<string, string>;
    expect(Object.keys(headers).sort()).toEqual(["X-Goog-Api-Key", "X-Goog-FieldMask"]);
    expect(headers["X-Goog-FieldMask"]).toBe("id,types,viewport");
    expect(AREA_ID_FIELD_MASK).toBe("id,types,viewport");
  });

  it("AT10: parses a neighbourhood", async () => {
    const { fetch } = stub(() => json(hood));
    expect(await lookupAreaById("ChIJkp1", { apiKey: KEY, fetch })).toEqual({
      ok: true,
      value: {
        id: "ChIJkp1",
        types: ["sublocality_level_1", "sublocality", "political"],
        viewport: { south: 18.53, west: 73.88, north: 18.55, east: 73.91 },
      },
    });
  });

  it("AT13: a restaurant parses with its types", async () => {
    const types = ["restaurant", "food", "point_of_interest", "establishment"];
    const { fetch } = stub(() => json({ ...hood, types }));
    const r = await lookupAreaById("ChIJkp1", { apiKey: KEY, fetch });
    expect(r).toMatchObject({ ok: true, value: { types } });
  });

  it("no viewport -> viewport null", async () => {
    const { fetch } = stub(() => json({ id: "ChIJkp1", types: ["locality"] }));
    expect(await lookupAreaById("ChIJkp1", { apiKey: KEY, fetch })).toEqual({
      ok: true,
      value: { id: "ChIJkp1", types: ["locality"], viewport: null },
    });
  });

  it("no id in body -> invalid_response", async () => {
    const { fetch } = stub(() => json({ types: ["locality"] }));
    expect(await lookupAreaById("ChIJkp1", { apiKey: KEY, fetch })).toEqual({ ok: false, reason: "invalid_response" });
  });

  it("AT14: timeout -> timeout", async () => {
    vi.useFakeTimers();
    const { fetch } = stub((c) => new Promise<Response>((_res, rej) => {
      (c.init.signal as AbortSignal).addEventListener("abort", () => rej(new Error("aborted")));
    }));
    const p = lookupAreaById("ChIJkp1", { apiKey: KEY, fetch });
    await vi.advanceTimersByTimeAsync(3000);
    expect(await p).toEqual({ ok: false, reason: "timeout" });
  });

  it("status mapping", async () => {
    const cases: [Response, string][] = [
      [status(404), "http_error"],
      [status(400), "http_error"],
      [status(403), "auth"],
      [status(429, "Quota exceeded"), "quota"],
      [status(500), "server_error"],
    ];
    for (const [res, reason] of cases) {
      const { fetch } = stub(() => res);
      expect(await lookupAreaById("ChIJkp1", { apiKey: KEY, fetch })).toEqual({ ok: false, reason });
    }
  });

  it("invalid JSON -> invalid_response", async () => {
    const { fetch } = stub(() => new Response("not json", { status: 200 }));
    expect(await lookupAreaById("ChIJkp1", { apiKey: KEY, fetch })).toEqual({ ok: false, reason: "invalid_response" });
  });

  it("network error -> network", async () => {
    const { fetch } = stub(() => {
      throw new Error("boom");
    });
    expect(await lookupAreaById("ChIJkp1", { apiKey: KEY, fetch })).toEqual({ ok: false, reason: "network" });
  });
});
