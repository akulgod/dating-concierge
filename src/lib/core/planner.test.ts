import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PLACE_KINDS } from "./places";
import {
  KIND_ROLES,
  blockCount,
  blockLabel,
  fillBlocks,
  roleForKind,
  roleForSlug,
  splitWindow,
  timedLine,
  untimedLine,
  type PlanItem,
  type PlanRole,
  type Span,
} from "./planner";

const all = () => true;
const items = (...pairs: [string, PlanRole][]): PlanItem[] => pairs.map(([id, role]) => ({ id, role }));
const ids = (r: ReturnType<typeof fillBlocks>) => r.fills.map((f) => f.id);

describe("planner", () => {
  it("roles", () => {
    for (const s of ["new-restaurant", "street-food", "cooking-together"]) expect(roleForSlug(s)).toBe("meal");
    expect(roleForSlug("cocktail-bar")).toBe("drinks");
    for (const s of ["coffee-walk", "dessert-run"]) expect(roleForSlug(s)).toBe("treat");
    for (const s of ["bowling", "museum", "karaoke", "not-a-slug", "__proto__", "constructor"]) {
      expect(roleForSlug(s)).toBe("activity");
    }
    expect(roleForKind("restaurant")).toBe("meal");
    expect(roleForKind("bar")).toBe("drinks");
    expect(roleForKind("cafe")).toBe("treat");
    for (const k of ["bowling_alley", "arcade", "escape_room", "park", "museum"] as const) {
      expect(roleForKind(k)).toBe("activity");
    }
    expect(PLACE_KINDS.every((k) => KIND_ROLES[k])).toBe(true);
  });

  it("AT11: unlisted activity is activity", () => {
    const slugs = ["bowling", "movie-night-out", "picnic", "arcade", "museum", "climbing", "live-music", "hike",
      "board-game-cafe", "mini-golf", "comedy-show", "farmers-market", "escape-room", "theatre", "cycling",
      "stargazing", "spa-day", "karaoke", "workshop"];
    expect(slugs).toHaveLength(19);
    for (const s of slugs) expect(roleForSlug(s)).toBe("activity");
  });

  it("AT6: block count", () => {
    const got = [60, 150, 180, 240, 270, 330, 360, 720].map(blockCount);
    expect(got).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    expect(splitWindow(1140, 1200)).toHaveLength(1);
    expect(splitWindow(1140, 1290)).toHaveLength(1);
    expect(splitWindow(420, 1140)).toHaveLength(4);
  });

  it("AT7: split", () => {
    expect(splitWindow(1080, 1380)).toEqual([
      { start: 1080, end: 1200 }, { start: 1200, end: 1290 }, { start: 1290, end: 1380 },
    ]);
    expect(splitWindow(1260, 180)).toEqual([
      { start: 1260, end: 1350 }, { start: 1350, end: 1440 }, { start: 1440, end: 1530 }, { start: 1530, end: 1620 },
    ]);
    const s = splitWindow(1140, 60);
    expect(s.map((x) => x.start)).toEqual([1140, 1230, 1320, 1410]);
    expect(s[3].end).toBe(1500);
    expect(splitWindow(1140, 1320)).toEqual([{ start: 1140, end: 1230 }, { start: 1230, end: 1320 }]);
    expect(splitWindow(660, 840)).toEqual([{ start: 660, end: 750 }, { start: 750, end: 840 }]);

    for (let start = 0; start < 1440; start += 30) {
      for (let len = 60; len <= 720; len += 30) {
        const spans = splitWindow(start, (start + len) % 1440);
        expect(spans[0].start).toBe(start);
        expect(spans[spans.length - 1].end).toBe(start + len);
        const lens = spans.map((x) => x.end - x.start);
        spans.forEach((x, i) => {
          if (i > 0) expect(x.start).toBe(spans[i - 1].end);
          expect((x.end - x.start) % 30).toBe(0);
          if (i > 0) expect(lens[i]).toBeLessThanOrEqual(lens[i - 1]);
        });
        expect(Math.max(...lens) - Math.min(...lens)).toBeLessThanOrEqual(30);
      }
    }
  });

  it("lines", () => {
    expect(timedLine({ start: 1140, end: 1230 }, "Dinner")).toBe("7 PM – 8:30 PM · Dinner");
    expect(timedLine({ start: 1410, end: 1500 }, "Late-night drinks")).toBe("11:30 PM – 1 AM · Late-night drinks");
    expect(timedLine({ start: 1440, end: 1530 }, "Something fun")).toBe("12 AM – 1:30 AM · Something fun");
    expect(untimedLine(1, "Dinner")).toBe("1 · Dinner");
  });

  it("AT10: pass order", () => {
    const one = (start: number, its: PlanItem[]) => fillBlocks([{ start, end: start + 90 }], its, all).fills[0].id;
    const a = items(["cafe", "treat"], ["rest", "meal"]);
    expect(one(660, a)).toBe("rest");
    expect(blockLabel("meal", 660)).toBe("Brunch");
    expect(one(690, a)).toBe("rest");
    expect(blockLabel("meal", 690)).toBe("Lunch");
    const b = items(["rest", "meal"], ["bowl", "activity"]);
    expect(one(810, b)).toBe("rest");
    expect(one(840, b)).toBe("bowl");
    const c = items(["bowl", "activity"], ["rest", "meal"]);
    expect(one(1020, c)).toBe("bowl");
    expect(one(1050, c)).toBe("rest");
    expect(blockLabel("meal", 1050)).toBe("Dinner");
    const d = items(["arcade", "activity"], ["bar", "drinks"]);
    expect(one(1230, d)).toBe("arcade");
    expect(one(1260, d)).toBe("bar");
    expect(blockLabel("drinks", 1260)).toBe("Drinks");
    expect(blockLabel("drinks", 1320)).toBe("Drinks");
    expect(blockLabel("drinks", 1350)).toBe("Late-night drinks");
    expect(blockLabel("meal", 1320)).toBe("Dinner");
    expect(blockLabel("meal", 1350)).toBe("Late-night bite");
    expect(one(1320, items(["rest", "meal"]))).toBe("rest");
  });

  it("label edges", () => {
    expect(blockLabel("meal", 299)).toBe("Late-night bite");
    expect(blockLabel("meal", 300)).toBe("Brunch");
    expect(blockLabel("meal", 689)).toBe("Brunch");
    expect(blockLabel("meal", 1019)).toBe("Lunch");
    expect(blockLabel("meal", 1349)).toBe("Dinner");
    expect(blockLabel("meal", 1440 + 60)).toBe("Late-night bite");
    expect(blockLabel("drinks", 299)).toBe("Late-night drinks");
    expect(blockLabel("drinks", 300)).toBe("Drinks");
  });

  it("AT11: earlier match wins", () => {
    const r = fillBlocks([{ start: 1140, end: 1230 }], items(["r1", "meal"], ["r2", "meal"]), all);
    expect(ids(r)).toEqual(["r1"]);
    expect(r.rest).toEqual(["r2"]);
  });

  it("at most one meal", () => {
    const r = fillBlocks(splitWindow(1140, 60), items(["r1", "meal"], ["r2", "meal"]), all);
    expect(ids(r)).toEqual(["r1", null, null, null]);
    expect(r.rest).toEqual(["r2"]);
  });

  it("worked example: Night out", () => {
    const r = fillBlocks(
      splitWindow(1140, 60),
      items(["restaurant", "meal"], ["arcade", "activity"], ["bar1", "drinks"], ["bar2", "drinks"]),
      all,
    );
    expect(ids(r)).toEqual(["restaurant", "arcade", "bar1", "bar2"]);
    expect(r.rest).toEqual([]);
  });

  it("worked example: only a bar", () => {
    const r = fillBlocks(splitWindow(1140, 60), items(["bar", "drinks"]), all);
    expect(ids(r)).toEqual([null, null, "bar", null]);
  });

  it("fits is respected", () => {
    const r = fillBlocks(
      splitWindow(1140, 60),
      items(["restaurant", "meal"], ["museum", "activity"], ["bar", "drinks"]),
      (id) => id !== "museum",
    );
    expect(ids(r)).toEqual(["restaurant", null, "bar", null]);
    expect(r.rest).toEqual(["museum"]);
  });

  it("fits gets the block span", () => {
    const spans = splitWindow(1140, 60);
    const seen: Span[] = [];
    fillBlocks(spans, items(["a", "meal"], ["b", "activity"], ["c", "drinks"]), (_id, span) => {
      seen.push(span);
      return true;
    });
    expect(seen.length).toBeGreaterThan(0);
    for (const s of seen) expect(spans).toContainEqual(s);
  });

  it("untimed example", () => {
    const r = fillBlocks(
      splitWindow(1140, 60),
      items(["bar", "drinks"], ["bowling", "activity"], ["cafe", "treat"]),
      all,
    );
    expect(ids(r)).toEqual(["bowling", "cafe", "bar", null]);
  });

  it("R6: no swipe inputs", () => {
    const src = readFileSync(new URL("./planner.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/\blikes?\b|liked|swipe|participant|\bcounts?\b|\brounds?\b|interest|auth/i);
  });
});
