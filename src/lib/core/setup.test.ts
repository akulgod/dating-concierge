import { describe, expect, it } from "vitest";
import { initialFlow } from "./setup-flow";
import {
  NOT_SURE, OCCASIONS, PICK_OWN, TIME_BLOCKS, TIME_OPTIONS, formatTime, isValidWindow,
   parseSetup, prefillFrom, summaryLine, windowMinutes,
} from "./setup";

const NOW = new Date("2026-11-27T12:00:00Z");
const raw = (o: Partial<Record<"occasion" | "when" | "timeStart" | "timeEnd" | "groupSize" | "day", unknown>> = {}) => ({
  occasion: "birthday", when: "night", timeStart: null, timeEnd: null, groupSize: "2", day: "unsure", ...o,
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
    expect(summaryLine({ occasion: "birthday", time: { block: "night", start: 1140, end: 60 }, day: null }, 4)).toBe("🎂 Birthday · 4 people · 7 PM – 1 AM");
    expect(summaryLine({ occasion: "solo", time: { block: "afternoon", start: 840, end: 1080 }, day: null }, 1)).toBe("🧭 Solo adventure · Just you · 2 PM – 6 PM");
  });
  it("AT7: summary without time", () => {
    expect(summaryLine({ occasion: "night_out", time: null, day: null }, 2)).toBe("🍻 Night out with friends · 2 people");
  });
  it("parseSetup: valid", () => {
    expect(parseSetup(raw(), NOW)).toEqual({ occasion: "birthday", time: { block: "night", start: 1140, end: 60 }, day: null, groupSize: 2 });
    expect(parseSetup(raw({ when: "none", day: undefined }), NOW)).toEqual({ occasion: "birthday", time: null, day: null, groupSize: 2 });
    expect(parseSetup(raw({ when: "custom", timeStart: "1260", timeEnd: "120" }), NOW)).toEqual({
      occasion: "birthday", time: { block: "custom", start: 1260, end: 120 }, day: null, groupSize: 2,
    });
  });
  it("AT8: parseSetup rejects", () => {
    for (const occasion of ["wedding", null, "", new Blob(["x"])]) expect(parseSetup(raw({ occasion }), NOW)).toBeNull();
    for (const when of ["lunch", null]) expect(parseSetup(raw({ when }), NOW)).toBeNull();
    const c = (timeStart: unknown, timeEnd: unknown) => raw({ when: "custom", timeStart, timeEnd });
    expect(parseSetup(c("420", "1170"), NOW)).toBeNull();
    expect(parseSetup(c("1140", "1140"), NOW)).toBeNull();
    expect(parseSetup(c("1140.5", "1200"), NOW)).toBeNull();
    expect(parseSetup(c("-30", "60"), NOW)).toBeNull();
    expect(parseSetup(c("1140", null), NOW)).toBeNull();
    expect(parseSetup(raw({ when: "brunch", timeStart: "660" }), NOW)).toBeNull();
  });
  it("AT38: day required with a time", () => {
    expect(parseSetup(raw({ day: undefined }), NOW)).toBeNull();
    expect(parseSetup(raw({ day: null }), NOW)).toBeNull();
    expect(parseSetup(raw({ day: new Blob(["2026-11-28"]) }), NOW)).toBeNull();
  });
  it("AT38: no day without a time", () => {
    for (const day of ["2026-11-28", "unsure", ""]) expect(parseSetup(raw({ when: "none", day }), NOW)).toBeNull();
    expect(parseSetup(raw({ when: "none", day: null }), NOW)).toEqual({ occasion: "birthday", time: null, day: null, groupSize: 2 });
  });
  it("AT38: bad dates", () => {
    for (const day of ["2026-02-30", "28/11/2026", "2026-11-28T10:00", "2026-11-25", "2026-12-05", "", "Unsure"]) {
      expect(parseSetup(raw({ day }), NOW)).toBeNull();
    }
  });
  it("AT38: accepted dates", () => {
    expect(parseSetup(raw({ day: "2026-11-26" }), NOW)?.day).toBe("2026-11-26");
    expect(parseSetup(raw({ day: "2026-12-04" }), NOW)?.day).toBe("2026-12-04");
    expect(parseSetup(raw({ day: "unsure" }), NOW)).toEqual({ occasion: "birthday", time: { block: "night", start: 1140, end: 60 }, day: null, groupSize: 2 });
    expect(parseSetup(raw({ when: "custom", timeStart: "1260", timeEnd: "120", day: "2026-11-28" }), NOW)).toEqual({
      occasion: "birthday", time: { block: "custom", start: 1260, end: 120 }, day: "2026-11-28", groupSize: 2,
    });
  });
  it("group size required", () => {
    expect(parseSetup(raw({ groupSize: null }), NOW)).toBeNull();
  });
  it("group size: 1 to 6", () => {
    for (const n of [1, 2, 3, 4, 5, 6]) expect(parseSetup(raw({ groupSize: String(n) }), NOW)?.groupSize).toBe(n);
  });
  it("AT8: bad group sizes", () => {
    for (const groupSize of ["0", "7", "2.5", "", " 3", "abc", new Blob(["3"])]) expect(parseSetup(raw({ groupSize }), NOW)).toBeNull();
  });
  it("summary with N", () => {
    const night = { block: "night", start: 1140, end: 60 } as const;
    expect(summaryLine({ occasion: "birthday", time: night, day: null }, 4)).toBe("🎂 Birthday · 4 people · 7 PM – 1 AM");
    expect(summaryLine({ occasion: "solo", time: null, day: null }, 1)).toBe("🧭 Solo adventure · Just you");
  });
  it("AT59: pre-fill group size", () => {
    expect(prefillFrom({ setup: null, areaText: null, groupSize: 2 }).groupSize).toBeNull();
    expect(prefillFrom({ setup: { occasion: "date", time: null, day: null }, areaText: null, groupSize: 4 }).groupSize).toBe(4);
  });
  it("AT59: pre-fill", () => {
    expect(prefillFrom({ setup: null, areaText: "Pune", groupSize: 2 })).toEqual({ occasion: null, when: null, area: "Pune", groupSize: null, day: null });
    expect(prefillFrom({ setup: null, areaText: null, groupSize: 2 }).area).toBe("");
    expect(prefillFrom({ setup: { occasion: "date", time: null, day: null }, areaText: "x", groupSize: 2 }).when).toEqual({ kind: "none" });
    expect(prefillFrom({ setup: { occasion: "date", time: { block: "custom", start: 1260, end: 120 }, day: null }, areaText: null, groupSize: 2 }).when)
      .toEqual({ kind: "custom", start: 1260, end: 120 });
    expect(prefillFrom({ setup: { occasion: "date", time: { block: "night", start: 1140, end: 60 }, day: null }, areaText: null, groupSize: 2 }).when)
      .toEqual({ kind: "block", id: "night" });
  });
  const dinner = { block: "dinner", start: 1140, end: 1320 } as const;
  it("AT37: summary with a day", () => {
    expect(summaryLine({ occasion: "date", time: dinner, day: "2026-11-28" }, 2)).toBe("💘 Date · 2 people · Sat 28 Nov · 7 PM – 10 PM");
  });
  it("AT37/AT20: summary without a day", () => {
    const line = summaryLine({ occasion: "date", time: dinner, day: null }, 2);
    expect(line).toBe("💘 Date · 2 people · 7 PM – 10 PM");
    expect(line).not.toContain("Not sure");
  });
  it("AT37: untimed summary", () => {
    expect(summaryLine({ occasion: "date", time: null, day: null }, 2)).toBe("💘 Date · 2 people");
  });
  it("solo with a day", () => {
    expect(summaryLine({ occasion: "solo", time: { block: "afternoon", start: 840, end: 1080 }, day: "2026-12-01" }, 1))
      .toBe("🧭 Solo adventure · Just you · Tue 1 Dec · 2 PM – 6 PM");
  });
  it("AT41: pre-fill the day", () => {
    const p = (setup: Parameters<typeof prefillFrom>[0]["setup"]) => prefillFrom({ setup, areaText: null, groupSize: 2 }).day;
    expect(p({ occasion: "date", time: dinner, day: "2026-11-28" })).toEqual({ kind: "date", day: "2026-11-28" });
    expect(p({ occasion: "date", time: dinner, day: null })).toEqual({ kind: "unsure" });
    expect(p({ occasion: "date", time: null, day: null })).toBeNull();
    expect(p(null)).toBeNull();
  });
  it("AT41: end to end pre-fill", () => {
    const pre = prefillFrom({ setup: { occasion: "date", time: dinner, day: "2026-11-28" }, areaText: null, groupSize: 2 });
    expect(initialFlow(pre, "2026-11-27").day).toEqual({ kind: "date", day: "2026-11-28" });
    expect(initialFlow(pre, "2026-11-29").day).toBeNull();
    const unsure = prefillFrom({ setup: { occasion: "date", time: dinner, day: null }, areaText: null, groupSize: 2 });
    expect(initialFlow(unsure, "2026-11-27").day).toEqual({ kind: "unsure" });
  });
});
