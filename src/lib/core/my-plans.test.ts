import { describe, expect, it } from "vitest";
import {
  PlansActionInputSchema, afterSignInPath, parseNext, endedOutcome, inviteFor, parsePlansNotice,
  planTitle, snapshotSetup, splitPlans, toPlanRow, type PlanRowData, type SavedPlanRecord,
} from "./my-plans";
import type { SeatStatus } from "./plan-handoff";
import { summaryLine, type StoredSetup } from "./setup";

const live = { area: null, status: "waiting" as const, inviteCode: null };
const row = (day: string | null, savedAt: string, isLive: boolean) => ({
  day, savedAt, live: isLive ? live : null,
});
const days = (rs: { day: string | null }[]) => rs.map((r) => r.day);

const rows = [
  row("2026-12-02", "2026-11-20T10:00:00", true),
  row("2026-12-03", "2026-11-20T10:00:00", true),
  row("2026-12-05", "2026-11-20T10:00:00", true),
  row(null, "2026-11-20T10:00:00", true),
  row("2026-11-28", "2026-11-20T10:00:00", false),
];

describe("my plans ordering", () => {
  it("orders Upcoming and Past by the device date", () => {
    const { upcoming, past } = splitPlans(rows, "2026-12-03");
    expect(days(upcoming)).toEqual(["2026-12-03", "2026-12-05", null]);
    expect(days(past)).toEqual(["2026-12-02", "2026-11-28"]);
  });

  it("a day moves to Past when the date passes", () => {
    const { past } = splitPlans(rows, "2026-12-04");
    expect(past[0].day).toBe("2026-12-03");
  });

  it("an ended no-day plan is placed by its saved date", () => {
    const ended = [
      row("2026-11-29", "2026-11-01T10:00:00", false),
      row(null, "2026-11-30T10:00:00", false),
      row("2026-12-01", "2026-11-01T10:00:00", false),
    ];
    expect(days(splitPlans(ended, "2026-12-03").past)).toEqual(["2026-12-01", null, "2026-11-29"]);
  });

  it("ties go newest saved first", () => {
    const a = [row("2026-12-05", "2026-11-20T09:00:00", true), row("2026-12-05", "2026-11-20T11:00:00", true)];
    expect(splitPlans(a, "2026-12-03").upcoming.map((r) => r.savedAt)).toEqual([
      "2026-11-20T11:00:00", "2026-11-20T09:00:00",
    ]);
    const b = [row(null, "2026-11-20T09:00:00", true), row(null, "2026-11-20T11:00:00", true)];
    expect(splitPlans(b, "2026-12-03").upcoming.map((r) => r.savedAt)).toEqual([
      "2026-11-20T11:00:00", "2026-11-20T09:00:00",
    ]);
  });

  it("splitting doesn't change the input array", () => {
    const copy = [...rows];
    splitPlans(rows, "2026-12-03");
    expect(rows).toEqual(copy);
  });
});

const setup: StoredSetup = {
  occasion: "date",
  time: { block: "dinner", start: 1140, end: 1320 },
  day: "2026-12-01",
};
const rec = (over: Partial<SavedPlanRecord> = {}): SavedPlanRecord => ({
  id: "id1", participantId: "p1", savedAt: new Date("2026-11-27T10:00:00Z"), setup, groupSize: 2,
  matchSource: null, matchIds: null, matchKinds: null, ...over,
});
const seat = (over: Partial<SeatStatus> = {}): SeatStatus => ({
  code: "C0de123456", areaText: "Shoreditch", status: "your_turn", joined: 1, groupSize: 2, ...over,
});

describe("plan rows", () => {
  it("live row", () => {
    const r = toPlanRow(rec(), seat());
    expect(r).toEqual({
      id: "id1",
      title: summaryLine(setup, 2),
      day: "2026-12-01",
      savedAt: "2026-11-27T10:00:00.000Z",
      live: { area: "Shoreditch", status: "your_turn", inviteCode: "C0de123456" },
      ended: null,
    });
    expect(Object.keys(r).sort()).toEqual(["day", "ended", "id", "live", "savedAt", "title"]);
  });

  it("invite only while seats are open", () => {
    expect(toPlanRow(rec(), seat({ joined: 2, groupSize: 2 })).live?.inviteCode).toBeNull();
    expect(toPlanRow(rec({ groupSize: 1 }), seat({ joined: 1, groupSize: 1 })).live?.inviteCode).toBeNull();
    const open = toPlanRow(rec({ groupSize: 4 }), seat({ joined: 2, groupSize: 4 }));
    expect(open.live?.inviteCode).toBe("C0de123456");
    expect(inviteFor(open, "upcoming")).toBe("C0de123456");
    expect(inviteFor(open, "past")).toBeNull();
  });

  it("ended outcomes", () => {
    const check = (ids: string[] | null, want: string) => {
      const r = toPlanRow(rec({ matchIds: ids }), null);
      expect(r.ended).toBe(want);
      expect(r.live).toBeNull();
    };
    check(null, "unfinished");
    check([], "none");
    check(["a"], "matches");
    expect(endedOutcome(["a"])).toBe("matches");
  });

  it("titles without a setup", () => {
    expect(planTitle(null, 2)).toBe("A plan · 2 people");
    expect(planTitle(null, 4)).toBe("A plan · 4 people");
    expect(planTitle(null, 1)).toBe("A plan · Just you");
    expect(toPlanRow(rec({ setup: null }), seat()).title).toBe("A plan · 2 people");
    expect(toPlanRow(rec({ setup: null }), null).title).toBe("A plan · 2 people");
  });
});

describe("my plans misc", () => {
  it("snapshot setup mapping", () => {
    const base = { occasion: null, time_block: null, time_start: null, time_end: null, plan_day: null };
    expect(snapshotSetup(base)).toBeNull();
    expect(snapshotSetup({ ...base, occasion: "date" })).toEqual({ occasion: "date", time: null, day: null });
    expect(
      snapshotSetup({ occasion: "date", time_block: "dinner", time_start: 1140, time_end: 1320, plan_day: "2026-12-01" }),
    ).toEqual({ occasion: "date", time: { block: "dinner", start: 1140, end: 1320 }, day: "2026-12-01" });
    expect(() => snapshotSetup({ ...base, occasion: "x" })).toThrow();
    expect(() => snapshotSetup({ ...base, occasion: "date", time_block: "x" })).toThrow();
  });

  it("notices", () => {
    for (const v of ["plan_saved", "plan_already", "plan_save_failed", "google_failed"]) {
      expect(parsePlansNotice(v)).toBe(v);
    }
    expect(parsePlansNotice("deleted")).toBeNull();
    expect(parsePlansNotice("")).toBeNull();
    expect(parsePlansNotice(undefined)).toBeNull();
  });

  it("after sign-in", () => {
    expect(afterSignInPath({ pendingSave: true, next: null })).toBe("/account/plans/save");
    expect(afterSignInPath({ pendingSave: true, next: "plans" })).toBe("/account/plans/save");
    expect(afterSignInPath({ pendingSave: false, next: "plans" })).toBe("/account/plans");
    expect(afterSignInPath({ pendingSave: false, next: "x" })).toBe("/account");
    expect(afterSignInPath({ pendingSave: false, next: "profiles" })).toBe("/account/profiles");
    expect(afterSignInPath({ pendingSave: true, next: "profiles" })).toBe("/account/plans/save");
    expect(afterSignInPath({ pendingSave: false, next: "Profiles" })).toBe("/account");
    expect(afterSignInPath({ pendingSave: false, next: "/account/profiles" })).toBe("/account");
    expect(afterSignInPath({ pendingSave: false, next: null })).toBe("/account");
  });

  it("parses next", () => {
    expect(parseNext("plans")).toBe("plans");
    expect(parseNext("profiles")).toBe("profiles");
    for (const v of ["x", null, 5, "PROFILES"]) expect(parseNext(v)).toBeNull();
  });

  it("action input", () => {
    const id = "123e4567-e89b-42d3-a456-426614174000";
    expect(PlansActionInputSchema.safeParse({ op: "remove", id }).success).toBe(true);
    expect(PlansActionInputSchema.safeParse({ op: "x", id }).success).toBe(false);
    expect(PlansActionInputSchema.safeParse({ op: "open", id: "nope" }).success).toBe(false);
  });
});
