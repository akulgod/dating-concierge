import { afterEach, describe, expect, it, vi } from "vitest";
import { AUTOCOMPLETE_PRIMARY_TYPES, AUTOCOMPLETE_URL, autocompleteAreas } from "./autocomplete";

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
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
const status = (s: number, body = "") => new Response(body, { status: s });

const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
  vi.spyOn(console, m).mockImplementation(() => {}),
);
afterEach(() => {
  vi.useRealTimers();
  spies.forEach((s) => s.mockClear());
});
const noLogs = () => spies.forEach((s) => expect(s).not.toHaveBeenCalled());

const run = async (res: () => Response | Promise<Response>) => {
  const { fetch } = stub(res);
  const out = await autocompleteAreas("Kore", { apiKey: KEY, fetch });
  noLogs();
  return out;
};
const pred = (placeId: string, extra: Record<string, unknown> = {}) => ({
  placePrediction: {
    placeId,
    types: ["neighborhood", "political"],
    structuredFormat: { mainText: { text: "Main" }, secondaryText: { text: "Sec" } },
    ...extra,
  },
});

describe("autocompleteAreas", () => {
  for (const apiKey of [undefined, ""]) {
    it(`AT16: no key ${JSON.stringify(apiKey)} -> no_key, zero calls`, async () => {
      const { fetch, calls } = stub(() => json({}));
      expect(await autocompleteAreas("Kore", { apiKey, fetch })).toEqual({ ok: false, reason: "no_key" });
      expect(calls).toHaveLength(0);
      noLogs();
    });
  }

  it("AT8: request contents", async () => {
    const { fetch, calls } = stub(() => json({}));
    await autocompleteAreas("Kore", { apiKey: KEY, fetch });
    expect(calls).toHaveLength(1);
    const { url, init } = calls[0];
    expect(url).toBe(AUTOCOMPLETE_URL);
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("error");
    expect(init.cache).toBe("no-store");
    expect(Object.keys(init.headers as object).sort()).toEqual(["Content-Type", "X-Goog-Api-Key", "X-Goog-FieldMask"]);
    const body = init.body as string;
    const parsed = JSON.parse(body);
    expect(parsed).toEqual({ input: "Kore", languageCode: "en", includedPrimaryTypes: [...AUTOCOMPLETE_PRIMARY_TYPES] });
    expect(AUTOCOMPLETE_PRIMARY_TYPES).toEqual(["locality", "sublocality", "sublocality_level_1", "neighborhood", "postal_town"]);
    expect(parsed.includedPrimaryTypes.length).toBeLessThanOrEqual(5);
    for (const k of ["locationBias", "locationRestriction", "origin", "regionCode", "sessionToken", "latitude"]) {
      expect(body).not.toContain(k);
    }
    noLogs();
  });

  it("AT5: parses place predictions in order", async () => {
    const out = await run(() =>
      json({
        suggestions: [
          pred("A1", { types: ["neighborhood"] }),
          { queryPrediction: { text: { text: "pizza" } } },
          pred("B2", { types: ["restaurant"] }),
          pred("C3", { types: ["postal_code"] }),
        ],
      }),
    );
    expect(out).toEqual({
      ok: true,
      value: [
        { placeId: "A1", types: ["neighborhood"], main: "Main", secondary: "Sec" },
        { placeId: "B2", types: ["restaurant"], main: "Main", secondary: "Sec" },
        { placeId: "C3", types: ["postal_code"], main: "Main", secondary: "Sec" },
      ],
    });
  });

  it("missing structuredFormat -> main and secondary null", async () => {
    const out = await run(() => json({ suggestions: [{ placePrediction: { placeId: "A", types: [] } }] }));
    expect(out).toEqual({ ok: true, value: [{ placeId: "A", types: [], main: null, secondary: null }] });
  });

  it("missing secondaryText -> secondary null", async () => {
    const out = await run(() =>
      json({ suggestions: [{ placePrediction: { placeId: "A", types: [], structuredFormat: { mainText: { text: "M" } } } }] }),
    );
    expect(out).toEqual({ ok: true, value: [{ placeId: "A", types: [], main: "M", secondary: null }] });
  });

  it("non-string types entries dropped", async () => {
    const out = await run(() => json({ suggestions: [pred("A", { types: ["locality", 3, null, "political"] })] }));
    expect(out.ok && out.value[0].types).toEqual(["locality", "political"]);
  });

  it("skips entries without a string placeId", async () => {
    const out = await run(() =>
      json({ suggestions: [pred("A"), { placePrediction: { placeId: 5 } }, { placePrediction: null }, "x", null, pred("B")] }),
    );
    expect(out.ok && out.value.map((p) => p.placeId)).toEqual(["A", "B"]);
  });

  it("empty object -> ok with []", async () => {
    expect(await run(() => json({}))).toEqual({ ok: true, value: [] });
  });

  it("AT17: status mapping", async () => {
    const cases: [number, string, string][] = [
      [429, '{"error":{"message":"quota exceeded"}}', "quota"],
      [429, "slow down", "rate_limit"],
      [401, "", "auth"],
      [403, "", "auth"],
      [500, "", "server_error"],
      [503, "", "server_error"],
      [400, "", "http_error"],
    ];
    for (const [s, body, reason] of cases) {
      expect(await run(() => status(s, body))).toEqual({ ok: false, reason });
    }
  });

  it("AT17: invalid JSON, non-array suggestions and null -> invalid_response", async () => {
    expect(await run(() => new Response("not json", { status: 200 }))).toEqual({ ok: false, reason: "invalid_response" });
    expect(await run(() => json({ suggestions: 3 }))).toEqual({ ok: false, reason: "invalid_response" });
    expect(await run(() => json(null))).toEqual({ ok: false, reason: "invalid_response" });
  });

  it("AT17: timeout -> timeout", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn((_u: unknown, init?: RequestInit) =>
      new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      }),
    ) as unknown as typeof globalThis.fetch;
    const p = autocompleteAreas("Kore", { apiKey: KEY, fetch });
    await vi.advanceTimersByTimeAsync(3000);
    expect(await p).toEqual({ ok: false, reason: "timeout" });
    noLogs();
  });

  it("network error -> network", async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError("fail");
    }) as unknown as typeof globalThis.fetch;
    expect(await autocompleteAreas("Kore", { apiKey: KEY, fetch })).toEqual({ ok: false, reason: "network" });
    noLogs();
  });

  it("never throws: body read failure -> network", async () => {
    const res = new Response("x", { status: 200 });
    vi.spyOn(res, "text").mockRejectedValue(new Error("boom"));
    expect(await run(() => res)).toEqual({ ok: false, reason: "network" });
  });
});
