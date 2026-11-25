import { describe, expect, it, vi } from "vitest";
import { timedFetch } from "./google";
import { loggingFetch, redactUrl, type PlacesCallRecord } from "./logging-fetch";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("loggingFetch", () => {
  it("logs the full request and response and leaves the body readable", async () => {
    const logs: PlacesCallRecord[] = [];
    const f = loggingFetch(async () => json({ places: [{ id: "a" }] }), (r) => logs.push(r));
    const res = await f("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: { "X-Goog-Api-Key": "secret", "X-Goog-FieldMask": "places.id" },
      body: '{"textQuery":"tacos"}',
    });
    expect(await res.json()).toEqual({ places: [{ id: "a" }] });
    await vi.waitFor(() => expect(logs).toHaveLength(1));
    expect(logs[0]).toMatchObject({ method: "POST", status: 200, requestBody: '{"textQuery":"tacos"}' });
    expect(logs[0].responseBody).toBe('{"places":[{"id":"a"}]}');
    expect(JSON.stringify(logs[0])).not.toContain("secret");
  });

  it("masks a key in the url and omits image bytes", async () => {
    const logs: PlacesCallRecord[] = [];
    const f = loggingFetch(
      async () => new Response(new Uint8Array([1, 2]), { headers: { "content-type": "image/jpeg" } }),
      (r) => logs.push(r),
    );
    await f("https://x.test/photo?maxWidthPx=400&key=abc123");
    expect(logs[0].url).toBe("https://x.test/photo?maxWidthPx=400&key=REDACTED");
    expect(logs[0].responseBody).toBe("[binary body omitted]");
  });

  it("logs failures and rethrows", async () => {
    const logs: PlacesCallRecord[] = [];
    const f = loggingFetch(async () => { throw new TypeError("boom"); }, (r) => logs.push(r));
    await expect(f("https://x.test/")).rejects.toThrow("boom");
    expect(logs[0]).toMatchObject({ status: null, error: "TypeError" });
  });

  it("never lets a logger failure change the result", async () => {
    const f = loggingFetch(async () => json({}), () => { throw new Error("log down"); });
    expect((await f("https://x.test/")).status).toBe(200);
  });

  it("redactUrl leaves urls without a key alone", () => {
    expect(redactUrl("https://x.test/a?b=1")).toBe("https://x.test/a?b=1");
  });

  it("returns the response before its body finishes, so a slow body keeps the caller's own timing", async () => {
    const logs: PlacesCallRecord[] = [];
    const slow = async () => {
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          setTimeout(() => {
            c.enqueue(new TextEncoder().encode("{}"));
            c.close();
          }, 100);
        },
      });
      return new Response(body, { headers: { "content-type": "application/json" } });
    };
    const f = loggingFetch(slow as typeof fetch, (r) => logs.push(r));
    const out = await timedFetch("https://x.test/", {}, 5000, f);
    expect(out.ok).toBe(true);
    expect(logs).toHaveLength(0);
    await vi.waitFor(() => expect(logs[0]?.responseBody).toBe("{}"));
  });

  it("treats a missing content type as binary and never reads the body", async () => {
    const logs: PlacesCallRecord[] = [];
    const never = new ReadableStream<Uint8Array>({ start() {} });
    const f = loggingFetch(async () => new Response(never), (r) => logs.push(r));
    await f("https://x.test/");
    expect(logs[0].responseBody).toBe("[binary body omitted]");
  });
});
