import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DAY_UNSURE,
  addDays,
  dayNumber,
  dayTiles,
  formatDay,
  fromDayNumber,
  inCreateRange,
  isCalendarDate,
  localDate,
  utcDate,
  weekdayOf,
} from "./plan-day";

describe("isCalendarDate", () => {
  it("accepts real dates", () => {
    for (const s of ["2026-11-28", "2028-02-29", "2026-12-31"]) expect(isCalendarDate(s)).toBe(true);
  });
  it("rejects impossible dates, other shapes and non-strings", () => {
    const bad: unknown[] = [
      "2026-02-30",
      "2027-02-29",
      "2026-13-01",
      "2026-00-10",
      "28/11/2026",
      "2026-11-28T10:00",
      "2026-1-05",
      " 2026-11-28",
      "",
      null,
      "20261128",
      new Blob(["2026-11-28"]),
    ];
    for (const s of bad) expect(isCalendarDate(s)).toBe(false);
  });
});

describe("dayNumber round trip", () => {
  it("converts and adds days", () => {
    expect(fromDayNumber(dayNumber("2026-11-28"))).toBe("2026-11-28");
    expect(dayNumber("1970-01-02")).toBe(1);
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-11-27", -1)).toBe("2026-11-26");
  });
});

describe("weekdayOf", () => {
  it("returns 0 for Sunday", () => {
    expect(weekdayOf("2026-11-27")).toBe(5);
    expect(weekdayOf("2026-11-29")).toBe(0);
    expect(weekdayOf("2026-11-30")).toBe(1);
    expect(weekdayOf("2026-11-28")).toBe(6);
  });
});

describe("formatDay", () => {
  it("does not pad the day", () => {
    expect(formatDay("2026-11-28")).toBe("Sat 28 Nov");
    expect(formatDay("2026-12-01")).toBe("Tue 1 Dec");
    expect(formatDay("2026-11-29")).toBe("Sun 29 Nov");
  });
});

describe("utcDate and localDate", () => {
  it("reads the UTC and the device-local date", () => {
    expect(utcDate(new Date("2026-11-27T23:30:00Z"))).toBe("2026-11-27");
    expect(utcDate(new Date("2026-11-28T00:10:00+02:00"))).toBe("2026-11-27");
    expect(localDate(new Date(2026, 10, 27, 23, 50))).toBe("2026-11-27");
    expect(localDate(new Date(2026, 0, 5, 0, 0))).toBe("2026-01-05");
  });
});

describe("AT36: tiles from Fri 27 Nov 2026", () => {
  it("lists seven days", () => {
    expect(dayTiles(localDate(new Date(2026, 10, 27, 23, 50)))).toEqual([
      { key: "2026-11-27", label: "Today" },
      { key: "2026-11-28", label: "Tomorrow" },
      { key: "2026-11-29", label: "Sun 29 Nov" },
      { key: "2026-11-30", label: "Mon 30 Nov" },
      { key: "2026-12-01", label: "Tue 1 Dec" },
      { key: "2026-12-02", label: "Wed 2 Dec" },
      { key: "2026-12-03", label: "Thu 3 Dec" },
    ]);
  });
});

describe("AT38: create range", () => {
  it("allows yesterday to today + 7 (UTC)", () => {
    const now = new Date("2026-11-27T12:00:00Z");
    for (const d of ["2026-11-26", "2026-11-27", "2026-12-04"]) expect(inCreateRange(d, now)).toBe(true);
    for (const d of ["2026-11-25", "2026-12-05"]) expect(inCreateRange(d, now)).toBe(false);
    const late = new Date("2026-11-27T23:59:59Z");
    expect(inCreateRange("2026-11-26", late)).toBe(true);
    expect(inCreateRange("2026-12-05", late)).toBe(false);
  });
});

describe("no Intl or clock", () => {
  it("keeps the module pure", () => {
    const src = readFileSync(new URL("./plan-day.ts", import.meta.url), "utf8");
    expect(src).not.toContain("Intl");
    expect(src).not.toContain("toLocale");
    expect(src).not.toContain("Date.now");
  });
});

describe("DAY_UNSURE", () => {
  it("is unsure", () => {
    expect(DAY_UNSURE).toBe("unsure");
  });
});
