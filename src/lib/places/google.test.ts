import { afterEach, describe, expect, it, vi } from "vitest";
import { logEvent } from "@/lib/core/log-event";
import type { Bounds } from "@/lib/core/places";
import {
  AREA_FIELD_MASK,
  PLACES_SEARCH_URL,
  SEARCH_FIELD_MASK,
  failureForStatus,
  lookupArea,
  parsePriceLevel,
  searchText,
} from "./google";

const KEY = "test-key";
const B: Bounds = { south: 18.53, west: 73.88, north: 18.55, east: 73.91 };
const REQ = { textQuery: "ramen", includedType: null, bounds: B };
const AREA = "Koregaon Park, Pune";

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

const both = {
  lookupArea: (o: Parameters<typeof lookupArea>[1]) => lookupArea(AREA, o),
  searchText: (o: Parameters<typeof lookupArea>[1]) => searchText(REQ, o),
};

describe("no key", () => {
  for (const [name, run] of Object.entries(both)) {
    for (const apiKey of [undefined, ""]) {
      it(`AT6/AT46: ${name} with key ${JSON.stringify(apiKey)} -> no_key, zero calls`, async () => {
        const { fetch, calls } = stub(() => json({}));
        expect(await run({ apiKey, fetch })).toEqual({ ok: false, reason: "no_key" });
        expect(calls).toHaveLength(0);
      });
    }
  }
});

describe("request contents", () => {
  it("AT21: search request contents", async () => {
    const { fetch, calls } = stub(() => json({}));
    await searchText(REQ, { apiKey: KEY, fetch });
    expect(calls).toHaveLength(1);
    const { url, init } = calls[0];
    expect(url).toBe(PLACES_SEARCH_URL);
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      "Content-Type": "application/json",
      "X-Goog-Api-Key": KEY,
      "X-Goog-FieldMask": SEARCH_FIELD_MASK,
    });
    expect(init.redirect).toBe("error");
    expect(JSON.parse(String(init.body))).toEqual({
      textQuery: "ramen",
      pageSize: 20,
      languageCode: "en",
      locationRestriction: {
        rectangle: { low: { latitude: 18.53, longitude: 73.88 }, high: { latitude: 18.55, longitude: 73.91 } },
      },
    });
    const serialized = JSON.stringify(init).toLowerCase();
    for (const k of ["cookie", "user-agent", "referer"]) expect(serialized).not.toContain(k);
    for (const f of ["photos", "addressComponents", "priceRange"]) expect(SEARCH_FIELD_MASK).not.toContain(f);
  });

  it("kind search adds includedType", async () => {
    const { fetch, calls } = stub(() => json({}));
    await searchText({ ...REQ, includedType: "video_arcade" }, { apiKey: KEY, fetch });
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.includedType).toBe("video_arcade");
    expect(body.strictTypeFiltering).toBe(true);
  });

  it("AT21: area request", async () => {
    const { fetch, calls } = stub(() => json({}));
    await lookupArea(AREA, { apiKey: KEY, fetch });
    expect(calls[0].url).toBe(PLACES_SEARCH_URL);
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ textQuery: AREA, pageSize: 1, languageCode: "en" });
    expect((calls[0].init.headers as Record<string, string>)["X-Goog-FieldMask"]).toBe(AREA_FIELD_MASK);
  });
});

describe("AT27: status mapping", () => {
  for (const [name, run] of Object.entries(both)) {
    describe(name, () => {
      const cases: [string, () => Response, string][] = [
        ["429 quota", () => status(429, '{"error":{"message":"Quota exceeded for quota metric x"}}'), "quota"],
        ["429 rate", () => status(429, '{"error":{"status":"RESOURCE_EXHAUSTED"}}'), "rate_limit"],
        ["401", () => status(401), "auth"],
        ["403", () => status(403), "auth"],
        ["500", () => status(500), "server_error"],
        ["503", () => status(503), "server_error"],
        ["404", () => status(404), "http_error"],
        ["not json", () => status(200, "not json"), "invalid_response"],
        ["places not array", () => status(200, '{"places": 5}'), "invalid_response"],
      ];
      for (const [label, make, reason] of cases) {
        it(`${label} -> ${reason}`, async () => {
          const { fetch } = stub(make);
          expect(await run({ apiKey: KEY, fetch })).toEqual({ ok: false, reason });
          noLogs();
        });
      }
      it("rejecting fetch -> network", async () => {
        const { fetch } = stub(() => Promise.reject(new Error("boom ramen")));
        expect(await run({ apiKey: KEY, fetch })).toEqual({ ok: false, reason: "network" });
        noLogs();
      });
      it("hanging fetch -> timeout", async () => {
        vi.useFakeTimers();
        const { fetch } = stub(
          (c) => new Promise((_, rej) => c.init.signal?.addEventListener("abort", () => rej(new Error("aborted")))),
        );
        const p = run({ apiKey: KEY, fetch });
        await vi.advanceTimersByTimeAsync(3000);
        expect(await p).toEqual({ ok: false, reason: "timeout" });
        noLogs();
      });
    });
  }

  it("honours the 3 s abort, no retry", async () => {
    vi.useFakeTimers();
    const { fetch, calls } = stub(
      (c) =>
        new Promise((resolve, rej) => {
          c.init.signal?.addEventListener("abort", () => rej(new Error("aborted")));
          setTimeout(() => resolve(json({})), 3100);
        }),
    );
    const p = searchText(REQ, { apiKey: KEY, fetch });
    await vi.advanceTimersByTimeAsync(3200);
    expect(await p).toEqual({ ok: false, reason: "timeout" });
    expect(calls).toHaveLength(1);
  });
});

describe("parsing", () => {
  it("parses a full place", async () => {
    const full = {
      id: "p1",
      displayName: { text: "Ramen Bar", languageCode: "en" },
      types: ["restaurant", "food"],
      location: { latitude: 18.54, longitude: 73.89 },
      businessStatus: "OPERATIONAL",
      rating: 4.5,
      userRatingCount: 120,
      priceLevel: "PRICE_LEVEL_MODERATE",
    };
    const { fetch } = stub(() =>
      json({
        places: [
          full,
          { id: "p2", priceLevel: "PRICE_LEVEL_FREE", businessStatus: "FUTURE_OPENING" },
          { id: "p3", priceLevel: "PRICE_LEVEL_UNSPECIFIED" },
          { displayName: { text: "No id" } },
        ],
      }),
    );
    const r = await searchText(REQ, { apiKey: KEY, fetch });
    expect(r).toEqual({
      ok: true,
      value: [
        {
          id: "p1", name: "Ramen Bar", types: ["restaurant", "food"], location: { lat: 18.54, lng: 73.89 },
          businessStatus: "OPERATIONAL", rating: 4.5, ratingCount: 120, priceLevel: 2,
        },
        {
          id: "p2", name: null, types: [], location: null, businessStatus: "FUTURE_OPENING",
          rating: null, ratingCount: null, priceLevel: null,
        },
        {
          id: "p3", name: null, types: [], location: null, businessStatus: null,
          rating: null, ratingCount: null, priceLevel: null,
        },
      ],
    });
  });

  it("{} -> []", async () => {
    const { fetch } = stub(() => json({}));
    expect(await searchText(REQ, { apiKey: KEY, fetch })).toEqual({ ok: true, value: [] });
  });

  it("parses the area", async () => {
    const viewport = { low: { latitude: 1, longitude: 2 }, high: { latitude: 3, longitude: 4 } };
    let { fetch } = stub(() => json({ places: [{ id: "a1", types: ["neighborhood"], viewport }] }));
    expect(await lookupArea(AREA, { apiKey: KEY, fetch })).toEqual({
      ok: true,
      value: { id: "a1", types: ["neighborhood"], viewport: { south: 1, west: 2, north: 3, east: 4 } },
    });
    ({ fetch } = stub(() => json({})));
    expect(await lookupArea(AREA, { apiKey: KEY, fetch })).toEqual({ ok: true, value: null });
    ({ fetch } = stub(() => json({ places: [{ id: "a1", viewport: { low: viewport.low } }] })));
    expect(await lookupArea(AREA, { apiKey: KEY, fetch })).toEqual({
      ok: true,
      value: { id: "a1", types: [], viewport: null },
    });
  });
});

describe("helpers", () => {
  it("parsePriceLevel", () => {
    expect(parsePriceLevel("PRICE_LEVEL_INEXPENSIVE")).toBe(1);
    expect(parsePriceLevel("PRICE_LEVEL_MODERATE")).toBe(2);
    expect(parsePriceLevel("PRICE_LEVEL_EXPENSIVE")).toBe(3);
    expect(parsePriceLevel("PRICE_LEVEL_VERY_EXPENSIVE")).toBe(4);
    for (const v of ["PRICE_LEVEL_FREE", "PRICE_LEVEL_UNSPECIFIED", "toString", 2, null, undefined]) {
      expect(parsePriceLevel(v)).toBeNull();
    }
  });
  it("failureForStatus", () => {
    expect(failureForStatus(429, "Quota exceeded")).toBe("quota");
    expect(failureForStatus(429, "")).toBe("rate_limit");
    expect(failureForStatus(401, "")).toBe("auth");
    expect(failureForStatus(403, "")).toBe("auth");
    expect(failureForStatus(500, "")).toBe("server_error");
    expect(failureForStatus(404, "")).toBe("http_error");
    expect(failureForStatus(400, "")).toBe("http_error");
  });
});

describe("AT41: never logs", () => {
  it("failures carry only ok and reason, no input text", async () => {
    const results = [];
    for (const make of [
      () => status(500, "ramen Koregaon"),
      () => status(200, "ramen not json"),
      () => Promise.reject(new Error("ramen Koregaon")),
    ]) {
      const { fetch } = stub(make);
      results.push(await searchText(REQ, { apiKey: KEY, fetch }), await lookupArea(AREA, { apiKey: KEY, fetch }));
    }
    for (const r of results) {
      expect(Object.keys(r).sort()).toEqual(["ok", "reason"]);
      const s = JSON.stringify(r);
      expect(s).not.toContain("ramen");
      expect(s).not.toContain("Koregaon");
      expect(s).not.toContain(KEY);
    }
    noLogs();
  });
});

describe("fixed log names", () => {
  it.each(["places_details_failed", "places_build_failed", "session_create_failed"] as const)("%s", (name) => {
    logEvent(name);
    expect(spies[2]).toHaveBeenCalledTimes(1);
    expect(spies[2]).toHaveBeenCalledWith(`[preferences] ${name}`);
  });
});
