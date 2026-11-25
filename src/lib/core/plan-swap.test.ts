import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseOpeningHours, type PlaceHours } from "./opening-hours";
import {
  KEEP_THIS,
  SWAP_HINT,
  SWAP_IN,
  alsoMatches,
  anySwappable,
  initialSwap,
  planExplanation,
  swapOptions,
  uniqueTitles,
  swapReducer,
  tileLine,
  type SwapAction,
  type SwapState,
} from "./plan-swap";
import type { PlanRole } from "./planner";
import { computeGroupResults } from "./results";
import { resultsPlan, type PlanMatch, type ResultsPlan } from "./results-plan";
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
const untimed: StoredSetup = { occasion: "date", time: null, day: null };
const T = new Date("2026-11-27T12:00:00Z");

function plan(setup: StoredSetup | null, matches: PlanMatch[]): ResultsPlan {
  const p = resultsPlan({ setup, matches, fetchedAt: T });
  if (p === null) throw new Error("expected a plan");
  return p;
}
const lines = (p: ResultsPlan) => p.items.map((i) => i.line);
const ids = (p: ResultsPlan) => p.items.map((i) => i.id);
const unplaced = (p: ResultsPlan) => p.matches.map((m) => m.id).filter((id) => !ids(p).includes(id));

const titles: Record<string, string> = {
  r: "Luigi's",
  A: "Luigi's",
  B: "Bella",
  a: "Arcade Bar",
  b: "The Tap",
  x: "Night Owl",
  c: "Bean There",
  m: "City Museum",
  u: "Mystery Spot",
  cafe: "Coffee walk",
  bar: "Cocktail bar",
  bowl: "Bowling",
  arc: "Arcade",
  mus: "Museum",
  nr: "New restaurant",
  sf: "Street food",
  cb: "Cocktail bar",
  b1: "Bar One",
  b2: "Bar Two",
  b3: "Bar Three",
  b4: "Bar Four",
  nm: "Near miss",
};

function run(p: ResultsPlan, actions: SwapAction[]): SwapState {
  return actions.reduce((s, a) => swapReducer(p, titles, s, a), initialSwap(p));
}
const toggle = (block: number): SwapAction => ({ type: "toggle", block });
const choose = (block: number, pick: string | null): SwapAction => ({ type: "choose", block, pick });
// Open the block, then choose.
const swap = (block: number, pick: string | null): SwapAction[] => [toggle(block), choose(block, pick)];
const opts = (p: ResultsPlan, s: SwapState, i: number) => swapOptions(p, s.placed, i);

const P1 = () =>
  plan(night, [place("r", "meal"), place("a", "activity"), place("b", "drinks"), place("c", "treat"), place("m", "activity", daily("10:00", "23:00"))]);
const P2 = () =>
  plan(night, [place("r", "meal"), place("a", "activity"), place("b", "drinks"), place("m", "activity", daily("10:00", "23:30"))]);
const P6 = () =>
  plan(night, [place("r", "meal"), place("b", "drinks"), place("c", "treat"), place("m", "activity", daily("10:00", "23:00"))]);
const P7 = () =>
  plan({ occasion: "night_out", time: { block: "custom", start: 1320, end: 1410 }, day: "2026-11-27" }, [
    place("b1", "drinks", daily("18:00", "23:30")),
    place("b2", "drinks", daily("18:00", "23:00")),
    place("b3", "drinks", daily("22:00", "02:00")),
    place("b4", "drinks", daily("22:30", "02:00")),
  ]);
const P8 = () =>
  plan(night, [place("r", "meal"), place("a", "activity"), place("b", "drinks"), place("x", "drinks"), place("u", "activity", null)]);
const P9 = () => plan(night, [place("A", "meal"), place("B", "meal"), place("a", "activity"), place("b", "drinks")]);
const U5 = () =>
  plan(untimed, [curated("bar", "drinks"), curated("bowl", "activity"), curated("cafe", "treat"), curated("arc", "activity"), curated("mus", "activity")]);
const C4 = () =>
  plan(dinner, [curated("nr", "meal"), curated("bowl", "activity"), curated("sf", "meal"), curated("cb", "drinks")]);
const N1 = () => plan(night, [place("x", "drinks")]);

describe("fixtures", () => {
  it("place what the cases expect", () => {
    const check = (p: ResultsPlan, placed: (string | null)[], rest: string[]) => {
      expect(ids(p)).toEqual(placed);
      expect(alsoMatches(p, placed)).toEqual(rest);
    };
    check(P1(), ["r", "a", "b", "c"], ["m"]);
    check(P2(), ["r", "a", "b", null], ["m"]);
    check(P6(), ["r", "m", "b", "c"], []);
    check(P7(), ["b1"], ["b2", "b3", "b4"]);
    check(P8(), ["r", "a", "b", "x"], ["u"]);
    check(P9(), ["A", "a", "b", null], ["B"]);
    check(U5(), ["bowl", "arc", "bar", "mus"], ["cafe"]);
    check(C4(), ["nr", "bowl"], ["sf", "cb"]);
    check(N1(), [null, null, "x", null], []);
  });
});

describe("plan-swap", () => {
  it("initial state matches the generated plan", () => {
    for (const p of [P1(), P2(), P6(), P7(), P8(), P9(), U5(), C4(), N1()]) {
      const { placed } = initialSwap(p);
      expect(placed).toEqual(ids(p));
      expect(alsoMatches(p, placed)).toEqual(unplaced(p));
      p.items.forEach((it, i) => expect(tileLine(p, placed, i)).toBe(it.line));
    }
  });

  it("AT1: swap the arcade block for the museum", () => {
    const p = P1();
    expect(opts(p, initialSwap(p), 1)).toEqual(["m", null]);
    const s = run(p, swap(1, "m"));
    expect(s.placed).toEqual(["r", "m", "b", "c"]);
    expect(s.open).toBeNull();
    expect(tileLine(p, s.placed, 1)).toBe("8:30 PM – 10 PM · Something fun");
    const also = alsoMatches(p, s.placed);
    expect(also).toEqual(["a"]);
    expect(s.said).toBe("8:30 PM – 10 PM is now City Museum");
    expect([...s.placed.filter(Boolean), ...also].sort()).toEqual(["a", "b", "c", "m", "r"]);
  });

  it("AT2: placed matches aren't offered; label follows; Free time", () => {
    const p1 = P1();
    expect(opts(p1, initialSwap(p1), 2)).toEqual([null]);
    const p = P2();
    expect(opts(p, initialSwap(p), 2)).toEqual(["m", null]);
    expect(tileLine(p, initialSwap(p).placed, 2)).toBe("10 PM – 11:30 PM · Drinks");
    const s = run(p, swap(2, "m"));
    expect(tileLine(p, s.placed, 2)).toBe("10 PM – 11:30 PM · Something fun");
    expect(alsoMatches(p, s.placed)).toEqual(["b"]);
    const t = swapReducer(p, titles, swapReducer(p, titles, s, toggle(0)), choose(0, null));
    expect(tileLine(p, t.placed, 0)).toBe("7 PM – 8:30 PM · Free time");
    expect(t.placed[0]).toBeNull();
    expect(alsoMatches(p, t.placed)).toEqual(["r", "b"]);
    expect(t.said).toBe("7 PM – 8:30 PM is now Free time");
  });

  it("AT3: options don't depend on who is looking", () => {
    const a = P1();
    const b = P1();
    a.blocks.forEach((_, i) => expect(opts(a, initialSwap(a), i)).toEqual(opts(b, initialSwap(b), i)));
    expect(swapOptions.length).toBe(3);
    expect(swapReducer.length).toBe(4);
    const solo = plan(
      { occasion: "solo", time: { block: "custom", start: 840, end: 1020 }, day: "2026-11-27" },
      [place("mus", "activity"), place("cafe", "treat"), place("bowl", "activity")],
    );
    expect(ids(solo)).toEqual(["mus", "bowl"]);
    expect(opts(solo, initialSwap(solo), 0)).toEqual(["cafe", null]);
  });

  it("AT4: curated options", () => {
    const p = C4();
    const s = initialSwap(p);
    expect(opts(p, s, 0)).toEqual(["sf", "cb", null]);
    expect(opts(p, s, 1)).toEqual(["cb", null]);
  });

  it("AT5: untimed step swap", () => {
    const p = U5();
    expect(lines(p)).toEqual(["1 · Something fun", "2 · Something fun", "3 · Drinks", "4 · Something fun"]);
    const s0 = initialSwap(p);
    expect(opts(p, s0, 2)).toEqual(["cafe"]);
    const opened = swapReducer(p, titles, s0, toggle(2));
    expect(swapReducer(p, titles, opened, choose(2, null))).toBe(opened);
    const s = swapReducer(p, titles, opened, choose(2, "cafe"));
    expect(tileLine(p, s.placed, 2)).toBe("3 · Coffee & sweets");
    expect(alsoMatches(p, s.placed)).toEqual(["bar"]);
    expect(s.said).toBe("Step 3 is now Coffee walk");
  });

  it("AT6: fill a Free time block", () => {
    const p = P6();
    expect(opts(p, initialSwap(p), 1)).toEqual([null]);
    const s = run(p, swap(1, null));
    expect(alsoMatches(p, s.placed)).toEqual(["m"]);
    expect(opts(p, s, 1)).toEqual(["m"]);
    expect(opts(p, s, 2)).toEqual([null]);
    expect(opts(p, s, 3)).toEqual([null]);
    const t = swapReducer(p, titles, swapReducer(p, titles, s, toggle(1)), choose(1, "m"));
    expect(tileLine(p, t.placed, 1)).toBe("8:30 PM – 10 PM · Something fun");
  });

  it("AT7: only open bars offered", () => {
    const p = P7();
    expect(opts(p, initialSwap(p), 0)).toEqual(["b3", null]);
    const s = run(p, swap(0, null));
    expect(alsoMatches(p, s.placed)).toEqual(["b1", "b2", "b3", "b4"]);
    expect(opts(p, s, 0)).toEqual(["b1", "b3"]);
  });

  it("AT8: unknown hours fit every block", () => {
    const p = P8();
    const s = initialSwap(p);
    for (let i = 0; i < 4; i++) expect(opts(p, s, i)).toEqual(["u", null]);
  });

  it("AT9: one meal", () => {
    const p = P9();
    const s = initialSwap(p);
    expect(opts(p, s, 1)).toEqual([null]);
    expect(opts(p, s, 3)).toEqual([]);
    expect(opts(p, s, 0)).toEqual(["B", null]);
    const t = run(p, swap(0, "B"));
    expect(alsoMatches(p, t.placed)).toEqual(["A"]);
    expect(opts(p, t, 1)).toEqual([null]);
    expect(opts(p, t, 3)).toEqual([]);
    expect(opts(p, t, 0)).toEqual(["A", null]);
  });

  it("AT10: identical options for unanimous and one-pass groups", () => {
    const deck = ["r", "a", "x"];
    const A = [deck, deck, deck, deck, deck];
    const B = [["r", "a", "x"], ["r", "a", "x"], ["r", "a"], ["a", "x"], ["r", "x"]];
    const roles: Record<string, PlanRole> = { r: "meal", a: "activity", x: "drinks" };
    const hours: Record<string, PlaceHours> = { r: ALL_DAY, a: daily("10:00", "23:00"), x: ALL_DAY };
    const mk = (r: { matches: string[] }) => r.matches.map((id) => place(id, roles[id], hours[id]));
    const pa = plan(night, mk(computeGroupResults(deck, A, 5)));
    const pb = plan(night, mk(computeGroupResults(deck, B, 5)));
    expect(ids(pa)).toEqual(["r", "a", "x", null]);
    expect(ids(pb)).toEqual(["r", "a", "x", null]);
    pa.blocks.forEach((_, i) => expect(opts(pa, initialSwap(pa), i)).toEqual(opts(pb, initialSwap(pb), i)));
    const actions = [...swap(1, null), toggle(0)];
    const sa = run(pa, actions);
    const sb = run(pb, actions);
    expect(sa).toEqual(sb);
    expect(JSON.stringify([sa, sb])).not.toMatch(/everyone|unanimous|\d+ of \d+|liked|count/i);
  });

  it("AT11: options are only matches", () => {
    for (const p of [P1(), P7(), P9(), U5(), C4()]) {
      const matchIds = p.matches.map((m) => m.id);
      const s0 = initialSwap(p);
      p.blocks.forEach((_, i) => {
        const open = swapReducer(p, titles, s0, toggle(i));
        for (const o of opts(p, open, i)) {
          if (o === null) continue;
          expect(matchIds).toContain(o);
          expect(s0.placed).not.toContain(o);
          expect(o).not.toBe("nm");
          const after = swapReducer(p, titles, open, choose(i, o));
          for (let j = 0; j < p.blocks.length; j++) {
            for (const q of opts(p, after, j)) {
              if (q === null) continue;
              expect(matchIds).toContain(q);
              expect(after.placed).not.toContain(q);
            }
          }
        }
      });
    }
  });

  it("AT15: swapping back restores the plan", () => {
    const p = P1();
    const s = run(p, [...swap(1, "m"), ...swap(1, "a")]);
    expect(s.placed).toEqual(ids(p));
    expect(alsoMatches(p, s.placed)).toEqual(unplaced(p));
    p.items.forEach((it, i) => expect(tileLine(p, s.placed, i)).toBe(it.line));
  });

  it("AT16: nothing to swap", () => {
    const u = plan(untimed, [curated("x", "drinks"), curated("w", "activity"), curated("c", "treat")]);
    const su = initialSwap(u);
    u.blocks.forEach((_, i) => expect(opts(u, su, i)).toEqual([]));
    expect(anySwappable(u, su.placed)).toBe(false);
    expect(swapReducer(u, titles, su, toggle(0))).toBe(su);

    const t = plan(night, [place("r", "meal"), place("a", "activity"), place("b", "drinks"), place("x", "drinks")]);
    expect(ids(t)).toEqual(["r", "a", "b", "x"]);
    t.blocks.forEach((_, i) => expect(opts(t, initialSwap(t), i)).toEqual([null]));

    const n = N1();
    const sn = initialSwap(n);
    expect([0, 1, 3].map((i) => opts(n, sn, i))).toEqual([[], [], []]);
    expect(opts(n, sn, 2)).toEqual([null]);
  });

  it("AT17: everything Free time keeps the plan", () => {
    const p = N1();
    const note = p.note;
    const s = run(p, swap(2, null));
    expect(s.placed.every((x) => x === null)).toBe(true);
    expect(alsoMatches(p, s.placed)).toEqual(["x"]);
    p.blocks.forEach((_, i) => {
      expect(tileLine(p, s.placed, i).endsWith(" · Free time")).toBe(true);
      expect(opts(p, s, i)).toEqual(["x"]);
    });
    expect(anySwappable(p, s.placed)).toBe(true);
    expect(p.note).toBe(note);
  });

  it("AT18: one open tile", () => {
    const p = P1();
    const s0 = initialSwap(p);
    const go = (s: SwapState, a: SwapAction) => swapReducer(p, titles, s, a);
    const o0 = go(s0, toggle(0));
    expect(o0.open).toBe(0);
    const o1 = go(o0, toggle(1));
    expect(o1.open).toBe(1);
    expect(go(o1, toggle(1)).open).toBeNull();
    const closed = go(o1, { type: "close" });
    expect(closed.open).toBeNull();
    expect(closed.placed).toBe(o1.placed);
    expect(go(o1, choose(0, "m"))).toBe(o1);
    expect(go(s0, toggle(9))).toBe(s0);
    expect(go(s0, toggle(-1))).toBe(s0);
    expect(go(s0, { type: "close" })).toBe(s0);
  });

  it("AT20: explanation copy", () => {
    const tail = " Tap a block to swap it. Swaps are just on your screen.";
    const leads = {
      pair: "Made from what you both said yes to.",
      group: "Made from what your group said yes to.",
      solo: "Made from what you liked.",
    } as const;
    const all: string[] = [SWAP_IN, KEEP_THIS, SWAP_HINT, "8:30 PM – 10 PM is now City Museum", "7 PM – 8:30 PM is now Free time", "Step 3 is now Coffee walk"];
    for (const k of ["pair", "group", "solo"] as const) {
      expect(planExplanation(k, true)).toBe(leads[k] + tail);
      expect(planExplanation(k, false)).toBe(`${leads[k]} Swaps are just on your screen.`);
      all.push(planExplanation(k, true), planExplanation(k, false));
    }
    for (const s of all) expect(s).not.toMatch(/interest|profile|invitee|we'll change|update/i);
  });

  it("pure module", () => {
    const src = readFileSync(new URL("./plan-swap.ts", import.meta.url), "utf8");
    const from = [...src.matchAll(/^import .* from "(.+)";$/gm)].map((m) => m[1]);
    expect(from.sort()).toEqual(["./group", "./planner", "./results-plan"]);
    expect(src).toMatch(/^import type \{ GroupKind \} from "\.\/group";$/m);
    expect(src).toMatch(/^import type \{ ResultsPlan \} from "\.\/results-plan";$/m);
    expect(src).not.toMatch(/fetch\(|console\.|logEvent|server-only|localStorage|sessionStorage|document\./);
  });
});

describe("uniqueTitles", () => {
  it("suffixes repeated titles and keeps distinct ones", () => {
    expect(
      uniqueTitles([
        { id: "a", title: "Restaurant" },
        { id: "b", title: "Cafe" },
        { id: "c", title: "Restaurant" },
        { id: "d", title: "Restaurant" },
      ]),
    ).toEqual({ a: "Restaurant", b: "Cafe", c: "Restaurant 2", d: "Restaurant 3" });
  });
  it("never collides with an existing title", () => {
    const t = uniqueTitles([
      { id: "a", title: "Bar" },
      { id: "b", title: "Bar 2" },
      { id: "c", title: "Bar" },
    ]);
    expect(new Set(Object.values(t)).size).toBe(3);
  });
});
