import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DETAILS_FIELD_MASK,
  DETAILS_HOURS_FIELD_MASK,
  avatarUrlAtSize,
  fetchAvatar,
  fetchPhotoMedia,
  getPlaceDetails,
} from "./details";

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
const image = (type = "image/jpeg", bytes = 10, headers: Record<string, string> = {}) =>
  new Response(new Uint8Array(bytes), { status: 200, headers: { "content-type": type, ...headers } });

const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
  vi.spyOn(console, m).mockImplementation(() => {}),
);
afterEach(() => {
  vi.useRealTimers();
  spies.forEach((s) => s.mockClear());
});

const PHOTO = "places/ChIJabc/photos/ph1";
const HOP1_URL = "https://places.googleapis.com/v1/places/ChIJabc/photos/ph1/media?maxWidthPx=800&skipHttpRedirect=true";
const LH3 = "https://lh3.googleusercontent.com/place-photos/abc=s800";
const hop1 = (photoUri: unknown) => json({ name: "places/ChIJabc/photos/ph1/media", photoUri });
/** hop 1 answers `first`, hop 2 answers `second`. */
const twoHop = (first: Response, second: () => Response | Promise<Response>) =>
  stub((_c, n) => (n === 1 ? first : second()));
const noHeaders = (init: RequestInit) =>
  expect(init.headers === undefined || Object.keys(init.headers as object).length === 0).toBe(true);

describe("no key", () => {
  const runs: Record<string, (o: { apiKey: string | undefined; fetch: typeof fetch }) => Promise<unknown>> = {
    getPlaceDetails: (o) => getPlaceDetails("ChIJabc", o),
    fetchPhotoMedia: (o) => fetchPhotoMedia(PHOTO, 800, o),
    fetchAvatar: (o) => fetchAvatar("https://lh3.googleusercontent.com/a=s64", 64, o),
  };
  for (const [name, run] of Object.entries(runs)) {
    for (const apiKey of [undefined, ""]) {
      it(`AT6: ${name} with key ${JSON.stringify(apiKey)} -> no_key, zero calls`, async () => {
        const { fetch, calls } = stub(() => json({}));
        expect(await run({ apiKey, fetch })).toEqual({ ok: false, reason: "no_key" });
        expect(calls).toHaveLength(0);
      });
    }
  }
});

describe("requests", () => {
  it("AT21: details request", async () => {
    const { fetch, calls } = stub(() => json({ id: "ChIJabc" }));
    await getPlaceDetails("ChIJabc", { apiKey: KEY, fetch });
    expect(calls).toHaveLength(1);
    const { url, init } = calls[0];
    expect(url).toBe("https://places.googleapis.com/v1/places/ChIJabc?languageCode=en");
    expect(init.method).toBe("GET");
    expect(init.headers).toEqual({ "X-Goog-Api-Key": KEY, "X-Goog-FieldMask": DETAILS_FIELD_MASK });
    expect(init.redirect).toBe("error");
    expect(init.body).toBeUndefined();
    expect(init.cache).toBe("no-store");
    const serialized = JSON.stringify(init).toLowerCase();
    for (const k of ["cookie", "user-agent", "referer"]) expect(serialized).not.toContain(k);
  });

  it("AT21: photo request, key stays on places.googleapis.com", async () => {
    const { fetch, calls } = twoHop(hop1(LH3), () => image());
    const r = await fetchPhotoMedia(PHOTO, 800, { apiKey: KEY, fetch });
    expect(r).toMatchObject({ ok: true, contentType: "image/jpeg" });
    expect(calls).toHaveLength(2);
    expect(calls[0].url).toBe(HOP1_URL);
    expect(calls[0].init.method).toBe("GET");
    expect(calls[0].init.headers).toEqual({ "X-Goog-Api-Key": KEY });
    expect(calls[0].init.redirect).toBe("error");
    expect(calls[1].url).toBe(LH3);
    noHeaders(calls[1].init);
    expect(calls[1].init.redirect).toBe("error");
    expect(JSON.stringify(calls[1])).not.toContain(KEY);
  });

  it("protocol-relative photoUri is fetched over https", async () => {
    const { fetch, calls } = twoHop(hop1("//lh4.googleusercontent.com/p/x"), () => image());
    await fetchPhotoMedia(PHOTO, 800, { apiKey: KEY, fetch });
    expect(calls[1].url).toBe("https://lh4.googleusercontent.com/p/x");
  });

  it("AT21: avatar request has no key", async () => {
    const { fetch, calls } = stub(() => image("image/png"));
    const r = await fetchAvatar("https://lh3.googleusercontent.com/a-/xyz=s128-c", 64, { apiKey: KEY, fetch });
    expect(r.ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://lh3.googleusercontent.com/a-/xyz=s64-c");
    noHeaders(calls[0].init);
    expect(calls[0].init.redirect).toBe("error");
    expect(JSON.stringify(calls[0])).not.toContain(KEY);
  });
});

describe("photo hop 1 refusals", () => {
  const bad: unknown[] = [
    "https://evil.com/x.jpg",
    "http://lh3.googleusercontent.com/x",
    "https://lh3.googleusercontent.com.evil.com/x",
    "https://places.googleapis.com/x",
    undefined,
    42,
    `https://lh3.googleusercontent.com/${"a".repeat(1001)}`,
  ];
  for (const photoUri of bad) {
    it(`photoUri ${String(photoUri).slice(0, 50)} -> invalid_response, no hop 2`, async () => {
      const { fetch, calls } = stub(() => hop1(photoUri));
      expect(await fetchPhotoMedia(PHOTO, 800, { apiKey: KEY, fetch })).toEqual({ ok: false, reason: "invalid_response" });
      expect(calls).toHaveLength(1);
    });
  }

  it("non-JSON body -> invalid_response", async () => {
    const { fetch, calls } = stub(() => new Response("not json", { status: 200 }));
    expect(await fetchPhotoMedia(PHOTO, 800, { apiKey: KEY, fetch })).toEqual({ ok: false, reason: "invalid_response" });
    expect(calls).toHaveLength(1);
  });

  it("image bytes at hop 1 -> invalid_response", async () => {
    const { fetch, calls } = stub(() => image());
    expect(await fetchPhotoMedia(PHOTO, 800, { apiKey: KEY, fetch })).toEqual({ ok: false, reason: "invalid_response" });
    expect(calls).toHaveLength(1);
  });

  for (const [code, reason] of [[403, "quota"], [400, "http_error"], [500, "server_error"]] as const) {
    it(`hop 1 ${code} -> ${reason}`, async () => {
      const { fetch, calls } = stub(() => status(code));
      expect(await fetchPhotoMedia(PHOTO, 800, { apiKey: KEY, fetch })).toEqual({ ok: false, reason });
      expect(calls).toHaveLength(1);
    });
  }

  it("hop 1 timeout -> timeout", async () => {
    vi.useFakeTimers();
    const { fetch, calls } = stub((c) => new Promise<Response>((_, rej) => {
      c.init.signal!.addEventListener("abort", () => rej(new Error("aborted")));
    }));
    const p = fetchPhotoMedia(PHOTO, 800, { apiKey: KEY, fetch });
    await vi.advanceTimersByTimeAsync(3001);
    expect(await p).toEqual({ ok: false, reason: "timeout" });
    expect(calls).toHaveLength(1);
  });
});

describe("photo hop 2 failures", () => {
  it("rejects (redirect) -> network", async () => {
    const { fetch, calls } = stub((_c, n) => {
      if (n === 1) return hop1(LH3);
      throw new TypeError("redirect");
    });
    expect(await fetchPhotoMedia(PHOTO, 800, { apiKey: KEY, fetch })).toEqual({ ok: false, reason: "network" });
    expect(calls).toHaveLength(2);
  });

  for (const [code, reason] of [[403, "auth"], [404, "http_error"]] as const) {
    it(`hop 2 ${code} -> ${reason}`, async () => {
      const { fetch, calls } = twoHop(hop1(LH3), () => status(code));
      expect(await fetchPhotoMedia(PHOTO, 800, { apiKey: KEY, fetch })).toEqual({ ok: false, reason });
      expect(calls).toHaveLength(2);
    });
  }

  it("hop 2 timeout past 4 s -> timeout", async () => {
    vi.useFakeTimers();
    const { fetch, calls } = stub((c, n) => {
      if (n === 1) return hop1(LH3);
      return new Promise<Response>((_, rej) => {
        c.init.signal!.addEventListener("abort", () => rej(new Error("aborted")));
      });
    });
    const p = fetchPhotoMedia(PHOTO, 800, { apiKey: KEY, fetch });
    await vi.advanceTimersByTimeAsync(3999);
    await vi.advanceTimersByTimeAsync(4001);
    expect(await p).toEqual({ ok: false, reason: "timeout" });
    expect(calls).toHaveLength(2);
  });
});

describe("inputs validated before fetch", () => {
  const cases: [string, (o: { apiKey: string; fetch: typeof fetch }) => Promise<unknown>][] = [
    ...["a b", ""].map((id): [string, (o: { apiKey: string; fetch: typeof fetch }) => Promise<unknown>] => [
      `details ${JSON.stringify(id)}`,
      (o) => getPlaceDetails(id, o),
    ]),
    ...["../secret", "places/x/photos/y/media", `places/${"a".repeat(1000)}/photos/y`].map(
      (n): [string, (o: { apiKey: string; fetch: typeof fetch }) => Promise<unknown>] => [
        `photo ${n.slice(0, 30)}`,
        (o) => fetchPhotoMedia(n, 800, o),
      ],
    ),
    ["photo width 0", (o) => fetchPhotoMedia(PHOTO, 0, o)],
    ["photo width 5000", (o) => fetchPhotoMedia(PHOTO, 5000, o)],
    ...[
      "https://evil.com/a.png",
      "http://lh3.googleusercontent.com/a",
      "https://lh3.googleusercontent.com.evil.com/a",
      "not a url",
    ].map((u): [string, (o: { apiKey: string; fetch: typeof fetch }) => Promise<unknown>] => [
      `avatar ${u}`,
      (o) => fetchAvatar(u, 64, o),
    ]),
  ];
  for (const [name, run] of cases) {
    it(`${name} -> invalid_response, zero calls`, async () => {
      const { fetch, calls } = stub(() => json({}));
      expect(await run({ apiKey: KEY, fetch })).toEqual({ ok: false, reason: "invalid_response" });
      expect(calls).toHaveLength(0);
    });
  }

  it("a 1000-char photo name is fetched", async () => {
    const name = `places/${"a".repeat(1000 - "places//photos/y".length)}/photos/y`;
    expect(name).toHaveLength(1000);
    const { fetch, calls } = stub(() => json({}));
    await fetchPhotoMedia(name, 800, { apiKey: KEY, fetch });
    expect(calls).toHaveLength(1);
  });
});

describe("details failure mapping", () => {
  const cases: [string, () => Response, string][] = [
    ["429 quota", () => status(429, "Quota exceeded for quota metric"), "quota"],
    ["403", () => status(403), "auth"],
    ["404", () => status(404), "http_error"],
    ["500", () => status(500), "server_error"],
    ["not json", () => new Response("not json", { status: 200 }), "invalid_response"],
    ["json array", () => json([1]), "invalid_response"],
  ];
  for (const [name, make, reason] of cases) {
    it(`AT55: ${name} -> ${reason}`, async () => {
      const { fetch, calls } = stub(make);
      expect(await getPlaceDetails("ChIJabc", { apiKey: KEY, fetch })).toEqual({ ok: false, reason });
      expect(calls).toHaveLength(1);
    });
  }

  it("AT55: rejecting fetch -> network", async () => {
    const { fetch, calls } = stub(() => {
      throw new TypeError("boom");
    });
    expect(await getPlaceDetails("ChIJabc", { apiKey: KEY, fetch })).toEqual({ ok: false, reason: "network" });
    expect(calls).toHaveLength(1);
  });

  it("AT55: timeout past 3 s -> timeout", async () => {
    vi.useFakeTimers();
    const { fetch, calls } = stub((c) => new Promise<Response>((_, rej) => {
      c.init.signal!.addEventListener("abort", () => rej(new Error("aborted")));
    }));
    const p = getPlaceDetails("ChIJabc", { apiKey: KEY, fetch });
    await vi.advanceTimersByTimeAsync(3001);
    expect(await p).toEqual({ ok: false, reason: "timeout" });
    expect(calls).toHaveLength(1);
  });
});

describe("parses details", () => {
  const o = (body: unknown) => ({ apiKey: KEY, fetch: stub(() => json(body)).fetch });

  it("full fixture", async () => {
    const r = await getPlaceDetails("ChIJabc", o({
      id: "ChIJabc",
      displayName: { text: "Ramen Bar", languageCode: "en" },
      addressComponents: [
        { longText: "Pune", types: ["locality", "political"] },
        { longText: "Koregaon Park", types: ["neighborhood", "political"] },
      ],
      rating: 4.5,
      userRatingCount: 120,
      priceLevel: "PRICE_LEVEL_EXPENSIVE",
      priceRange: { startPrice: { currencyCode: "GBP", units: "20" }, endPrice: { currencyCode: "USD" } },
      photos: [
        {
          name: "places/ChIJabc/photos/ph1",
          googleMapsUri: "https://maps.google.com/?cid=1",
          authorAttributions: [
            { displayName: "Sam", uri: "//maps.google.com/maps/contrib/1", photoUri: "//lh3.googleusercontent.com/a-/x=s100" },
          ],
        },
      ],
    }));
    expect(r).toEqual({
      ok: true,
      value: {
        id: "ChIJabc",
        name: "Ramen Bar",
        shortArea: "Koregaon Park",
        rating: 4.5,
        ratingCount: 120,
        priceLevel: 3,
        priceCurrency: "GBP",
        photo: {
          name: "places/ChIJabc/photos/ph1",
          authorName: "Sam",
          authorUri: "//maps.google.com/maps/contrib/1",
          authorPhotoUri: "//lh3.googleusercontent.com/a-/x=s100",
          googleMapsUri: "https://maps.google.com/?cid=1",
        },
      },
    });
  });

  it("only id -> everything else null", async () => {
    expect(await getPlaceDetails("ChIJabc", o({ id: "ChIJabc" }))).toEqual({
      ok: true,
      value: {
        id: "ChIJabc", name: null, shortArea: null, rating: null, ratingCount: null,
        priceLevel: null, priceCurrency: null, photo: null,
      },
    });
  });

  it("shortArea falls back through the list", async () => {
    const r = await getPlaceDetails("ChIJabc", o({
      addressComponents: [
        { longText: "Pune", types: ["locality"] },
        { longText: "Sub", types: ["sublocality"] },
        { longText: "Sub1", types: ["sublocality_level_1"] },
      ],
    }));
    expect(r).toMatchObject({ ok: true, value: { shortArea: "Sub1" } });
  });

  it("priceRange with only endPrice -> priceCurrency null", async () => {
    const r = await getPlaceDetails("ChIJabc", o({ priceRange: { endPrice: { currencyCode: "USD" } } }));
    expect(r).toMatchObject({ ok: true, value: { priceCurrency: null } });
  });

  it("photos[0] without name -> photo null", async () => {
    const r = await getPlaceDetails("ChIJabc", o({ photos: [{ googleMapsUri: "x" }] }));
    expect(r).toMatchObject({ ok: true, value: { photo: null } });
  });
});

describe("media checks", () => {
  const photo = (res: () => Response) =>
    fetchPhotoMedia(PHOTO, 800, { apiKey: KEY, fetch: twoHop(hop1(LH3), res).fetch });
  const avatar = (res: () => Response) =>
    fetchAvatar("https://lh3.googleusercontent.com/a=s64", 64, { apiKey: KEY, fetch: stub(res).fetch });

  it("AT34: photo 200 image/jpeg -> ok with bytes", async () => {
    const r = await photo(() => image("image/jpeg", 10));
    expect(r.ok && r.contentType).toBe("image/jpeg");
    expect(r.ok && r.body.byteLength).toBe(10);
  });
  it("AT35: text/html -> invalid_response", async () => {
    expect(await photo(() => image("text/html"))).toEqual({ ok: false, reason: "invalid_response" });
  });
  it("AT35: content-length over cap -> invalid_response", async () => {
    expect(await photo(() => image("image/jpeg", 10, { "content-length": "6000000" }))).toEqual({
      ok: false,
      reason: "invalid_response",
    });
  });
  it("AT35: 6 MB body without content-length -> invalid_response", async () => {
    expect(await photo(() => image("image/jpeg", 6_000_000))).toEqual({ ok: false, reason: "invalid_response" });
  });
  it("avatar image/png -> ok", async () => {
    expect((await avatar(() => image("image/png"))).ok).toBe(true);
  });
  it("avatar 2 MB -> invalid_response", async () => {
    expect(await avatar(() => image("image/png", 2_000_000))).toEqual({ ok: false, reason: "invalid_response" });
  });
});

describe("avatarUrlAtSize", () => {
  const cases: [string, string][] = [
    ["https://h/x=s128-c", "https://h/x=s64-c"],
    ["https://h/x=s128", "https://h/x=s64"],
    ["https://h/AD_cFT-b=s100-p-k-no-mo", "https://h/AD_cFT-b=s64-p-k-no-mo"],
    ["https://h/x", "https://h/x"],
    ["https://h/x=w200-h200", "https://h/x=w200-h200"],
  ];
  for (const [input, out] of cases) it(`${input} -> ${out}`, () => expect(avatarUrlAtSize(input, 64)).toBe(out));
});

describe("AT41: never logs", () => {
  it("failure values carry only ok and reason, and no console output", async () => {
    const SECRET_URL = "https://evil.com/leak";
    const results = [
      await getPlaceDetails("ChIJabc", { apiKey: KEY, fetch: stub(() => status(500, "body-secret")).fetch }),
      await fetchPhotoMedia(PHOTO, 800, { apiKey: KEY, fetch: stub(() => hop1(SECRET_URL)).fetch }),
      await fetchPhotoMedia(PHOTO, 800, { apiKey: KEY, fetch: twoHop(hop1(LH3), () => status(404, "nope")).fetch }),
      await fetchAvatar("https://lh3.googleusercontent.com/a=s64", 64, { apiKey: KEY, fetch: stub(() => status(404)).fetch }),
    ];
    for (const r of results) {
      expect(Object.keys(r).sort()).toEqual(["ok", "reason"]);
      const s = JSON.stringify(r);
      for (const leak of ["ChIJabc", "ph1", "googleusercontent", "evil.com", "secret", KEY]) {
        expect(s).not.toContain(leak);
      }
    }
    spies.forEach((s) => expect(s).not.toHaveBeenCalled());
  });
});

describe("hours fields", () => {
  const o = (fetch: typeof globalThis.fetch) => ({ apiKey: KEY, fetch });
  const regular = { periods: [{ open: { day: 5, hour: 17, minute: 0 }, close: { day: 6, hour: 2, minute: 0 } }] };

  it("AT21: hours mask", async () => {
    expect(DETAILS_HOURS_FIELD_MASK).toBe(
      "id,displayName,addressComponents,rating,userRatingCount,priceLevel,priceRange,photos,currentOpeningHours,regularOpeningHours",
    );
    const { fetch, calls } = stub(() => json({ id: "ChIJabc" }));
    await getPlaceDetails("ChIJabc", o(fetch), { hours: true });
    expect(calls).toHaveLength(1);
    const { url, init } = calls[0];
    expect(url).toBe("https://places.googleapis.com/v1/places/ChIJabc?languageCode=en");
    expect(init.method).toBe("GET");
    expect(init.headers).toEqual({ "X-Goog-Api-Key": KEY, "X-Goog-FieldMask": DETAILS_HOURS_FIELD_MASK });
    expect(init.redirect).toBe("error");
    expect(init.body).toBeUndefined();
    expect(init.cache).toBe("no-store");
    const serialized = JSON.stringify(init).toLowerCase();
    for (const k of ["2026", "day", "session"]) expect(serialized).not.toContain(k);
  });

  it("AT20a: default mask unchanged", async () => {
    expect(DETAILS_FIELD_MASK).toBe("id,displayName,addressComponents,rating,userRatingCount,priceLevel,priceRange,photos");
    for (const args of [[], [{ hours: false }]] as const) {
      const { fetch, calls } = stub(() => json({ id: "ChIJabc" }));
      await getPlaceDetails("ChIJabc", o(fetch), ...(args as [] | [{ hours: boolean }]));
      expect((calls[0].init.headers as Record<string, string>)["X-Goog-FieldMask"]).toBe(DETAILS_FIELD_MASK);
    }
  });

  it("hours parsed when asked", async () => {
    const { fetch } = stub(() => json({ id: "ChIJabc", regularOpeningHours: regular }));
    const r = await getPlaceDetails("ChIJabc", o(fetch), { hours: true });
    if (!r.ok) throw new Error();
    expect(r.value.hours).toEqual({
      current: null,
      regular: {
        periods: [
          {
            open: { date: null, day: 5, minute: 1020, truncated: false },
            close: { date: null, day: 6, minute: 120, truncated: false },
          },
        ],
      },
    });
  });

  it("AT19: no hours in the response", async () => {
    const a = stub(() => json({ id: "ChIJabc", displayName: { text: "X" } }));
    const r = await getPlaceDetails("ChIJabc", o(a.fetch), { hours: true });
    if (!r.ok) throw new Error();
    expect(r.value.hours).toEqual({ current: null, regular: null });
    const b = stub(() => json({ id: "ChIJabc", displayName: { text: "X" }, regularOpeningHours: { periods: "x" } }));
    const r2 = await getPlaceDetails("ChIJabc", o(b.fetch), { hours: true });
    if (!r2.ok) throw new Error();
    expect(r2.value.hours?.regular).toBeNull();
    expect(r2.value.name).toBe("X");
  });

  it("hours not asked = not read", async () => {
    const { fetch } = stub(() => json({ id: "ChIJabc", regularOpeningHours: regular }));
    const r = await getPlaceDetails("ChIJabc", o(fetch));
    if (!r.ok) throw new Error();
    expect("hours" in r.value).toBe(false);
  });

  it("no logging", () => {
    for (const s of spies) expect(s).not.toHaveBeenCalled();
  });
});
