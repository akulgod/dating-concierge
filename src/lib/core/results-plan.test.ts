import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseOpeningHours, type PlaceHours } from "./opening-hours";
import type { PlanRole } from "./planner";
import { computeGroupResults } from "./results";
import {
  NOTE_GENERIC,
  NOTE_UNTIMED,
  noteChecked,
  resultsPlan,
  wantsHours,
  type PlanMatch,
  type ResultsPlan,
} from "./results-plan";
import type { StoredSetup } from "./setup";

function hm(s: string) {
  return { hour: Number(s.slice(0, 2)), minute: Number(s.slice(3, 5)) };
}
function R(od: number, o: string, cd: number, c: string) {
  return { open: { day: od, ...hm(o) }, close: { day: cd, ...hm(c) } };
}
function H(periods: unknown[]): PlaceHours {
  return { current: null, regular: parseOpeningHours({ periods }, "regular") };
}
const ALL_DAY = H([{ open: { day: 0, hour: 0, minute: 0 } }]);
function daily(o: string, c: string): PlaceHours {
  const out = [];
  for (let d = 0; d < 7; d++) out.push(c <= o ? R(d, o, (d + 1) % 7, c) : R(d, o, d, c));
  return H(out);
}
function place(id: string, role: PlanRole, hours: PlaceHours | null = ALL_DAY): PlanMatch {
  return { id, role, place: true, hours };
}
function curated(id: string, role: PlanRole): PlanMatch {
  return { id, role, place: false, hours: null };
}

const dinner: StoredSetup = { occasion: "date", time: { block: "dinner", start: 1140, end: 1320 }, day: "2026-11-27" };
const night: StoredSetup = { occasion: "night_out", time: { block: "night", start: 1140, end: 60 }, day: "2026-11-27" };
const nightNoDay: StoredSetup = { ...night, day: null };
const untimed: StoredSetup = { occasion: "date", time: null, day: null };
const T = new Date("2026-11-27T12:00:00Z");

function plan(setup: StoredSetup | null, matches: PlanMatch[], fetchedAt = T): ResultsPlan {
  const p = resultsPlan({ setup, matches, fetchedAt });
  if (p === null) throw new Error("expected a plan");
  return p;
}
const lines = (p: ResultsPlan) => p.items.map((i) => i.line);
const ids = (p: ResultsPlan) => p.items.map((i) => i.id);

describe("resultsPlan", () => {
  it("AT1", () => {
    const p = plan(dinner, [place("r", "meal"), place("b", "activity"), place("x", "drinks")]);
    expect(p.kind).toBe("timed");
    expect(lines(p)).toEqual(["7 PM – 8:30 PM · Dinner", "8:30 PM – 10 PM · Something fun"]);
    expect(ids(p)).toEqual(["r", "b"]);
  });

  it("AT2", () => {
    const input = [place("r", "meal"), place("b", "activity"), place("x", "drinks")];
    const p = plan(dinner, input);
    expect(p.rest).toEqual(["x"]);
    expect([...ids(p).filter((i) => i !== null), ...p.rest].sort()).toEqual(["b", "r", "x"]);
  });

  it("AT3", () => {
    const p = plan(night, [place("r", "meal"), place("a", "activity"), place("x1", "drinks"), place("x2", "drinks")]);
    expect(ids(p)).toEqual(["r", "a", "x1", "x2"]);
    expect(lines(p)[3]).toBe("11:30 PM – 1 AM · Late-night drinks");
    expect(lines(p)[2]).toBe("10 PM – 11:30 PM · Drinks");
    expect(p.rest).toEqual([]);
  });

  it("AT4", () => {
    const s: StoredSetup = { occasion: "solo", time: { block: "custom", start: 840, end: 1020 }, day: "2026-11-27" };
    const p = plan(s, [place("m", "activity"), place("c", "treat")]);
    expect(lines(p)).toEqual(["2 PM – 3:30 PM · Something fun", "3:30 PM – 5 PM · Coffee & sweets"]);
  });

  it("AT5: curated", () => {
    const p = plan(dinner, [curated("nr", "meal"), curated("bw", "activity")]);
    expect(ids(p)).toEqual(["nr", "bw"]);
    expect(p.note).toBe(NOTE_GENERIC);
  });

  it("AT6", () => {
    const counts = [60, 150, 180, 240, 270, 330, 360, 720].map((L) => {
      const s: StoredSetup = {
        occasion: "date",
        time: { block: "custom", start: 1140, end: (1140 + L) % 1440 },
        day: "2026-11-27",
      };
      return plan(s, [curated("a", "activity")]).items.length;
    });
    expect(counts).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it("AT7 lines", () => {
    const a: StoredSetup = { occasion: "date", time: { block: "custom", start: 1080, end: 1380 }, day: "2026-11-27" };
    const pa = plan(a, [curated("1", "activity"), curated("2", "meal"), curated("3", "drinks")]);
    ["6 PM – 8 PM", "8 PM – 9:30 PM", "9:30 PM – 11 PM"].forEach((s, i) => expect(lines(pa)[i].startsWith(s)).toBe(true));
    const b: StoredSetup = { occasion: "date", time: { block: "custom", start: 1260, end: 180 }, day: "2026-11-27" };
    const pb = plan(b, [curated("1", "activity"), curated("2", "meal"), curated("3", "drinks"), curated("4", "treat")]);
    ["9 PM – 10:30 PM", "10:30 PM – 12 AM", "12 AM – 1:30 AM", "1:30 AM – 3 AM"].forEach((s, i) =>
      expect(lines(pb)[i].startsWith(s)).toBe(true),
    );
  });

  it("AT8", () => {
    const p = plan(night, [place("x", "drinks")]);
    expect(lines(p)).toEqual([
      "7 PM – 8:30 PM · Free time",
      "8:30 PM – 10 PM · Free time",
      "10 PM – 11:30 PM · Drinks",
      "11:30 PM – 1 AM · Free time",
    ]);
    expect(ids(p)).toEqual([null, null, "x", null]);
  });

  it("AT9", () => {
    const p = plan(night, [place("r1", "meal"), place("r2", "meal")]);
    expect(ids(p)).toEqual(["r1", null, null, null]);
    expect(p.rest).toEqual(["r2"]);
  });

  it("AT12: all Free time gives no plan", () => {
    expect(resultsPlan({ setup: night, matches: [place("m", "activity", daily("10:00", "18:00"))], fetchedAt: T })).toBeNull();
  });

  it("AT13: swipes don't matter", () => {
    const deck = ["r", "a", "x"];
    const A = [deck, deck, deck, deck, deck];
    const B = [["r", "a", "x"], ["r", "a", "x"], ["r", "a"], ["a", "x"], ["r", "x"]];
    const ra = computeGroupResults(deck, A, 5);
    const rb = computeGroupResults(deck, B, 5);
    expect(ra.matches).toEqual(rb.matches);
    const roles: Record<string, PlanRole> = { r: "meal", a: "activity", x: "drinks" };
    const mk = (r: { matches: string[] }) => r.matches.map((id) => place(id, roles[id]));
    const pa = plan(night, mk(ra));
    const pb = plan(night, mk(rb));
    expect(pa).toEqual(pb);
    expect(JSON.stringify(pa)).not.toMatch(/everyone|unanimous|all of you|\d+ of \d+|liked|count/i);
  });

  it("AT16", () => {
    const p = plan(night, [
      place("r", "meal"),
      place("m", "activity", daily("10:00", "18:00")),
      place("x", "drinks", daily("21:00", "03:00")),
    ]);
    expect(ids(p)).toEqual(["r", null, "x", null]);
    expect(p.rest).toEqual(["m"]);
    expect(p.note.startsWith("Opening hours checked for Fri 27 Nov.")).toBe(true);
    for (const l of lines(p)) expect(l).not.toMatch(/closed|museum|hours|open/i);
  });

  it("AT17", () => {
    const x1 = place("x1", "drinks", H([R(5, "17:00", 6, "00:00")]));
    const x2 = place("x2", "drinks", H([R(5, "17:00", 6, "02:00")]));
    const p = plan(night, [x1, x2]);
    expect(ids(p)[2]).toBe("x1");
    expect(ids(p)[3]).toBe("x2");
    expect(lines(p)[3]).toBe("11:30 PM – 1 AM · Late-night drinks");
    const q = plan(night, [x2, x1]);
    expect(ids(q)[2]).toBe("x2");
    expect(ids(q)[3]).toBeNull();
    // x1 (open from 5 PM) takes the empty 7 PM block in a later pass, so nothing is left over.
    expect(ids(q)[0]).toBe("x1");
    expect(q.rest).toEqual([]);
    expect(plan(night, [x1, x2], new Date("2026-11-27T20:00:00Z"))).toEqual(
      plan(night, [x1, x2], new Date("2026-11-30T09:00:00Z")),
    );
    expect(p.note).toBe("Opening hours checked for Fri 27 Nov. They can change, so check before you go.");
  });

  it("AT19: failed fetch fits", () => {
    const p = plan(night, [place("r", "meal", null)]);
    expect(ids(p)[0]).toBe("r");
    expect(p.note).toBe(NOTE_GENERIC);
  });

  it("AT20: no stored day", () => {
    const three = (mHours: PlaceHours | null) => [
      place("r", "meal", null),
      place("m", "activity", mHours),
      place("x", "drinks", null),
    ];
    const p = plan(nightNoDay, three(null));
    expect(ids(p)).toEqual(["r", "m", "x", null]);
    expect(p.note).toBe(NOTE_GENERIC);
    expect(plan(nightNoDay, three(daily("10:00", "18:00")))).toEqual(p);
  });

  it("AT20a", () => {
    const three = [place("r", "meal", null), place("m", "activity", null), place("x", "drinks", null)];
    const p = plan(nightNoDay, three);
    expect(p).toEqual(plan(nightNoDay, three));
    expect(ids(p)).toEqual(["r", "m", "x", null]);
    expect(p.note).not.toContain("checked for");
  });

  it("AT21: wantsHours", () => {
    expect(wantsHours(null, 3)).toBe(false);
    expect(wantsHours(untimed, 3)).toBe(false);
    expect(wantsHours(nightNoDay, 3)).toBe(false);
    expect(wantsHours(night, 0)).toBe(false);
    expect(wantsHours(night, 1)).toBe(true);
  });

  it("AT24: viewers differ only by hours", () => {
    const mk = (xh: PlaceHours | null) => [place("r", "meal"), place("x", "drinks", xh)];
    const a = plan(night, mk(daily("21:00", "03:00")));
    const b = plan(night, mk(null));
    const c = plan(night, mk(daily("23:00", "03:00")));
    expect(ids(a)[2]).toBe("x");
    expect(ids(b)[2]).toBe("x");
    expect(ids(c)[2]).toBeNull();
    expect(ids(c)[3]).toBe("x");
    const strip = (p: ResultsPlan) => ({
      items: p.items.map((i) => (i.id === "x" ? null : i.id === null ? "free" : i)),
      rest: p.rest.filter((r) => r !== "x"),
    });
    const sa = strip(a).items.filter((i) => i !== null && i !== "free");
    const sc = strip(c).items.filter((i) => i !== null && i !== "free");
    expect(sa).toEqual(sc);
    expect(strip(a).rest).toEqual(strip(c).rest);
    const src = readFileSync(new URL("./results-plan.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/\blikes?\b|liked|swipe|participant|\bcounts?\b|\brounds?\b|caller|token/i);
    expect(src).toContain(
      "export function resultsPlan(i: { setup: StoredSetup | null; matches: readonly PlanMatch[]; fetchedAt: Date }): ResultsPlan | null {",
    );
  });

  it("AT25: untimed order", () => {
    const p = plan(untimed, [place("x", "drinks", daily("23:00", "23:30")), place("bw", "activity"), place("c", "treat")]);
    expect(p.kind).toBe("untimed");
    expect(lines(p)).toEqual(["1 · Something fun", "2 · Coffee & sweets", "3 · Drinks"]);
    expect(ids(p)).toEqual(["bw", "c", "x"]);
    expect(p.note).toBe(NOTE_UNTIMED);
  });

  it("AT26", () => {
    const p = plan(untimed, [
      place("r1", "meal"),
      place("r2", "meal"),
      place("bw", "activity"),
      place("ar", "activity"),
      place("x", "drinks"),
      place("c", "treat"),
    ]);
    expect(p.items.length).toBe(4);
    expect(ids(p).filter((i) => i === "r1" || i === "r2").length).toBe(1);
    expect(ids(p)).toEqual(["r1", "bw", "x", "ar"]);
    expect(p.rest).toEqual(["r2", "c"]);
    expect(lines(plan(untimed, [place("c", "treat")]))).toEqual(["1 · Coffee & sweets"]);
  });

  it("AT27", () => {
    expect(resultsPlan({ setup: null, matches: [place("a", "meal"), place("b", "drinks"), place("c", "treat")], fetchedAt: T })).toBeNull();
  });

  it("AT28", () => {
    expect(resultsPlan({ setup: night, matches: [], fetchedAt: T })).toBeNull();
    expect(resultsPlan({ setup: untimed, matches: [], fetchedAt: T })).toBeNull();
  });

  it("note rules", () => {
    expect(plan(night, [curated("a", "meal")]).note).toBe(NOTE_GENERIC);
    expect(plan(night, [place("a", "meal", { current: null, regular: null })]).note).toBe(NOTE_GENERIC);
    expect(plan(night, [place("a", "meal")]).note).toBe(noteChecked("2026-11-27"));
    expect(noteChecked("2026-11-28")).toBe("Opening hours checked for Sat 28 Nov. They can change, so check before you go.");
  });

  it("AT31: no account data", () => {
    for (const f of ["planner.ts", "results-plan.ts", "opening-hours.ts", "plan-day.ts"]) {
      expect(readFileSync(new URL(`./${f}`, import.meta.url), "utf8")).not.toMatch(/lib\/auth|interests|account/i);
    }
  });
});
