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
const unplaced = (p: ResultsPlan) => p.matches.map((m) => m.id).filter((id) => !ids(p).includes(id));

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
    expect(unplaced(p)).toEqual(["x"]);
    expect([...ids(p).filter((i) => i !== null), ...unplaced(p)].sort()).toEqual(["b", "r", "x"]);
  });

  it("AT3", () => {
    const p = plan(night, [place("r", "meal"), place("a", "activity"), place("x1", "drinks"), place("x2", "drinks")]);
    expect(ids(p)).toEqual(["r", "a", "x1", "x2"]);
    expect(lines(p)[3]).toBe("11:30 PM – 1 AM · Late-night drinks");
    expect(lines(p)[2]).toBe("10 PM – 11:30 PM · Drinks");
    expect(unplaced(p)).toEqual([]);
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
    expect(unplaced(p)).toEqual(["r2"]);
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
    expect(unplaced(p)).toEqual(["m"]);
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
    expect(unplaced(q)).toEqual([]);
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
      rest: unplaced(p).filter((r) => r !== "x"),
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
    expect(unplaced(p)).toEqual(["r2", "c"]);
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

  describe("plan fit lists", () => {
    const nightMatches = () => [
      place("r", "meal"),
      place("a", "activity"),
      place("b", "drinks"),
      place("c", "treat"),
      place("m", "activity", daily("10:00", "23:00")),
    ];

    it("invariants", () => {
      const cases: [StoredSetup, PlanMatch[]][] = [
        [night, nightMatches()],
        [dinner, [place("r", "meal"), place("b", "activity"), place("x", "drinks")]],
        [untimed, [curated("x", "drinks"), curated("w", "activity"), curated("c", "treat")]],
      ];
      for (const [setup, input] of cases) {
        const p = plan(setup, input);
        expect(p.blocks.length).toBe(p.items.length);
        p.items.forEach((item, i) => {
          if (item.id !== null) expect(p.blocks[i].fits).toContain(item.id);
          expect(item.line.startsWith(p.blocks[i].lead + " · ")).toBe(true);
        });
        expect(p.matches).toEqual(input.map((m) => ({ id: m.id, role: m.role })));
      }
    });

    it("timed leads and starts", () => {
      const p = plan(night, nightMatches());
      expect(p.blocks.map((b) => b.lead)).toEqual(["7 PM – 8:30 PM", "8:30 PM – 10 PM", "10 PM – 11:30 PM", "11:30 PM – 1 AM"]);
      expect(p.blocks.map((b) => b.start)).toEqual([1140, 1230, 1320, 1410]);
    });

    it("plan-swap AT1 fixture", () => {
      const p = plan(night, nightMatches());
      expect(ids(p)).toEqual(["r", "a", "b", "c"]);
      expect(unplaced(p)).toEqual(["m"]);
      expect(p.blocks[1].fits).toEqual(["r", "a", "b", "c", "m"]);
      expect(p.blocks[2].fits).toEqual(["r", "a", "b", "c"]);
      expect(p.blocks[3].fits).toEqual(["r", "a", "b", "c"]);
    });

    it("untimed blocks", () => {
      const p = plan(untimed, [
        curated("bar", "drinks"),
        curated("bowl", "activity"),
        curated("cafe", "treat"),
        curated("arc", "activity"),
        curated("mus", "activity"),
      ]);
      expect(lines(p)).toEqual(["1 · Something fun", "2 · Something fun", "3 · Drinks", "4 · Something fun"]);
      expect(ids(p)).toEqual(["bowl", "arc", "bar", "mus"]);
      expect(unplaced(p)).toEqual(["cafe"]);
      expect(p.blocks.map((b) => b.lead)).toEqual(["1", "2", "3", "4"]);
      expect(p.blocks.map((b) => b.start)).toEqual([1140, 1230, 1320, 1410]);
      for (const b of p.blocks) expect(b.fits).toEqual(["bar", "bowl", "cafe", "arc", "mus"]);
    });

    it("plan-swap AT4: curated cards fit every block", () => {
      const p = plan(dinner, [curated("nr", "meal"), curated("bowl", "activity"), curated("sf", "meal"), curated("cb", "drinks")]);
      expect(ids(p)).toEqual(["nr", "bowl"]);
      expect(unplaced(p)).toEqual(["sf", "cb"]);
      for (const b of p.blocks) expect(b.fits).toEqual(["nr", "bowl", "sf", "cb"]);
    });

    it("plan-swap AT7: fit lists follow the hours", () => {
      const s: StoredSetup = { occasion: "date", time: { block: "custom", start: 1320, end: 1410 }, day: "2026-11-27" };
      const p = plan(s, [
        place("b1", "drinks", daily("18:00", "23:30")),
        place("b2", "drinks", daily("18:00", "23:00")),
        place("b3", "drinks", daily("22:00", "02:00")),
        place("b4", "drinks", daily("22:30", "02:00")),
      ]);
      expect(p.blocks[0].fits).toEqual(["b1", "b3"]);
      expect(ids(p)).toEqual(["b1"]);
      expect(unplaced(p)).toEqual(["b2", "b3", "b4"]);
    });

    it("plan-swap AT8: unknown hours fit every block", () => {
      const a = plan(night, [place("r", "meal"), place("u", "activity", null)]);
      for (const b of a.blocks) expect(b.fits).toContain("u");
      const b = plan(nightNoDay, [place("r", "meal"), place("m", "activity", daily("10:00", "18:00"))]);
      for (const blk of b.blocks) expect(blk.fits).toContain("m");
    });

    it("plan-swap AT10: swipes don't change the fit lists", () => {
      const deck = ["r", "a", "x"];
      const A = [deck, deck, deck, deck, deck];
      const B = [["r", "a", "x"], ["r", "a", "x"], ["r", "a"], ["a", "x"], ["r", "x"]];
      const ra = computeGroupResults(deck, A, 5);
      const rb = computeGroupResults(deck, B, 5);
      const roles: Record<string, PlanRole> = { r: "meal", a: "activity", x: "drinks" };
      const hours: Record<string, PlaceHours> = { r: ALL_DAY, a: daily("10:00", "23:00"), x: ALL_DAY };
      const mk = (r: { matches: string[] }) => r.matches.map((id) => place(id, roles[id], hours[id]));
      const pa = plan(night, mk(ra));
      const pb = plan(night, mk(rb));
      expect(pa.blocks).toEqual(pb.blocks);
      expect(pa.matches).toEqual(pb.matches);
      expect(JSON.stringify(pa)).not.toMatch(/everyone|unanimous|all of you|\d+ of \d+|liked|count/i);
    });

    it("plan-swap AT12: no hours in the plan", () => {
      const s: StoredSetup = { occasion: "date", time: { block: "custom", start: 1320, end: 1410 }, day: "2026-11-27" };
      const plans = [
        plan(s, [place("b1", "drinks", daily("18:00", "23:30")), place("b2", "drinks", daily("18:00", "23:00"))]),
        plan(night, nightMatches()),
      ];
      for (const p of plans) {
        expect(Object.keys(p).sort()).toEqual(["blocks", "items", "kind", "matches", "note"]);
        for (const b of p.blocks) expect(Object.keys(b).sort()).toEqual(["fits", "lead", "start"]);
        for (const m of p.matches) expect(Object.keys(m).sort()).toEqual(["id", "role"]);
        expect(JSON.stringify({ items: p.items, blocks: p.blocks, matches: p.matches })).not.toMatch(
          /periods|truncated|hours|"open"|"close"|"place"|"day"|minute/i,
        );
        expect([noteChecked("2026-11-27"), NOTE_GENERIC]).toContain(p.note);
      }
    });

    it("no plan cases unchanged", () => {
      expect(resultsPlan({ setup: night, matches: [place("m", "activity", daily("10:00", "18:00"))], fetchedAt: T })).toBeNull();
      expect(resultsPlan({ setup: null, matches: [place("r", "meal")], fetchedAt: T })).toBeNull();
      expect(resultsPlan({ setup: night, matches: [], fetchedAt: T })).toBeNull();
    });
  });

  it("AT31: no account data", () => {
    for (const f of ["planner.ts", "results-plan.ts", "opening-hours.ts", "plan-day.ts"]) {
      expect(readFileSync(new URL(`./${f}`, import.meta.url), "utf8")).not.toMatch(/lib\/auth|interests|account/i);
    }
  });
});
