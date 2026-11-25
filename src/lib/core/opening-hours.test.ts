import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  currentCoverage,
  hoursVerdict,
  parseOpeningHours,
  type OpeningHours,
  type PlaceHours,
} from "./opening-hours";
import { addDays, dayNumber, weekdayOf } from "./plan-day";

const FRI = "2026-11-27";
const SAT = "2026-11-28";
const SUN = "2026-11-29";
const MON = "2026-11-30";
const TUE = "2026-12-01";
const T27 = new Date("2026-11-27T12:00:00Z");
const T30 = new Date("2026-11-30T12:00:00Z");
const B22 = { start: 1320, end: 1410 };
const B2330 = { start: 1410, end: 1500 };
const B19 = { start: 1140, end: 1230 };

function hm(s: string): { hour: number; minute: number } {
  return { hour: Number(s.slice(0, 2)), minute: Number(s.slice(3, 5)) };
}

function dateObj(d: string) {
  return { year: Number(d.slice(0, 4)), month: Number(d.slice(5, 7)), day: Number(d.slice(8, 10)) };
}

function R(openDay: number, open: string, closeDay: number, close: string) {
  return { open: { day: openDay, ...hm(open) }, close: { day: closeDay, ...hm(close) } };
}

function C(
  openDate: string,
  open: string,
  closeDate: string,
  close: string,
  opts: { openTrunc?: boolean; closeTrunc?: boolean } = {},
) {
  return {
    open: { day: weekdayOf(openDate), ...hm(open), date: dateObj(openDate), truncated: opts.openTrunc ?? false },
    close: {
      day: weekdayOf(closeDate),
      ...hm(close),
      date: dateObj(closeDate),
      truncated: opts.closeTrunc ?? false,
    },
  };
}

function parsed(raw: unknown, kind: "current" | "regular"): OpeningHours {
  const h = parseOpeningHours(raw, kind);
  if (h === null) throw new Error("fixture didn't parse");
  return h;
}

function reg(...periods: unknown[]): PlaceHours {
  return { current: null, regular: parsed({ periods }, "regular") };
}

function cur(...periods: unknown[]): PlaceHours {
  return { current: parsed({ periods }, "current"), regular: null };
}

const ALWAYS = { periods: [{ open: { day: 0, hour: 0, minute: 0 } }] };

describe("AT14: closing and opening edges", () => {
  it("closing exactly at the end and opening exactly at the start count as open", () => {
    expect(hoursVerdict(reg(R(5, "18:00", 5, "23:30")), FRI, B22, T27)).toBe("open");
    expect(hoursVerdict(reg(R(5, "18:00", 5, "23:00")), FRI, B22, T27)).toBe("closed");
    expect(hoursVerdict(reg(R(5, "22:00", 6, "02:00")), FRI, B22, T27)).toBe("open");
    expect(hoursVerdict(reg(R(5, "22:30", 6, "02:00")), FRI, B22, T27)).toBe("closed");
  });
});

describe("AT15: crossing midnight, two periods, 24 hours", () => {
  it("follows a period into the next day", () => {
    expect(hoursVerdict(reg(R(5, "18:00", 6, "02:00")), FRI, B2330, T27)).toBe("open");
  });

  it("merges abutting periods", () => {
    const h = reg(R(5, "18:00", 6, "00:00"), R(6, "00:00", 6, "02:00"));
    expect(hoursVerdict(h, FRI, B2330, T27)).toBe("open");
  });

  it("24 hours is always open", () => {
    const h: PlaceHours = { current: null, regular: parsed(ALWAYS, "regular") };
    for (const day of [FRI, MON, SUN]) {
      for (const span of [B19, B2330, { start: 300, end: 390 }]) {
        expect(hoursVerdict(h, day, span, T27)).toBe("open");
      }
    }
  });
});

describe("AT17: Friday plan day", () => {
  it("checks the part after midnight on Saturday", () => {
    expect(hoursVerdict(reg(R(5, "17:00", 6, "02:00")), FRI, B2330, T27)).toBe("open");
    const toMidnight = reg(R(5, "17:00", 6, "00:00"));
    expect(hoursVerdict(toMidnight, FRI, B2330, T27)).toBe("closed");
    expect(hoursVerdict(toMidnight, FRI, B22, T27)).toBe("open");
  });

  it("regular verdicts don't depend on when they were fetched", () => {
    const fixtures = [R(5, "17:00", 6, "02:00"), R(5, "17:00", 6, "00:00")];
    for (const p of fixtures) {
      for (const span of [B22, B2330]) {
        expect(hoursVerdict(reg(p), FRI, span, T30)).toBe(hoursVerdict(reg(p), FRI, span, T27));
      }
    }
  });

  it("stale current falls back", () => {
    const current = parsed({ periods: [C(FRI, "17:00", SAT, "02:00")] }, "current");
    expect(currentCoverage(current, T30)).toBeNull();
    const h: PlaceHours = { current, regular: parsed({ periods: [R(5, "17:00", 5, "23:00")] }, "regular") };
    expect(hoursVerdict(h, FRI, B2330, T30)).toBe("closed");
  });
});

describe("AT18: weekday and fallback", () => {
  it("uses the plan day's weekday", () => {
    const h = reg(...[0, 2, 3, 4, 5, 6].map((d) => R(d, "12:00", d, "23:00")));
    expect(hoursVerdict(h, MON, B19, T27)).toBe("closed");
    expect(hoursVerdict(h, TUE, B19, T27)).toBe("open");
  });

  // Open noon to 11 PM Nov 28 to Dec 3, closed Friday Nov 27 (a holiday) apart from a
  // half hour after midnight that pins the request date to Nov 27.
  const holidayCurrent = () =>
    parsed(
      {
        periods: [
          C(FRI, "00:00", FRI, "00:30"),
          ...[0, 1, 2, 3, 4, 5].map((i) => C(addDays(SAT, i), "12:00", addDays(SAT, i), "23:00")),
        ],
      },
      "current",
    );
  const fridays = () => parsed({ periods: [R(5, "12:00", 5, "23:00")] }, "regular");

  it("current hours decide inside their coverage", () => {
    const h: PlaceHours = { current: holidayCurrent(), regular: fridays() };
    expect(currentCoverage(h.current!, T27)).toEqual({ first: dayNumber(FRI), last: dayNumber("2026-12-03") });
    expect(hoursVerdict(h, FRI, B19, T27)).toBe("closed");
  });

  it("regular hours decide beyond the coverage", () => {
    const h: PlaceHours = { current: holidayCurrent(), regular: fridays() };
    expect(hoursVerdict(h, "2026-12-04", B19, T27)).toBe("open");
  });

  it("neither covers: unknown", () => {
    const h: PlaceHours = { current: holidayCurrent(), regular: null };
    expect(hoursVerdict(h, "2026-12-04", B19, T27)).toBe("unknown");
  });
});

describe("currentCoverage", () => {
  const dn = dayNumber;
  const pin = (d: string) => C(d, "12:00", d, "13:00");

  it("with no untruncated opens covers the dates every possible request date covers", () => {
    expect(currentCoverage(parsed({ periods: [] }, "current"), T27)).toEqual({
      first: dn("2026-11-28"),
      last: dn("2026-12-02"),
    });
  });

  it("narrows by untruncated opens", () => {
    expect(currentCoverage(parsed({ periods: [pin(FRI)] }, "current"), T27)).toEqual({
      first: dn(FRI),
      last: dn("2026-12-02"),
    });
    expect(currentCoverage(parsed({ periods: [pin(FRI), pin("2026-12-03")] }, "current"), T27)).toEqual({
      first: dn(FRI),
      last: dn("2026-12-03"),
    });
  });

  it("ignores truncated opens", () => {
    const truncated = C("2026-11-26", "22:00", FRI, "02:00", { openTrunc: true });
    expect(currentCoverage(parsed({ periods: [truncated] }, "current"), T27)).toEqual({
      first: dn("2026-11-28"),
      last: dn("2026-12-02"),
    });
  });

  it("is null when the opens are inconsistent with the fetch time", () => {
    expect(currentCoverage(parsed({ periods: [pin("2026-11-20")] }, "current"), T27)).toBeNull();
  });

  it("is null for an invalid fetch time", () => {
    expect(currentCoverage(parsed({ periods: [] }, "current"), new Date(Number.NaN))).toBeNull();
  });
});

describe("current truncation", () => {
  const pin = C(FRI, "12:00", FRI, "13:00");

  it("a truncated close counts as open past the end of the range", () => {
    const h = cur(pin, C("2026-12-03", "18:00", "2026-12-03", "23:59", { closeTrunc: true }));
    expect(hoursVerdict(h, "2026-12-03", { start: 1320, end: 1440 }, T27)).toBe("open");
    expect(hoursVerdict(h, "2026-12-03", { start: 1410, end: 1500 }, T27)).toBe("unknown");
  });

  it("24/7 current hours are open", () => {
    const h = cur(pin, C(FRI, "00:00", "2026-12-03", "23:59", { openTrunc: true, closeTrunc: true }));
    expect(hoursVerdict(h, SAT, B2330, T27)).toBe("open");
  });

  it("a truncated open counts as open since before the range", () => {
    const h = cur(pin, C(FRI, "00:00", FRI, "06:00", { openTrunc: true }));
    expect(hoursVerdict(h, FRI, { start: 300, end: 360 }, T27)).toBe("open");
  });
});

describe("review fixes: 23:59 closes and the current 24-hour form", () => {
  it("a regular 23:59 close joins the next day's midnight open", () => {
    const h = reg(R(5, "00:00", 5, "23:59"), R(6, "00:00", 6, "23:59"));
    expect(hoursVerdict(h, FRI, B2330, T27)).toBe("open");
  });

  it("a regular 23:59 close counts as open until midnight", () => {
    expect(hoursVerdict(reg(R(5, "18:00", 5, "23:59")), FRI, { start: 1350, end: 1440 }, T27)).toBe("open");
    expect(hoursVerdict(reg(R(5, "18:00", 5, "23:59")), FRI, B2330, T27)).toBe("closed");
  });

  it("current 23:59 closes join across midnight", () => {
    const h = cur(C(FRI, "00:00", FRI, "23:59"), C(SAT, "00:00", SAT, "23:59"));
    expect(hoursVerdict(h, FRI, B2330, T27)).toBe("open");
  });

  it("a current Sunday 00:00 open with no close is always open and doesn't narrow coverage", () => {
    const nextSun = { day: 0, hour: 0, minute: 0, date: dateObj(SUN), truncated: false };
    const h = cur({ open: nextSun });
    expect(hoursVerdict(h, SAT, B19, T27)).toBe("open");
    expect(hoursVerdict(h, "2026-12-01", B2330, T27)).toBe("open");
    // Friday isn't surely covered from a Friday-UTC fetch: unknown (fits), never closed.
    expect(hoursVerdict(h, FRI, B2330, T27)).toBe("unknown");
  });
});

describe("empty periods = closed", () => {
  it("regular", () => {
    const h = reg();
    for (const day of [FRI, SAT, SUN, MON, TUE]) expect(hoursVerdict(h, day, B19, T27)).toBe("closed");
  });

  it("current", () => {
    expect(hoursVerdict(cur(), SAT, B19, T27)).toBe("closed");
  });
});

describe("regular week wrap", () => {
  it("Saturday night into Sunday", () => {
    const h = reg(R(6, "22:00", 0, "02:00"));
    expect(hoursVerdict(h, SAT, B2330, T27)).toBe("open");
    expect(hoursVerdict(h, SUN, { start: 30, end: 90 }, T27)).toBe("open");
    expect(hoursVerdict(h, SUN, { start: 90, end: 150 }, T27)).toBe("closed");
  });

  it("a period of a full week", () => {
    const h = reg(R(1, "09:00", 1, "09:00"));
    for (const day of [FRI, SAT, SUN, MON, TUE]) expect(hoursVerdict(h, day, B19, T27)).toBe("open");
  });
});

describe("AT19: unknown and unreadable", () => {
  it("no hours are unknown", () => {
    expect(hoursVerdict(null, FRI, B19, T27)).toBe("unknown");
    expect(hoursVerdict({ current: null, regular: null }, FRI, B19, T27)).toBe("unknown");
  });

  it("an invalid plan day or span is unknown, never closed", () => {
    const h = reg();
    expect(hoursVerdict(h, "2026-02-30", B19, T27)).toBe("unknown");
    expect(hoursVerdict(h, FRI, { start: 100, end: 100 }, T27)).toBe("unknown");
    expect(hoursVerdict(h, FRI, { start: Number.NaN, end: 100 }, T27)).toBe("unknown");
  });

  const regularPoint = (p: Record<string, unknown>) => ({
    periods: [{ open: { day: 1, hour: 9, minute: 0, ...p }, close: { day: 1, hour: 17, minute: 0 } }],
  });
  const currentPeriod = C(MON, "09:00", MON, "17:00");
  const currentPoint = (p: Record<string, unknown>) => ({
    periods: [{ ...currentPeriod, open: { ...currentPeriod.open, ...p } }],
  });

  it("rejects malformed input for both kinds", () => {
    const valid = R(1, "09:00", 1, "17:00");
    const bad: unknown[] = [
      undefined,
      null,
      "x",
      [],
      {},
      { periods: "x" },
      { periods: [null] },
      { periods: [{}] },
      { periods: Array.from({ length: 101 }, () => valid) },
    ];
    for (const kind of ["current", "regular"] as const) {
      for (const x of bad) expect(parseOpeningHours(x, kind)).toBeNull();
    }
    const badPoints = [{ hour: 24 }, { minute: 60 }, { day: 7 }, { day: 1.5 }, { day: "1" }, { truncated: "no" }];
    for (const p of badPoints) {
      expect(parseOpeningHours(regularPoint(p), "regular")).toBeNull();
      expect(parseOpeningHours(currentPoint(p), "current")).toBeNull();
    }
    expect(parseOpeningHours({ periods: [{ open: valid.open, close: "x" }] }, "regular")).toBeNull();
  });

  it("accepts 100 periods", () => {
    const valid = R(1, "09:00", 1, "17:00");
    expect(parseOpeningHours({ periods: Array.from({ length: 100 }, () => valid) }, "regular")).not.toBeNull();
  });

  it("current hours need real, consistent dates", () => {
    expect(parseOpeningHours({ periods: [currentPeriod] }, "current")).not.toBeNull();
    expect(parseOpeningHours(currentPoint({ date: undefined }), "current")).toBeNull();
    expect(parseOpeningHours(currentPoint({ date: { year: 2026, month: 2, day: 30 } }), "current")).toBeNull();
    expect(parseOpeningHours(currentPoint({ date: dateObj(TUE) }), "current")).toBeNull();
    expect(parseOpeningHours(currentPoint({ date: { year: 2026, month: 11, day: "30" } }), "current")).toBeNull();
    expect(parseOpeningHours({ periods: [C(MON, "17:00", MON, "17:00")] }, "current")).toBeNull();
    expect(parseOpeningHours({ periods: [C(MON, "17:00", MON, "09:00")] }, "current")).toBeNull();
    expect(parseOpeningHours({ periods: [C(TUE, "09:00", MON, "17:00")] }, "current")).toBeNull();
  });

  it("regular hours allow no close only for the 24-hour form", () => {
    expect(parseOpeningHours(ALWAYS, "regular")).toEqual({
      periods: [{ open: { date: null, day: 0, minute: 0, truncated: false }, close: null }],
    });
    expect(parseOpeningHours({ periods: [{ open: { day: 1, hour: 0, minute: 0 } }] }, "regular")).toBeNull();
    expect(parseOpeningHours({ periods: [{ open: { day: 0, hour: 9, minute: 0 } }] }, "regular")).toBeNull();
  });

  it("regular hours ignore dates", () => {
    const h = parseOpeningHours(regularPoint({ date: dateObj(TUE) }), "regular");
    expect(h).toEqual({
      periods: [
        {
          open: { date: null, day: 1, minute: 540, truncated: false },
          close: { date: null, day: 1, minute: 1020, truncated: false },
        },
      ],
    });
  });

  it("parses empty periods", () => {
    expect(parseOpeningHours({ periods: [] }, "regular")).toEqual({ periods: [] });
    expect(parseOpeningHours({ periods: [] }, "current")).toEqual({ periods: [] });
  });

  it("parses current points with ISO dates", () => {
    expect(parseOpeningHours({ periods: [C(MON, "09:00", MON, "17:00", { closeTrunc: true })] }, "current")).toEqual({
      periods: [
        {
          open: { date: MON, day: 1, minute: 540, truncated: false },
          close: { date: MON, day: 1, minute: 1020, truncated: true },
        },
      ],
    });
  });
});

describe("never closed when unknown", () => {
  it("unknown for any span and plan day", () => {
    let seed = 12345;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed;
    };
    for (let i = 0; i < 50; i++) {
      const day = addDays(FRI, next() % 400);
      const start = next() % 1440;
      const span = { start, end: start + 1 + (next() % 600) };
      expect(hoursVerdict(null, day, span, T27)).toBe("unknown");
      expect(hoursVerdict({ current: null, regular: null }, day, span, T30)).toBe("unknown");
    }
  });
});

describe("purity", () => {
  it("has no clock, logging or locale, and imports only plan-day", () => {
    const src = readFileSync(new URL("./opening-hours.ts", import.meta.url), "utf8");
    for (const s of ["Date.now", "console.", "logEvent", "Intl"]) expect(src).not.toContain(s);
    const imports = [...src.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
    expect(imports).toEqual(["./plan-day"]);
  });
});
