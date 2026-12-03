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
const SETUP = { occasion: "birthday", time: { block: "night", start: 1140, end: 60 }, day: null, groupSize: 2 } as const;
const SETUP_FIELDS = { occasion: "birthday", when: "night", timeStart: null, timeEnd: null, groupSize: "2", day: "unsure" };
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
const run = (deps: CreateSessionDeps, area: unknown, fromCode?: unknown, setupOverrides: Record<string, unknown> = {}) =>
  handleCreateSession(deps, { area, fromCode, ...SETUP_FIELDS, ...setupOverrides });
const callsOf = (f: unknown) => (f as { mock: { calls: unknown[][] } }).mock.calls;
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
      expect(await handleCreateSession(d, { area: v, fromCode: null, ...SETUP_FIELDS })).toEqual({ ok: false, error: "area_invalid" });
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
      setup: SETUP,
      mixIns: null,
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
      expect(d.insertSession).toHaveBeenCalledWith({ code: "AbcdEfgh1234", area: null, setup: SETUP, mixIns: null });
      expect(loggedEvents(d)).toEqual(["area_lookup_failed"]);
      expect(d.resolveArea).toHaveBeenCalledTimes(1);
    }
    const d = setup({ resolveArea: vi.fn(async () => ({ ok: false as const, reason: "no_key" as const })) });
    expect((await run(d, "Pune")).ok).toBe(true);
    expect(d.insertSession).toHaveBeenCalledWith({ code: "AbcdEfgh1234", area: null, setup: SETUP, mixIns: null });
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
    expect((await run(d, "Koregaon Park, Pune", "AbcdEfgh12")).ok).toBe(true);
    expect(d.insertSession).toHaveBeenCalledWith({
      code: "AbcdEfgh1234",
      area: { text: "Koregaon Park, Pune", placeId: "ChIJold", bounds: B, boundsAt: at },
      setup: SETUP,
      mixIns: null,
    });
    expect(d.resolveArea).not.toHaveBeenCalled();
    expect(d.getAreaForCopy).toHaveBeenCalledWith("old");
  });

  it("AT57: exactly 20 days is copied", async () => {
    const at = new Date(NOW.getTime() - 20 * DAY);
    const d = setup({ getAreaForCopy: vi.fn(async () => stored(at)) });
    await run(d, "Koregaon Park, Pune", "AbcdEfgh12");
    expect(d.insertSession).toHaveBeenCalledWith({
      code: "AbcdEfgh1234",
      area: { text: "Koregaon Park, Pune", placeId: "ChIJold", bounds: B, boundsAt: at },
      setup: SETUP,
      mixIns: null,
    });
    expect(d.resolveArea).not.toHaveBeenCalled();
  });

  it("AT57: 20 days and 1 minute re-looks-up once", async () => {
    const d = setup({ getAreaForCopy: vi.fn(async () => stored(new Date(NOW.getTime() - 20 * DAY - 60_000))) });
    await run(d, "Koregaon Park, Pune", "AbcdEfgh12");
    expect(d.resolveArea).toHaveBeenCalledTimes(1);
    expect(d.resolveArea).toHaveBeenCalledWith("Koregaon Park, Pune");
    expect(d.insertSession).toHaveBeenCalledWith({
      code: "AbcdEfgh1234",
      area: { text: "Koregaon Park, Pune", placeId: "ChIJkp", bounds: B, boundsAt: NOW },
      setup: SETUP,
      mixIns: null,
    });
  });

  it("AT57: erased bounds re-look-up once", async () => {
    const d = setup({ getAreaForCopy: vi.fn(async () => stored(null, null)) });
    await run(d, "Koregaon Park, Pune", "AbcdEfgh12");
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
      expect((await run(d, "Koregaon Park, Pune", "AbcdEfgh12")).ok).toBe(true);
      expect(d.insertSession).toHaveBeenCalledWith({ code: "AbcdEfgh1234", area: null, setup: SETUP, mixIns: null });
      expect(loggedEvents(d)).toEqual([event]);
    }
  });

  it("Swipe again, no stored area, empty field", async () => {
    const d = setup();
    expect(await run(d, "", "AbcdEfgh12")).toEqual({ ok: false, error: "area_empty" });
    expect(d.resolveArea).not.toHaveBeenCalled();
    expect(d.insertSession).not.toHaveBeenCalled();
  });

  it("Swipe again, no stored area, typed text resolves once", async () => {
    const d = setup();
    expect((await run(d, "Pune", "AbcdEfgh12")).ok).toBe(true);
    expect(d.resolveArea).toHaveBeenCalledTimes(1);
    expect(d.resolveArea).toHaveBeenCalledWith("Pune");
  });

  it("refused", async () => {
    const d = setup({ loadResultsSession: vi.fn(async () => null) });
    expect(await run(d, "Koregaon Park, Pune", "AbcdEfgh12")).toEqual({ ok: false, error: "failed" });
    expect(d.insertSession).not.toHaveBeenCalled();
    const d2 = setup();
    expect(await run(d2, "Pune", "x")).toEqual({ ok: false, error: "failed" });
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
    await run(d2, "Pune", "AbcdEfgh12");
    expect(d2.resolveArea).not.toHaveBeenCalled();
  });
});

describe("picked place ID", () => {
  const runId = (d: CreateSessionDeps, area: unknown, placeId: unknown) =>
    handleCreateSession(d, { area, fromCode: null, placeId, ...SETUP_FIELDS });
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
      setup: SETUP,
      mixIns: null,
    });
  });

  it("AT29: stored text is the trimmed field text", async () => {
    const d = setup({ resolveAreaById: vi.fn(async () => okArea) });
    await runId(d, "  Koregaon Park, Pune ", "ChIJkp");
    expect(d.insertSession).toHaveBeenCalledWith({
      code: "AbcdEfgh1234",
      area: expect.objectContaining({ text: "Koregaon Park, Pune" }),
      setup: SETUP,
      mixIns: null,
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
      setup: SETUP,
      mixIns: null,
    });
    expect(loggedEvents(d)).toContain("area_id_lookup_failed");
  });

  it("AT14: both fail gives curated", async () => {
    const d = setup({
      resolveAreaById: vi.fn(async () => ({ ok: false as const, reason: "server_error" as const })),
      resolveArea: vi.fn(async () => ({ ok: false as const, reason: "timeout" as const })),
    });
    expect((await runId(d, "Pune", "ChIJkp")).ok).toBe(true);
    expect(d.insertSession).toHaveBeenCalledWith({ code: "AbcdEfgh1234", area: null, setup: SETUP, mixIns: null });
    expect(loggedEvents(d)).toEqual(["area_id_lookup_failed", "area_lookup_failed"]);
  });

  it("AT16: no key on both gives curated without an ID-failure log", async () => {
    const d = setup({
      resolveArea: vi.fn(async () => ({ ok: false as const, reason: "no_key" as const })),
    });
    expect((await runId(d, "Pune", "ChIJkp")).ok).toBe(true);
    expect(d.insertSession).toHaveBeenCalledWith({ code: "AbcdEfgh1234", area: null, setup: SETUP, mixIns: null });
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

  it("Swipe again: same text with a different placeId resolves by ID", async () => {
    const at = new Date(NOW.getTime() - DAY);
    const d = setup({ getAreaForCopy: vi.fn(async () => ({ text: "Pune", placeId: "ChIJold", bounds: B, boundsAt: at })) });
    await handleCreateSession(d, { area: "Pune", fromCode: "AbcdEfgh1234", placeId: "ChIJkp", ...SETUP_FIELDS });
    expect(d.resolveAreaById).toHaveBeenCalledWith("ChIJkp");
  });

  it("Swipe again: same text with the stored placeId reuses the stored area", async () => {
    const at = new Date(NOW.getTime() - DAY);
    const d = setup({ getAreaForCopy: vi.fn(async () => ({ text: "Pune", placeId: "ChIJold", bounds: B, boundsAt: at })) });
    await handleCreateSession(d, { area: "Pune", fromCode: "AbcdEfgh1234", placeId: "ChIJold", ...SETUP_FIELDS });
    expect(d.resolveAreaById).not.toHaveBeenCalled();
    expect(d.resolveArea).not.toHaveBeenCalled();
  });
});

describe("setup", () => {
  const BAD: Record<string, unknown>[] = [
    { occasion: "wedding" },
    { occasion: null },
    { when: "custom", timeStart: "420", timeEnd: "1170" },
    { when: "custom", timeStart: "1140", timeEnd: "1140" },
    { when: "lunch" },
    { occasion: new Blob(["x"]) },
  ];
  const untouched = (d: ReturnType<typeof setup>) => {
    expect(d.resolveArea).not.toHaveBeenCalled();
    expect(d.resolveAreaById).not.toHaveBeenCalled();
    expect(d.loadResultsSession).not.toHaveBeenCalled();
    expect(d.getAreaForCopy).not.toHaveBeenCalled();
    expect(d.insertSession).not.toHaveBeenCalled();
    expect(d.log).not.toHaveBeenCalled();
  };

  it("AT1: stores occasion and time", async () => {
    const d = setup();
    expect((await run(d, "Pune")).ok).toBe(true);
    expect(d.insertSession).toHaveBeenCalledWith(expect.objectContaining({ setup: SETUP }));
  });

  it("AT7: not sure yet", async () => {
    const d = setup();
    expect((await run(d, "Pune", undefined, { when: "none", day: null })).ok).toBe(true);
    expect(d.insertSession).toHaveBeenCalledWith(
      expect.objectContaining({ setup: { occasion: "birthday", time: null, day: null, groupSize: 2 } }),
    );
  });

  it("custom window", async () => {
    const d = setup();
    await run(d, "Pune", undefined, { when: "custom", timeStart: "1260", timeEnd: "120" });
    expect(d.insertSession).toHaveBeenCalledWith(
      expect.objectContaining({ setup: { occasion: "birthday", time: { block: "custom", start: 1260, end: 120 }, day: null, groupSize: 2 } }),
    );
  });

  it("AT8: invalid setup touches nothing", async () => {
    for (const over of BAD) {
      for (const fromCode of [undefined, "AbcdEfgh1234"]) {
        const d = setup();
        expect(await run(d, "Pune", fromCode, over)).toEqual({ ok: false, error: "failed" });
        untouched(d);
      }
    }
  });

  it("stores the group size", async () => {
    const d = setup();
    expect((await run(d, "Pune", undefined, { groupSize: "6" })).ok).toBe(true);
    expect(d.insertSession).toHaveBeenCalledWith(
      expect.objectContaining({ setup: expect.objectContaining({ groupSize: 6 }) }),
    );
  });

  it("AT8: bad group sizes create nothing", async () => {
    for (const groupSize of ["0", "7", "2.5"]) {
      const d = setup();
      expect(await run(d, "Pune", undefined, { groupSize })).toEqual({ ok: false, error: "failed" });
      untouched(d);
    }
  });

  it("AT57: edited area and N = 6", async () => {
    const at = new Date(NOW.getTime() - DAY);
    const d = setup({ getAreaForCopy: vi.fn(async () => ({ text: "Pune", placeId: "ChIJpune", bounds: B, boundsAt: at })) });
    expect((await run(d, "Mumbai", "AbcdEfgh12", { groupSize: "6" })).ok).toBe(true);
    expect(d.resolveArea).toHaveBeenCalledTimes(1);
    expect(d.resolveArea).toHaveBeenCalledWith("Mumbai");
    expect(d.insertSession).toHaveBeenCalledWith({
      code: "AbcdEfgh1234",
      area: { text: "Mumbai", placeId: "ChIJkp", bounds: B, boundsAt: NOW },
      setup: { ...SETUP, groupSize: 6 },
      mixIns: null,
    });
  });

  it("AT56: Swipe again with the unchanged area copies it", async () => {
    const at = new Date(NOW.getTime() - DAY);
    const d = setup({ getAreaForCopy: vi.fn(async () => ({ text: "Pune", placeId: "ChIJpune", bounds: B, boundsAt: at })) });
    expect((await run(d, " Pune ", "AbcdEfgh12")).ok).toBe(true);
    expect(d.resolveArea).not.toHaveBeenCalled();
    expect(d.insertSession).toHaveBeenCalledWith({
      code: "AbcdEfgh1234",
      area: { text: "Pune", placeId: "ChIJpune", bounds: B, boundsAt: at },
      setup: SETUP,
      mixIns: null,
    });
    expect(d.log).not.toHaveBeenCalled();
  });

  it("AT56: unchanged area with stale bounds re-resolves the stored text", async () => {
    const at = new Date(NOW.getTime() - 21 * DAY);
    const d = setup({ getAreaForCopy: vi.fn(async () => ({ text: "Pune", placeId: "ChIJpune", bounds: B, boundsAt: at })) });
    await run(d, "Pune", "AbcdEfgh12");
    expect(d.resolveArea).toHaveBeenCalledTimes(1);
    expect(d.resolveArea).toHaveBeenCalledWith("Pune");
  });

  it("AT57: edited area is resolved fresh", async () => {
    const at = new Date(NOW.getTime() - DAY);
    const stored = async () => ({ text: "Pune", placeId: "ChIJpune", bounds: B, boundsAt: at });
    const d = setup({ getAreaForCopy: vi.fn(stored) });
    expect((await run(d, "Mumbai", "AbcdEfgh12")).ok).toBe(true);
    expect(d.resolveArea).toHaveBeenCalledTimes(1);
    expect(d.resolveArea).toHaveBeenCalledWith("Mumbai");
    expect(d.insertSession).toHaveBeenCalledWith({
      code: "AbcdEfgh1234",
      area: { text: "Mumbai", placeId: "ChIJkp", bounds: B, boundsAt: NOW },
      setup: SETUP,
      mixIns: null,
    });
    const d2 = setup({
      getAreaForCopy: vi.fn(stored),
      resolveArea: vi.fn(async () => areaWith(["street_address"])),
    });
    expect(await run(d2, "Mumbai", "AbcdEfgh12")).toEqual({ ok: false, error: "area_too_precise" });
  });

  it("Swipe again, not on results", async () => {
    const d = setup({ loadResultsSession: vi.fn(async () => null) });
    expect(await run(d, "Pune", "AbcdEfgh12")).toEqual({ ok: false, error: "failed" });
    expect(d.resolveArea).not.toHaveBeenCalled();
    expect(d.insertSession).not.toHaveBeenCalled();
  });

  it("AT62: logs carry no answers", async () => {
    const d = setup({
      resolveArea: vi.fn(async () => ({ ok: false as const, reason: "timeout" as const })),
      insertSession: vi.fn(async () => { throw new Error("birthday night Pune"); }),
    });
    await run(d, "Pune");
    await run(d, "Mumbai", undefined, { when: "custom", timeStart: "1260", timeEnd: "120" });
    await run(d, "Pune", undefined, { occasion: "wedding" });
    for (const e of loggedEvents(d)) expect(e).toMatch(/^[a-z_:]+$/);
    expect(JSON.stringify(d.log.mock.calls)).not.toMatch(/birthday|night|1260|Pune|Mumbai/);
  });
});

describe("planner day", () => {
  it("AT37: stores the chosen day", async () => {
    const d = setup();
    await run(d, "Pune", undefined, { when: "dinner", day: "2026-11-18" });
    expect(d.insertSession).toHaveBeenCalledWith(
      expect.objectContaining({
        setup: { occasion: "birthday", time: { block: "dinner", start: 1140, end: 1320 }, day: "2026-11-18", groupSize: 2 },
      }),
    );
  });
  it("AT37: Not sure yet stores no day", async () => {
    const d = setup();
    await run(d, "Pune", undefined, { when: "dinner", day: "unsure" });
    const arg = callsOf(d.insertSession)[0]![0] as unknown as { setup: { day: unknown; time: unknown } };
    expect(arg.setup.day).toBeNull();
    expect(arg.setup.time).toEqual({ block: "dinner", start: 1140, end: 1320 });
  });
  it("AT38: refused before anything", async () => {
    const cases: Record<string, unknown>[] = [
      { day: undefined },
      { when: "none", day: "2026-11-17" },
      { when: "none", day: "unsure" },
      { day: "2026-02-30" },
      { day: "28/11/2026" },
      { day: "2026-11-17T10:00" },
      { day: "2026-11-14" },
      { day: "2026-11-24" },
    ];
    for (const o of cases) {
      const d = setup();
      expect(await run(d, "Pune", undefined, o)).toEqual({ ok: false, error: "failed" });
      for (const f of [d.resolveArea, d.resolveAreaById, d.loadResultsSession, d.insertSession, d.log]) {
        expect(f).not.toHaveBeenCalled();
      }
    }
  });
  it("AT38: range edges accepted", async () => {
    for (const day of ["2026-11-15", "2026-11-23"]) {
      expect((await run(setup(), "Pune", undefined, { day })).ok).toBe(true);
    }
  });
  it("AT42: the day changes no outgoing call", async () => {
    const a = setup();
    const b = setup();
    await run(a, "Pune", undefined, { day: "2026-11-17" });
    await run(b, "Pune", undefined, { day: "2026-11-18" });
    expect(callsOf(a.resolveArea)).toEqual(callsOf(b.resolveArea));
    expect(callsOf(a.resolveAreaById)).toEqual(callsOf(b.resolveAreaById));
    const sa = callsOf(a.insertSession)[0]![0] as unknown as { setup: Record<string, unknown> };
    const sb = callsOf(b.insertSession)[0]![0] as unknown as { setup: Record<string, unknown> };
    expect({ ...sa, setup: { ...sa.setup, day: null } }).toEqual({ ...sb, setup: { ...sb.setup, day: null } });
    expect(sa.setup.day).toBe("2026-11-17");
    expect(sb.setup.day).toBe("2026-11-18");
  });
});

describe("mix-ins", () => {
  const SOLO = { groupSize: "1", when: "none", day: null };
  const runSolo = (d: CreateSessionDeps, mixIn?: unknown) =>
    handleCreateSession(d, { area: "Koregaon Park, Pune", fromCode: null, ...SETUP_FIELDS, ...SOLO, mixIn });

  it("stores mix-ins", async () => {
    const d = setup();
    const out = await runSolo(d, ["eat,games", "parks"]);
    expect(out.ok).toBe(true);
    expect(d.insertSession).toHaveBeenCalledWith(expect.objectContaining({ mixIns: [["eat", "games"], ["parks"]] }));
    expect(d.resolveArea).toHaveBeenCalledTimes(1);
  });

  it("no mix-ins leaves the insert unchanged", async () => {
    const a = setup();
    const b = setup();
    await runSolo(a, []);
    await runSolo(b);
    const ra = callsOf(a.insertSession)[0]![0] as Record<string, unknown>;
    const rb = callsOf(b.insertSession)[0]![0] as Record<string, unknown>;
    expect(ra.mixIns).toBeNull();
    expect(rb).toEqual(ra);
    expect(Object.keys(ra).sort()).toEqual(["area", "code", "mixIns", "setup"]);
  });

  it("invalid mix-ins touch nothing", async () => {
    const cases: [string, unknown][] = [
      ["2", ["eat"]],
      ["1", ["eat", "games", "parks", "movies", "museums", "bars"]],
      ["1", [""]],
      ["1", ["eat,eat"]],
      ["1", ["bowling"]],
      ["1", ["eat,games,parks,movies,museums,bars,extra"]],
    ];
    for (const [groupSize, mixIn] of cases) {
      const d = setup();
      const out = await handleCreateSession(d, {
        area: "Koregaon Park, Pune",
        fromCode: null,
        ...SETUP_FIELDS,
        ...SOLO,
        groupSize,
        mixIn,
      });
      expect(out).toEqual({ ok: false, error: "failed" });
      for (const f of [d.resolveArea, d.resolveAreaById, d.insertSession, d.insertCreator]) {
        expect(f).not.toHaveBeenCalled();
      }
      expect(loggedEvents(d)).toEqual([]);
    }
  });

  it("needs no account", async () => {
    const d = setup();
    const out = await runSolo(d, ["museums"]);
    expect(out.ok).toBe(true);
    expect(d.insertSession).toHaveBeenCalledWith(expect.objectContaining({ mixIns: [["museums"]] }));
  });

  it("failures log only session_create_failed", async () => {
    const d = setup({ insertCreator: vi.fn(async () => { throw new Error("museums"); }) });
    expect(await runSolo(d, ["museums"])).toEqual({ ok: false, error: "failed" });
    expect(loggedEvents(d)).toEqual(["session_create_failed"]);
    expect(JSON.stringify(loggedEvents(d))).not.toContain("museums");
    const d2 = setup({ insertSession: vi.fn(async () => "code_taken" as const) });
    expect(await runSolo(d2, ["museums"])).toEqual({ ok: false, error: "failed" });
    expect(loggedEvents(d2)).toEqual(["session_create_failed"]);
  });

  it("a lone string mixIn is one set", async () => {
    const d = setup();
    await runSolo(d, "eat");
    expect(d.insertSession).toHaveBeenCalledWith(expect.objectContaining({ mixIns: [["eat"]] }));
  });
});
