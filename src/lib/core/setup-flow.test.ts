import { describe, expect, it } from "vitest";
import { SETUP_STEPS, initialFlow, stepGroupSize, setupFormFields, setupReducer, stepIndicator } from "./setup-flow";
import type { FlowState } from "./setup-flow";

const night = { kind: "block", id: "night" } as const;

function afterTwo(): FlowState {
  let s = initialFlow();
  s = setupReducer(s, { type: "occasion", id: "birthday" });
  s = setupReducer(s, { type: "who", tile: "double", size: 4 });
  return setupReducer(s, { type: "when", when: night });
}

describe("setup flow", () => {
  it("four steps", () => {
    expect([...SETUP_STEPS]).toEqual(["occasion", "who", "when", "where"]);
    expect(stepIndicator(0)).toBe("1 of 4");
    expect(stepIndicator(3)).toBe("4 of 4");
  });

  it("AT4: stepper bounds", () => {
    expect(stepGroupSize(3, -1)).toBe(3);
    expect(stepGroupSize(6, 1)).toBe(6);
    expect(stepGroupSize(3, 1)).toBe(4);
  });

  it("who moves on and is kept on back", () => {
    let s = setupReducer(initialFlow(), { type: "occasion", id: "birthday" });
    s = setupReducer(s, { type: "who", tile: "double", size: 4 });
    expect(s.step).toBe(2);
    s = setupReducer(s, { type: "back" });
    expect(s.step).toBe(1);
    expect(s.who).toEqual({ tile: "double", size: 4 });
  });

  it("AT56: pre-fill N", () => {
    const f = (groupSize: number | null) => initialFlow({ occasion: null, when: null, area: "", groupSize }).who;
    expect(f(4)).toEqual({ tile: "double", size: 4 });
    expect(f(5)).toEqual({ tile: "group", size: 5 });
    expect(f(1)).toEqual({ tile: "me", size: 1 });
    expect(f(2)).toEqual({ tile: "two", size: 2 });
    expect(f(null)).toBeNull();
  });

  it("choosing moves on", () => {
    let s = setupReducer(initialFlow(), { type: "occasion", id: "birthday" });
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
    expect(setupReducer(initialFlow(), { type: "back" }).step).toBe(0);
  });

  it("caps the step at the last one", () => {
    let s = afterTwo();
    expect(s.step).toBe(3);
    s = setupReducer(s, { type: "when", when: night });
    expect(s.step).toBe(3);
  });

  it("area", () => {
    const s = setupReducer(initialFlow(), { type: "area", text: "Pune" });
    expect(s.area).toBe("Pune");
    expect(s.step).toBe(0);
  });

  it("prefill", () => {
    const s = initialFlow({ occasion: "date", when: { kind: "none" }, area: "Pune", groupSize: 2 });
    expect(s).toEqual({ step: 0, occasion: "date", who: { tile: "two", size: 2 }, when: { kind: "none" }, area: "Pune" });
  });

  it("form fields", () => {
    expect(setupFormFields(initialFlow())).toBeNull();
    expect(setupFormFields(initialFlow({ occasion: "date", when: null, area: "", groupSize: null }))).toBeNull();
    expect(setupFormFields(initialFlow({ occasion: null, when: { kind: "none" }, area: "", groupSize: null }))).toBeNull();
    expect(setupFormFields(afterTwo())).toEqual({ occasion: "birthday", groupSize: "4", when: "night" });
    expect(setupFormFields(initialFlow({ occasion: "date", when: { kind: "none" }, area: "", groupSize: 2 }))).toEqual({
      occasion: "date",
      groupSize: "2",
      when: "none",
    });
    expect(
      setupFormFields(initialFlow({ occasion: "date", when: { kind: "custom", start: 1260, end: 120 }, area: "", groupSize: 2 })),
    ).toEqual({ occasion: "date", groupSize: "2", when: "custom", timeStart: "1260", timeEnd: "120" });
  });

  it("form fields carry the size", () => {
    expect(setupFormFields(afterTwo())).toHaveProperty("groupSize", "4");
    expect(setupFormFields(initialFlow({ occasion: "date", when: { kind: "none" }, area: "", groupSize: null }))).toBeNull();
  });
});
