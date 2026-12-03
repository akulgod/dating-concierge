import { describe, expect, it } from "vitest";
import { SETUP_STEPS, initialFlow, stepGroupSize, setupFormFields, setupReducer, stepIndicator } from "./setup-flow";
import type { FlowState } from "./setup-flow";
import type { DayAnswer } from "./plan-day";
import type { WhenAnswer } from "./setup";

const T0 = "2026-11-24";

const night = { kind: "block", id: "night" } as const;

function afterTwo(): FlowState {
  let s = initialFlow(undefined, T0);
  s = setupReducer(s, { type: "occasion", id: "birthday" });
  s = setupReducer(s, { type: "who", tile: "double", size: 4 });
  return setupReducer(s, { type: "when", when: night });
}

describe("setup flow", () => {
  it("five steps", () => {
    expect([...SETUP_STEPS]).toEqual(["occasion", "who", "when", "day", "where"]);
    expect(stepIndicator(0)).toBe("1 of 5");
    expect(stepIndicator(3)).toBe("4 of 5");
    expect(stepIndicator(4)).toBe("5 of 5");
  });

  it("AT4: stepper bounds", () => {
    expect(stepGroupSize(3, -1)).toBe(3);
    expect(stepGroupSize(6, 1)).toBe(6);
    expect(stepGroupSize(3, 1)).toBe(4);
  });

  it("who moves on and is kept on back", () => {
    let s = setupReducer(initialFlow(undefined, T0), { type: "occasion", id: "birthday" });
    s = setupReducer(s, { type: "who", tile: "double", size: 4 });
    expect(s.step).toBe(2);
    s = setupReducer(s, { type: "back" });
    expect(s.step).toBe(1);
    expect(s.who).toEqual({ tile: "double", size: 4 });
  });

  it("AT56: pre-fill N", () => {
    const f = (groupSize: number | null) => initialFlow({ occasion: null, when: null, area: "", groupSize }, T0).who;
    expect(f(4)).toEqual({ tile: "double", size: 4 });
    expect(f(5)).toEqual({ tile: "group", size: 5 });
    expect(f(1)).toEqual({ tile: "me", size: 1 });
    expect(f(2)).toEqual({ tile: "two", size: 2 });
    expect(f(null)).toBeNull();
  });

  it("choosing moves on", () => {
    let s = setupReducer(initialFlow(undefined, T0), { type: "occasion", id: "birthday" });
    expect(s.step).toBe(1);
    expect(s.occasion).toBe("birthday");
    s = setupReducer(s, { type: "who", tile: "two", size: 2 });
    expect(s.step).toBe(2);
  });

  it("AT2: back keeps answers", () => {
    let s = afterTwo();
    s = setupReducer(setupReducer(setupReducer(s, { type: "back" }), { type: "back" }), { type: "back" });
    expect(s.step).toBe(0);
    expect(s.occasion).toBe("birthday");
    expect(s.when).toEqual(night);
    s = setupReducer(s, { type: "occasion", id: "birthday" });
    expect(s.step).toBe(1);
    expect(s.when).toEqual(night);
  });

  it("back never goes below 0", () => {
    expect(setupReducer(initialFlow(undefined, T0), { type: "back" }).step).toBe(0);
  });

  it("caps the step at the last one", () => {
    let s = afterTwo();
    expect(s.step).toBe(3);
    s = setupReducer(s, { type: "when", when: night });
    expect(s.step).toBe(3);
    s = setupReducer(s, { type: "day", day: { kind: "unsure" } });
    expect(s.step).toBe(4);
    s = setupReducer(s, { type: "day", day: { kind: "unsure" } });
    expect(s.step).toBe(4);
  });

  const nov28 = { kind: "date", day: "2026-11-28" } as const;
  const base = () => setupReducer(setupReducer(initialFlow(undefined, T0), { type: "occasion", id: "date" }), { type: "who", tile: "two", size: 2 });

  it("AT35: Which day? follows a time", () => {
    let s = setupReducer(base(), { type: "when", when: { kind: "block", id: "dinner" } });
    expect(s.step).toBe(3);
    expect(stepIndicator(s.step)).toBe("4 of 5");
    s = setupReducer(s, { type: "day", day: nov28 });
    expect(s.step).toBe(4);
    expect(stepIndicator(s.step)).toBe("5 of 5");
    s = setupReducer(s, { type: "back" });
    expect(s.step).toBe(3);
    expect(s.day).toEqual(nov28);
  });

  it("AT35: Not sure yet skips Which day?", () => {
    let s = setupReducer(base(), { type: "when", when: { kind: "none" } });
    expect(s.step).toBe(4);
    expect(stepIndicator(s.step)).toBe("5 of 5");
    s = setupReducer(s, { type: "back" });
    expect(s.step).toBe(2);
    s = setupReducer(s, { type: "back" });
    expect(s.step).toBe(1);
  });

  it("AT36: keep and drop", () => {
    let s = setupReducer(base(), { type: "when", when: { kind: "block", id: "dinner" } });
    s = setupReducer(s, { type: "day", day: nov28 });
    const custom = setupReducer(s, { type: "when", when: { kind: "custom", start: 1260, end: 120 } });
    expect(custom.day).toEqual(nov28);
    expect(custom.step).toBe(3);
    const dropped = setupReducer(s, { type: "when", when: { kind: "none" } });
    expect(dropped.day).toBeNull();
    expect(dropped.step).toBe(4);
    let u = setupReducer(base(), { type: "when", when: night });
    u = setupReducer(u, { type: "day", day: { kind: "unsure" } });
    expect(setupReducer(u, { type: "when", when: { kind: "block", id: "dinner" } }).day).toEqual({ kind: "unsure" });
    expect(setupReducer(u, { type: "when", when: { kind: "none" } }).day).toBeNull();
    const back = setupReducer(setupReducer(u, { type: "back" }), { type: "back" });
    expect(back.step).toBe(2);
    expect(back.day).toEqual({ kind: "unsure" });
  });

  it("area", () => {
    const s = setupReducer(initialFlow(undefined, T0), { type: "area", text: "Pune" });
    expect(s.area).toBe("Pune");
    expect(s.step).toBe(0);
  });

  it("prefill", () => {
    const s = initialFlow({ occasion: "date", when: { kind: "none" }, area: "Pune", groupSize: 2 }, T0);
    expect(s).toEqual({ step: 0, occasion: "date", who: { tile: "two", size: 2 }, when: { kind: "none" }, day: null, area: "Pune", soloOnly: false });
  });

  const withDay = (day: DayAnswer | null): FlowState => ({ ...afterTwo(), day, step: 4 });

  it("form fields", () => {
    expect(setupFormFields(initialFlow(undefined, T0))).toBeNull();
    expect(setupFormFields(initialFlow({ occasion: "date", when: null, area: "", groupSize: null }, T0))).toBeNull();
    expect(setupFormFields(initialFlow({ occasion: null, when: { kind: "none" }, area: "", groupSize: null }, T0))).toBeNull();
    expect(setupFormFields(withDay(nov28))).toEqual({ occasion: "birthday", groupSize: "4", when: "night", day: "2026-11-28" });
    expect(setupFormFields(initialFlow({ occasion: "date", when: { kind: "none" }, area: "", groupSize: 2 }, T0))).toEqual({
      occasion: "date",
      groupSize: "2",
      when: "none",
    });
  });

  it("form fields with a day", () => {
    expect(setupFormFields(withDay(null))).toBeNull();
    expect(setupFormFields(withDay({ kind: "unsure" }))).toHaveProperty("day", "unsure");
    expect(setupFormFields(withDay(nov28))).toHaveProperty("day", "2026-11-28");
    const custom: FlowState = { ...withDay(nov28), when: { kind: "custom", start: 1260, end: 120 } };
    expect(setupFormFields(custom)).toEqual({
      occasion: "birthday",
      groupSize: "4",
      when: "custom",
      timeStart: "1260",
      timeEnd: "120",
      day: "2026-11-28",
    });
    expect(setupFormFields({ ...withDay(nov28), when: { kind: "none" } })).not.toHaveProperty("day");
    expect(
      initialFlow({ occasion: "date", when: { kind: "custom", start: 1260, end: 120 }, area: "", groupSize: 2 }, T0).day,
    ).toBeNull();
  });

  it("AT41: pre-fill", () => {
    const dinner = { kind: "block", id: "dinner" } as const;
    const pf = (when: WhenAnswer | null, day?: DayAnswer | null) => ({ occasion: "date" as const, when, area: "", groupSize: 2, day });
    expect(initialFlow(pf(dinner, nov28), "2026-11-27").day).toEqual(nov28);
    expect(initialFlow(pf(dinner, nov28), "2026-11-28").day).toEqual(nov28);
    const past = initialFlow(pf(dinner, nov28), "2026-11-29");
    expect(past.day).toBeNull();
    expect(setupFormFields(past)).toBeNull();
    expect(initialFlow(pf(dinner, nov28), "2026-11-21").day).toBeNull(); // beyond today + 6: no tile shows it
    expect(initialFlow(pf(dinner, nov28), "2026-11-22").day).toEqual(nov28);
    expect(initialFlow(pf(dinner, { kind: "unsure" }), "2026-11-29").day).toEqual({ kind: "unsure" });
    expect(initialFlow(pf({ kind: "none" }, nov28), "2026-11-27").day).toBeNull();
    const s = setupReducer(initialFlow(pf({ kind: "none" }, nov28), "2026-11-27"), { type: "when", when: night });
    expect(s.day).toBeNull();
    expect(s.step).toBe(3);
    expect(initialFlow(pf(dinner), "2026-11-27").day).toBeNull();
  });

  it("form fields carry the size", () => {
    expect(setupFormFields(withDay(nov28))).toHaveProperty("groupSize", "4");
    expect(setupFormFields(initialFlow({ occasion: "date", when: { kind: "none" }, area: "", groupSize: null }, T0))).toBeNull();
  });
});

describe("solo-only setup", () => {
  const solo = () => initialFlow(undefined, T0, { soloOnly: true });
  const ind = (s: FlowState) => stepIndicator(s.step, s.soloOnly);

  it("starts as Just me", () => {
    const s = solo();
    expect(s.soloOnly).toBe(true);
    expect(s.who).toEqual({ tile: "me", size: 1 });
    expect(s.step).toBe(0);
    expect(ind(s)).toBe("1 of 4");
  });

  it("ignores a prefilled group size", () => {
    const s = initialFlow({ occasion: "birthday", groupSize: 4, when: null, day: null, area: "" } as never, T0, { soloOnly: true });
    expect(s.who).toEqual({ tile: "me", size: 1 });
  });

  it("steps count as 4", () => {
    let s = setupReducer(solo(), { type: "occasion", id: "birthday" });
    expect(s.step).toBe(2);
    expect(ind(s)).toBe("2 of 4");
    s = setupReducer(s, { type: "when", when: night });
    expect(ind(s)).toBe("3 of 4");
    s = setupReducer(s, { type: "day", day: { kind: "unsure" } });
    expect(s.step).toBe(4);
    expect(ind(s)).toBe("4 of 4");
  });

  it("Not sure yet skips the day", () => {
    let s = setupReducer(solo(), { type: "occasion", id: "birthday" });
    s = setupReducer(s, { type: "when", when: { kind: "none" } });
    expect(s.step).toBe(4);
    expect(ind(s)).toBe("4 of 4");
    expect(setupReducer(s, { type: "back" }).step).toBe(2);
  });

  it("back", () => {
    let s = setupReducer(solo(), { type: "occasion", id: "birthday" });
    s = setupReducer(s, { type: "when", when: night });
    s = setupReducer(s, { type: "back" });
    expect(s.step).toBe(2);
    s = setupReducer(s, { type: "back" });
    expect(s.step).toBe(0);
    expect(setupReducer(s, { type: "back" }).step).toBe(0);
  });

  it("form fields give a group size of 1", () => {
    let s = setupReducer(solo(), { type: "occasion", id: "birthday" });
    s = setupReducer(s, { type: "when", when: night });
    s = setupReducer(s, { type: "day", day: { kind: "unsure" } });
    expect(setupFormFields(s)?.groupSize).toBe("1");
  });

  it("standard flow is unchanged", () => {
    const s = initialFlow(undefined, T0);
    expect(s.soloOnly).toBe(false);
    expect(setupReducer(s, { type: "occasion", id: "birthday" }).step).toBe(1);
    expect(stepIndicator(1)).toBe("2 of 5");
  });
});
