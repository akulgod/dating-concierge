import { describe, expect, it } from "vitest";
import {
  NOT_SURE, OCCASIONS, PICK_OWN, TIME_BLOCKS, TIME_OPTIONS, formatTime, isValidWindow,
  parseSetup, prefillFrom, summaryLine, windowMinutes,
} from "./setup";

const raw = (o: Partial<Record<"occasion" | "when" | "timeStart" | "timeEnd" | "groupSize", unknown>> = {}) => ({
  occasion: "birthday", when: "night", timeStart: null, timeEnd: null, groupSize: null, ...o,
});

describe("setup rules", () => {
  it("lists match the spec", () => {
    expect(OCCASIONS.map((o) => [o.id, o.emoji, o.label])).toEqual([
      ["date", "💘", "Date"], ["night_out", "🍻", "Night out with friends"], ["birthday", "🎂", "Birthday"],
      ["solo", "🧭", "Solo adventure"], ["family", "🏡", "Family time"], ["hanging_out", "🛋️", "Just hanging out"],
    ]);
    expect(TIME_BLOCKS.map((b) => [b.id, b.label, b.emoji, b.start, b.end])).toEqual([
      ["brunch", "Brunch o'clock", "🥞", 660, 840], ["afternoon", "Lazy afternoon", "☀️", 840, 1080],
      ["dinner", "Dinner and a bit", "🍝", 1140, 1320], ["night", "Night out", "🌙", 1140, 60],
      ["late", "What's a curfew?", "🦉", 1260, 180],
    ]);
    expect(NOT_SURE.label).toBe("Not sure yet");
    expect(PICK_OWN.label).toBe("Pick my own");
  });
  it("AT5: 9 PM–2 AM is 5 hours", () => {
    expect(windowMinutes(1260, 120)).toBe(300);
    expect(isValidWindow(1260, 120)).toBe(true);
  });
  it("AT6: window bounds", () => {
    expect(isValidWindow(1140, 1170)).toBe(false);
    expect(isValidWindow(1140, 1140)).toBe(false);
    expect(isValidWindow(420, 1170)).toBe(false);
    expect(isValidWindow(1140, 1200)).toBe(true);
    expect(isValidWindow(420, 1140)).toBe(true);
  });
  it("invalid minutes", () => {
    for (const [s, e] of [[1275, 1395], [-30, 60], [1440, 60], [30.5, 120], [NaN, 60]]) {
      expect(isValidWindow(s, e)).toBe(false);
    }
  });
  it("formatTime", () => {
    expect([0, 30, 660, 720, 1290, 1410].map(formatTime)).toEqual(["12 AM", "12:30 AM", "11 AM", "12 PM", "9:30 PM", "11:30 PM"]);
  });
  it("TIME_OPTIONS", () => {
    expect(TIME_OPTIONS).toHaveLength(48);
    expect(TIME_OPTIONS[0]).toBe(0);
    expect(TIME_OPTIONS[47]).toBe(1410);
    expect(TIME_OPTIONS.every((v, i) => v === i * 30)).toBe(true);
  });
  it("summary line", () => {
    expect(summaryLine({ occasion: "birthday", time: { block: "night", start: 1140, end: 60 } }, 4)).toBe("🎂 Birthday · 4 people · 7 PM – 1 AM");
    expect(summaryLine({ occasion: "solo", time: { block: "afternoon", start: 840, end: 1080 } }, 1)).toBe("🧭 Solo adventure · Just you · 2 PM – 6 PM");
  });
  it("AT7: summary without time", () => {
    expect(summaryLine({ occasion: "night_out", time: null }, 2)).toBe("🍻 Night out with friends · 2 people");
  });
  it("parseSetup: valid", () => {
    expect(parseSetup(raw())).toEqual({ occasion: "birthday", time: { block: "night", start: 1140, end: 60 }, groupSize: 2 });
    expect(parseSetup(raw({ when: "none" }))).toEqual({ occasion: "birthday", time: null, groupSize: 2 });
    expect(parseSetup(raw({ when: "custom", timeStart: "1260", timeEnd: "120" }))).toEqual({
      occasion: "birthday", time: { block: "custom", start: 1260, end: 120 }, groupSize: 2,
    });
  });
  it("AT8: parseSetup rejects", () => {
    for (const occasion of ["wedding", null, "", new Blob(["x"])]) expect(parseSetup(raw({ occasion }))).toBeNull();
    for (const when of ["lunch", null]) expect(parseSetup(raw({ when }))).toBeNull();
    const c = (timeStart: unknown, timeEnd: unknown) => raw({ when: "custom", timeStart, timeEnd });
    expect(parseSetup(c("420", "1170"))).toBeNull();
    expect(parseSetup(c("1140", "1140"))).toBeNull();
    expect(parseSetup(c("1140.5", "1200"))).toBeNull();
    expect(parseSetup(c("-30", "60"))).toBeNull();
    expect(parseSetup(c("1140", null))).toBeNull();
    expect(parseSetup(raw({ when: "brunch", timeStart: "660" }))).toBeNull();
  });
  it("group size: absent means 2 (until T17)", () => {
    expect(parseSetup(raw({ groupSize: null }))?.groupSize).toBe(2);
  });
  it("group size: 1 to 6", () => {
    for (const n of [1, 2, 3, 4, 5, 6]) expect(parseSetup(raw({ groupSize: String(n) }))?.groupSize).toBe(n);
  });
  it("AT8: bad group sizes", () => {
    for (const groupSize of ["0", "7", "2.5", "", " 3", "abc", new Blob(["3"])]) expect(parseSetup(raw({ groupSize }))).toBeNull();
  });
  it("summary with N", () => {
    const night = { block: "night", start: 1140, end: 60 } as const;
    expect(summaryLine({ occasion: "birthday", time: night }, 4)).toBe("🎂 Birthday · 4 people · 7 PM – 1 AM");
    expect(summaryLine({ occasion: "solo", time: null }, 1)).toBe("🧭 Solo adventure · Just you");
  });
  it("AT59: pre-fill group size", () => {
    expect(prefillFrom({ setup: null, areaText: null, groupSize: 2 }).groupSize).toBeNull();
    expect(prefillFrom({ setup: { occasion: "date", time: null }, areaText: null, groupSize: 4 }).groupSize).toBe(4);
  });
  it("AT59: pre-fill", () => {
    expect(prefillFrom({ setup: null, areaText: "Pune", groupSize: 2 })).toEqual({ occasion: null, when: null, area: "Pune", groupSize: null });
    expect(prefillFrom({ setup: null, areaText: null, groupSize: 2 }).area).toBe("");
    expect(prefillFrom({ setup: { occasion: "date", time: null }, areaText: "x", groupSize: 2 }).when).toEqual({ kind: "none" });
    expect(prefillFrom({ setup: { occasion: "date", time: { block: "custom", start: 1260, end: 120 } }, areaText: null, groupSize: 2 }).when)
      .toEqual({ kind: "custom", start: 1260, end: 120 });
    expect(prefillFrom({ setup: { occasion: "date", time: { block: "night", start: 1140, end: 60 } }, areaText: null, groupSize: 2 }).when)
      .toEqual({ kind: "block", id: "night" });
  });
});
