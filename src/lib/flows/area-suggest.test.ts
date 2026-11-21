import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RawPrediction } from "@/lib/core/area-suggest";
import { logEvent, type LogEvent, type PlacesFailure } from "@/lib/core/log-event";
import { handleAreaSuggest } from "./area-suggest";

const enc = encodeURIComponent;
let warn: ReturnType<typeof vi.spyOn>;
let error: ReturnType<typeof vi.spyOn>;
let logSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  error = vi.spyOn(console, "error").mockImplementation(() => {});
  logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  const all = [...warn.mock.calls, ...error.mock.calls, ...logSpy.mock.calls].flat().map(String);
  for (const line of all) {
    expect(line).toMatch(/^\[preferences\] [a-z_:]+$/);
    expect(line).not.toMatch(/Kore|ChIJ|Pune|Error/);
  }
  vi.restoreAllMocks();
});

const nb = (id: string, main: string, secondary: string | null = "Pune, India"): RawPrediction => ({
  placeId: id, types: ["neighborhood", "political"], main, secondary,
});
const shop: RawPrediction = { placeId: "ChIJshop", types: ["restaurant", "establishment"], main: "Korean Cafe", secondary: "Pune" };
type R = { ok: true; value: RawPrediction[] } | { ok: false; reason: PlacesFailure };

function setup(result: R | (() => Promise<R>) = { ok: true, value: [] }) {
  const autocomplete = vi.fn(typeof result === "function" ? result : async () => result);
  const log = vi.fn<(e: LogEvent) => void>(logEvent);
  return { autocomplete, log, deps: { autocomplete, log } };
}

describe("handleAreaSuggest", () => {
  it("AT25: valid text → filtered suggestions", async () => {
    const d = setup({ ok: true, value: [nb("ChIJa", "Koregaon Park"), shop, nb("ChIJb", "Kothrud", null)] });
    const r = await handleAreaSuggest(d.deps, enc("Kore"));
    expect(r).toEqual({
      suggestions: [
        { main: "Koregaon Park", secondary: "Pune, India", placeId: "ChIJa" },
        { main: "Kothrud", secondary: null, placeId: "ChIJb" },
      ],
    });
    expect("unavailable" in r).toBe(false);
    expect(d.autocomplete).toHaveBeenCalledTimes(1);
    expect(d.autocomplete).toHaveBeenCalledWith("Kore");
    expect(d.log).not.toHaveBeenCalled();
  });

  it("trims before sending", async () => {
    const d = setup();
    await handleAreaSuggest(d.deps, enc("  Kore "));
    expect(d.autocomplete).toHaveBeenCalledWith("Kore");
  });

  it("non-Latin text round-trips", async () => {
    for (const t of ["Kraków", "東京都"]) {
      const d = setup();
      await handleAreaSuggest(d.deps, enc(t));
      expect(d.autocomplete).toHaveBeenCalledWith(t);
    }
  });

  it("AT4/AT25: refused text → empty, no Google call", async () => {
    for (const t of ["Ko", "a@b.com", "www.pune", "http x", "call 9876543", "Pu\u0000ne", "a".repeat(61)]) {
      const d = setup();
      expect(await handleAreaSuggest(d.deps, enc(t))).toEqual({ suggestions: [] });
      expect(d.autocomplete).not.toHaveBeenCalled();
      expect(d.log).not.toHaveBeenCalled();
    }
  });

  it("missing, oversized or malformed header → empty, no call", async () => {
    for (const h of [null, "x".repeat(1001), "%E0%A4%A"]) {
      const d = setup();
      expect(await handleAreaSuggest(d.deps, h)).toEqual({ suggestions: [] });
      expect(d.autocomplete).not.toHaveBeenCalled();
      expect(d.log).not.toHaveBeenCalled();
    }
  });

  it("AT6: at most 5, three keys each", async () => {
    const value = Array.from({ length: 9 }, (_, i) => nb(`ChIJ${i}`, `Area ${i}`));
    const r = await handleAreaSuggest(setup({ ok: true, value }).deps, enc("Area"));
    expect(r.suggestions).toHaveLength(5);
    for (const s of r.suggestions) expect(Object.keys(s).sort()).toEqual(["main", "placeId", "secondary"]);
  });

  it("AT16: no key → unavailable", async () => {
    const d = setup({ ok: false, reason: "no_key" });
    expect(await handleAreaSuggest(d.deps, enc("Kore"))).toEqual({ suggestions: [], unavailable: true });
    expect(d.log).toHaveBeenCalledTimes(1);
    expect(d.log).toHaveBeenCalledWith("places_fallback:no_key");
  });

  it("AT17/AT27: each failure → unavailable", async () => {
    const reasons: PlacesFailure[] = ["quota", "rate_limit", "auth", "server_error", "http_error", "timeout", "network", "invalid_response"];
    for (const reason of reasons) {
      const d = setup({ ok: false, reason });
      expect(await handleAreaSuggest(d.deps, enc("Kore"))).toEqual({ suggestions: [], unavailable: true });
      expect(d.log).toHaveBeenCalledTimes(1);
      expect(d.log).toHaveBeenCalledWith("area_suggest_failed");
    }
  });

  it("a throwing autocomplete → unavailable, area_suggest_failed, no rejection", async () => {
    const d = setup(async () => { throw new Error("Kore boom"); });
    expect(await handleAreaSuggest(d.deps, enc("Kore"))).toEqual({ suggestions: [], unavailable: true });
    expect(d.log).toHaveBeenCalledTimes(1);
    expect(d.log).toHaveBeenCalledWith("area_suggest_failed");
  });

  it("AT9: no caching across requests", async () => {
    const d = setup();
    await handleAreaSuggest(d.deps, enc("Kore"));
    await handleAreaSuggest(d.deps, enc("Kore"));
    expect(d.autocomplete).toHaveBeenCalledTimes(2);
  });

  it("AT9: Google returns only precise types → empty, not unavailable", async () => {
    const d = setup({ ok: true, value: [shop] });
    expect(await handleAreaSuggest(d.deps, enc("Kore"))).toEqual({ suggestions: [] });
    expect(d.log).not.toHaveBeenCalled();
  });
});
