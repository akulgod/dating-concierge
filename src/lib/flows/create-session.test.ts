import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logEvent, type LogEvent } from "@/lib/core/log-event";
import type { Bounds } from "@/lib/core/places";
import {
  handleCreateSession,
  type CreateSessionDeps,
  type StoredArea,
} from "./create-session";

const B: Bounds = { south: 18.5, west: 73.8, north: 18.6, east: 73.9 };
const NOW = new Date("2026-11-16T12:00:00Z");
const DAY = 86_400_000;
const okArea = {
  ok: true as const,
  value: { id: "ChIJkp", types: ["sublocality_level_1", "sublocality", "political"], viewport: B },
};
const areaWith = (types: string[]) => ({ ok: true as const, value: { id: "ChIJkp", types, viewport: B } });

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
    expect(line).not.toMatch(/Koregaon|ChIJ|Error/);
    expect(line).toMatch(/^\[preferences\] [a-z_:]+$/);
  }
  vi.restoreAllMocks();
});

function setup(over: Partial<CreateSessionDeps> = {}) {
  const deps = {
    resolveArea: vi.fn(async () => okArea as Awaited<ReturnType<CreateSessionDeps["resolveArea"]>>),
    resolveAreaById: vi.fn(
      async () => ({ ok: false as const, reason: "no_key" as const }) as Awaited<ReturnType<CreateSessionDeps["resolveAreaById"]>>,
    ),
    loadResultsSession: vi.fn(async () => ({ sessionId: "old" }) as { sessionId: string } | null),
    getAreaForCopy: vi.fn(async () => null as StoredArea | null),
    now: () => NOW,
    generateCode: vi.fn(() => "AbcdEfgh1234"),
    insertSession: vi.fn(async () => ({ id: "s1" }) as { id: string } | "code_taken"),
    insertCreator: vi.fn(async () => {}),
    deleteSession: vi.fn(async () => {}),
    newToken: () => ({ token: "tok", tokenHash: "hash" }),
    log: vi.fn<(e: LogEvent) => void>(logEvent),
    ...over,
  };
  return deps as typeof deps & { log: ReturnType<typeof vi.fn<(e: LogEvent) => void>> };
}
const run = (deps: CreateSessionDeps, area: unknown, fromCode?: unknown) =>
  handleCreateSession(deps, { area, fromCode });
const loggedEvents = (d: { log: unknown }) => (d.log as { mock: { calls: unknown[][] } }).mock.calls.map((c) => c[0]);

describe("typed area", () => {
  it("AT1: empty", async () => {
    for (const v of ["", "   ", null]) {
      const d = setup();
      expect(await run(d, v)).toEqual({ ok: false, error: "area_empty" });
      expect(d.resolveArea).not.toHaveBeenCalled();
      expect(d.insertSession).not.toHaveBeenCalled();
    }
  });

  it("AT2: a non-string area field (e.g. a File) is invalid, checked by Zod", async () => {
    for (const v of [new Blob(["Pune"]), 42, { area: "Pune" }, "x".repeat(501)]) {
      const d = setup();
      expect(await handleCreateSession(d, { area: v, fromCode: null })).toEqual({ ok: false, error: "area_invalid" });
      expect(d.resolveArea).not.toHaveBeenCalled();
    }
  });

  it("AT2: invalid", async () => {
    for (const v of ["x".repeat(61), "P", "a@b.com", "http://x", "www.x.in", "call 9876543210", "Pu\u0000ne"]) {
      const d = setup();
      expect(await run(d, v)).toEqual({ ok: false, error: "area_invalid" });
      expect(d.resolveArea).not.toHaveBeenCalled();
      expect(d.insertSession).not.toHaveBeenCalled();
    }
    for (const v of ["x".repeat(60), "Go"]) {
      const d = setup();
      await run(d, v);
      expect(d.resolveArea).toHaveBeenCalledTimes(1);
      expect(d.resolveArea).toHaveBeenCalledWith(v);
    }
  });

  it("AT3: resolved", async () => {
    const d = setup();
    const out = await run(d, "  Koregaon Park, Pune ");
    expect(out).toEqual({ ok: true, sessionId: "s1", code: "AbcdEfgh1234", token: "tok" });
    expect(d.insertSession).toHaveBeenCalledWith({
      code: "AbcdEfgh1234",
      area: { text: "Koregaon Park, Pune", placeId: "ChIJkp", bounds: B, boundsAt: NOW },
    });
    expect(d.insertCreator).toHaveBeenCalledWith("s1", "hash");
    expect(d.log).not.toHaveBeenCalled();
  });

  it("AT4: too precise", async () => {
    for (const types of [["street_address"], ["route"], ["premise"], ["establishment", "point_of_interest"], ["postal_code"]]) {
      const d = setup({ resolveArea: vi.fn(async () => areaWith(types)) });
      expect(await run(d, "Somewhere")).toEqual({ ok: false, error: "area_too_precise" });
      expect(d.insertSession).not.toHaveBeenCalled();
      expect(loggedEvents(d)).toEqual(["area_too_precise"]);
    }
  });

  it("AT5: not found", async () => {
    const d = setup({ resolveArea: vi.fn(async () => ({ ok: true as const, value: null })) });
    expect(await run(d, "Nowhere")).toEqual({ ok: false, error: "area_not_found" });
    expect(d.insertSession).not.toHaveBeenCalled();
    expect(loggedEvents(d)).toEqual(["area_unresolved"]);
  });

  it("AT6: lookup failed creates a session with no area", async () => {
    for (const reason of ["timeout", "quota", "auth", "server_error", "invalid_response"] as const) {
      const d = setup({ resolveArea: vi.fn(async () => ({ ok: false as const, reason })) });
      expect((await run(d, "Pune")).ok).toBe(true);
      expect(d.insertSession).toHaveBeenCalledWith({ code: "AbcdEfgh1234", area: null });
      expect(loggedEvents(d)).toEqual(["area_lookup_failed"]);
      expect(d.resolveArea).toHaveBeenCalledTimes(1);
    }
    const d = setup({ resolveArea: vi.fn(async () => ({ ok: false as const, reason: "no_key" as const })) });
    expect((await run(d, "Pune")).ok).toBe(true);
    expect(d.insertSession).toHaveBeenCalledWith({ code: "AbcdEfgh1234", area: null });
    expect(loggedEvents(d)).toEqual(["places_fallback:no_key"]);
    expect(d.resolveArea).toHaveBeenCalledTimes(1);
  });
});

describe("Swipe again", () => {
  const stored = (boundsAt: Date | null, bounds: Bounds | null = B): StoredArea => ({
    text: "Koregaon Park, Pune",
    placeId: "ChIJold",
    bounds,
    boundsAt,
  });

  it("AT40: copies a fresh area", async () => {
    const at = new Date(NOW.getTime() - 2 * DAY);
    const d = setup({ getAreaForCopy: vi.fn(async () => stored(at)) });
    expect((await run(d, "Other", "AbcdEfgh12")).ok).toBe(true);
    expect(d.insertSession).toHaveBeenCalledWith({
      code: "AbcdEfgh1234",
      area: { text: "Koregaon Park, Pune", placeId: "ChIJold", bounds: B, boundsAt: at },
    });
    expect(d.resolveArea).not.toHaveBeenCalled();
    expect(d.getAreaForCopy).toHaveBeenCalledWith("old");
  });

  it("AT57: exactly 20 days is copied", async () => {
    const at = new Date(NOW.getTime() - 20 * DAY);
    const d = setup({ getAreaForCopy: vi.fn(async () => stored(at)) });
    await run(d, null, "AbcdEfgh12");
    expect(d.insertSession).toHaveBeenCalledWith({
      code: "AbcdEfgh1234",
      area: { text: "Koregaon Park, Pune", placeId: "ChIJold", bounds: B, boundsAt: at },
    });
    expect(d.resolveArea).not.toHaveBeenCalled();
  });

  it("AT57: 20 days and 1 minute re-looks-up once", async () => {
    const d = setup({ getAreaForCopy: vi.fn(async () => stored(new Date(NOW.getTime() - 20 * DAY - 60_000))) });
    await run(d, null, "AbcdEfgh12");
    expect(d.resolveArea).toHaveBeenCalledTimes(1);
    expect(d.resolveArea).toHaveBeenCalledWith("Koregaon Park, Pune");
    expect(d.insertSession).toHaveBeenCalledWith({
      code: "AbcdEfgh1234",
      area: { text: "Koregaon Park, Pune", placeId: "ChIJkp", bounds: B, boundsAt: NOW },
    });
  });

  it("AT57: erased bounds re-look-up once", async () => {
    const d = setup({ getAreaForCopy: vi.fn(async () => stored(null, null)) });
    await run(d, null, "AbcdEfgh12");
    expect(d.resolveArea).toHaveBeenCalledTimes(1);
  });

  it("AT57: re-lookup fails gives no area and no error", async () => {
    const cases = [
      [{ ok: false as const, reason: "timeout" as const }, "area_lookup_failed"],
      [{ ok: true as const, value: null }, "area_unresolved"],
      [areaWith(["street_address"]), "area_too_precise"],
    ] as const;
    for (const [res, event] of cases) {
      const d = setup({
        getAreaForCopy: vi.fn(async () => stored(null, null)),
        resolveArea: vi.fn(async () => res),
      });
      expect((await run(d, null, "AbcdEfgh12")).ok).toBe(true);
      expect(d.insertSession).toHaveBeenCalledWith({ code: "AbcdEfgh1234", area: null });
      expect(loggedEvents(d)).toEqual([event]);
    }
  });

  it("AT40: no stored area", async () => {
    const d = setup();
    expect((await run(d, null, "AbcdEfgh12")).ok).toBe(true);
    expect(d.insertSession).toHaveBeenCalledWith({ code: "AbcdEfgh1234", area: null });
    expect(d.resolveArea).not.toHaveBeenCalled();
  });

  it("refused", async () => {
    const d = setup({ loadResultsSession: vi.fn(async () => null) });
    expect(await run(d, null, "AbcdEfgh12")).toEqual({ ok: false, error: "failed" });
    expect(d.insertSession).not.toHaveBeenCalled();
    const d2 = setup();
    expect(await run(d2, null, "x")).toEqual({ ok: false, error: "failed" });
    expect(d2.loadResultsSession).not.toHaveBeenCalled();
  });
});

describe("insert", () => {
  it("code collisions", async () => {
    const calls = vi.fn<CreateSessionDeps["insertSession"]>();
    calls.mockResolvedValueOnce("code_taken").mockResolvedValueOnce("code_taken").mockResolvedValueOnce({ id: "s9" });
    const d = setup({ insertSession: calls });
    expect((await run(d, "Pune")).ok).toBe(true);
    expect(calls).toHaveBeenCalledTimes(3);

    const d2 = setup({ insertSession: vi.fn(async () => "code_taken" as const) });
    expect(await run(d2, "Pune")).toEqual({ ok: false, error: "failed" });
    expect(loggedEvents(d2)).toEqual(["session_create_failed"]);
  });

  it("creator insert fails", async () => {
    const d = setup({ insertCreator: vi.fn(async () => { throw new Error("x"); }) });
    expect(await run(d, "Pune")).toEqual({ ok: false, error: "failed" });
    expect(d.deleteSession).toHaveBeenCalledWith("s1");
    expect(loggedEvents(d)).toEqual(["session_create_failed"]);
  });

  it("AT41: no data in logs", async () => {
    const d = setup({ insertSession: vi.fn(async () => { throw new Error("Koregaon Park, Pune"); }) });
    expect(await run(d, "Koregaon Park, Pune")).toEqual({ ok: false, error: "failed" });
    expect(loggedEvents(d)).toEqual(["session_create_failed"]);
    expect(warn).toHaveBeenCalledWith("[preferences] session_create_failed");
  });

  it("AT48: one lookup per create", async () => {
    const d = setup();
    await run(d, "Pune");
    expect(d.resolveArea).toHaveBeenCalledTimes(1);
    const d2 = setup({ getAreaForCopy: vi.fn(async () => ({ text: "Pune", placeId: "ChIJold", bounds: B, boundsAt: NOW })) });
    await run(d2, null, "AbcdEfgh12");
    expect(d2.resolveArea).not.toHaveBeenCalled();
  });
});

describe("picked place ID", () => {
  const runId = (d: CreateSessionDeps, area: unknown, placeId: unknown) =>
    handleCreateSession(d, { area, fromCode: null, placeId });
  const byId = (types: string[], viewport: Bounds | null = B) => ({
    ok: true as const,
    value: { id: "ChIJkp", types, viewport },
  });

  it("AT10: a picked ID resolves once and skips the text lookup", async () => {
    const d = setup({ resolveAreaById: vi.fn(async () => okArea) });
    const out = await runId(d, "Koregaon Park, Pune, Maharashtra, India", "ChIJkp");
    expect(out.ok).toBe(true);
    expect(d.resolveAreaById).toHaveBeenCalledTimes(1);
    expect(d.resolveAreaById).toHaveBeenCalledWith("ChIJkp");
    expect(d.resolveArea).not.toHaveBeenCalled();
    expect(d.insertSession).toHaveBeenCalledWith({
      code: "AbcdEfgh1234",
      area: { text: "Koregaon Park, Pune, Maharashtra, India", placeId: "ChIJkp", bounds: B, boundsAt: NOW },
    });
  });

  it("AT29: stored text is the trimmed field text", async () => {
    const d = setup({ resolveAreaById: vi.fn(async () => okArea) });
    await runId(d, "  Koregaon Park, Pune ", "ChIJkp");
    expect(d.insertSession).toHaveBeenCalledWith({
      code: "AbcdEfgh1234",
      area: expect.objectContaining({ text: "Koregaon Park, Pune" }),
    });
  });

  it("AT13: a restaurant ID is refused", async () => {
    const d = setup({ resolveAreaById: vi.fn(async () => byId(["restaurant", "food", "point_of_interest", "establishment"])) });
    expect(await runId(d, "Some Cafe", "ChIJkp")).toEqual({ ok: false, error: "area_too_precise" });
    expect(d.resolveArea).not.toHaveBeenCalled();
    expect(d.insertSession).not.toHaveBeenCalled();
    expect(loggedEvents(d)).toEqual(["area_too_precise"]);
  });

  it("R10: an ID with no viewport is refused as not found", async () => {
    const d = setup({ resolveAreaById: vi.fn(async () => byId(["locality", "political"], null)) });
    expect(await runId(d, "Pune", "ChIJkp")).toEqual({ ok: false, error: "area_not_found" });
    expect(d.resolveArea).not.toHaveBeenCalled();
    expect(loggedEvents(d)).toEqual(["area_unresolved"]);
  });

  it("AT13: a malformed ID is ignored", async () => {
    for (const bad of ["../x", "a b", "", "x".repeat(301), 42, new Blob(["x"]), null, undefined]) {
      const d = setup();
      expect((await runId(d, " Pune ", bad)).ok).toBe(true);
      expect(d.resolveAreaById).not.toHaveBeenCalled();
      expect(d.resolveArea).toHaveBeenCalledTimes(1);
      expect(d.resolveArea).toHaveBeenCalledWith("Pune");
    }
  });

  it("AT14: ID timeout gives the text area", async () => {
    const d = setup({
      resolveAreaById: vi.fn(async () => ({ ok: false as const, reason: "timeout" as const })),
      resolveArea: vi.fn(async () => ({ ok: true as const, value: { ...okArea.value, id: "ChIJtext" } })),
    });
    expect((await runId(d, "Pune", "ChIJkp")).ok).toBe(true);
    expect(d.insertSession).toHaveBeenCalledWith({
      code: "AbcdEfgh1234",
      area: expect.objectContaining({ placeId: "ChIJtext" }),
    });
    expect(loggedEvents(d)).toContain("area_id_lookup_failed");
  });

  it("AT14: both fail gives curated", async () => {
    const d = setup({
      resolveAreaById: vi.fn(async () => ({ ok: false as const, reason: "server_error" as const })),
      resolveArea: vi.fn(async () => ({ ok: false as const, reason: "timeout" as const })),
    });
    expect((await runId(d, "Pune", "ChIJkp")).ok).toBe(true);
    expect(d.insertSession).toHaveBeenCalledWith({ code: "AbcdEfgh1234", area: null });
    expect(loggedEvents(d)).toEqual(["area_id_lookup_failed", "area_lookup_failed"]);
  });

  it("AT16: no key on both gives curated without an ID-failure log", async () => {
    const d = setup({
      resolveArea: vi.fn(async () => ({ ok: false as const, reason: "no_key" as const })),
    });
    expect((await runId(d, "Pune", "ChIJkp")).ok).toBe(true);
    expect(d.insertSession).toHaveBeenCalledWith({ code: "AbcdEfgh1234", area: null });
    expect(loggedEvents(d)).toEqual(["places_fallback:no_key"]);
  });

  it("AT12: no placeId uses the text path", async () => {
    const d = setup();
    await runId(d, "Koregaon Park", undefined);
    expect(d.resolveAreaById).not.toHaveBeenCalled();
    expect(d.resolveArea).toHaveBeenCalledTimes(1);
  });

  it("R12: text is validated before the ID", async () => {
    for (const [v, err] of [["P", "area_invalid"], ["a@b.com", "area_invalid"], ["", "area_empty"]] as const) {
      const d = setup({ resolveAreaById: vi.fn(async () => okArea) });
      expect(await runId(d, v, "ChIJkp")).toEqual({ ok: false, error: err });
      expect(d.resolveAreaById).not.toHaveBeenCalled();
    }
  });

  it("AT15: two characters, no ID", async () => {
    const d = setup();
    await runId(d, "Pu", undefined);
    expect(d.resolveArea).toHaveBeenCalledWith("Pu");
  });

  it("Swipe again ignores placeId", async () => {
    const at = new Date(NOW.getTime() - DAY);
    const d = setup({ getAreaForCopy: vi.fn(async () => ({ text: "Pune", placeId: "ChIJold", bounds: B, boundsAt: at })) });
    await handleCreateSession(d, { area: null, fromCode: "AbcdEfgh1234", placeId: "ChIJkp" });
    expect(d.resolveAreaById).not.toHaveBeenCalled();
  });
});
