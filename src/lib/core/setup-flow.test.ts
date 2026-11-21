import { describe, expect, it } from "vitest";
import { SETUP_STEPS, initialFlow, setupFormFields, setupReducer, stepIndicator } from "./setup-flow";
import type { FlowState } from "./setup-flow";

const night = { kind: "block", id: "night" } as const;

function afterTwo(): FlowState {
  let s = initialFlow();
  s = setupReducer(s, { type: "occasion", id: "birthday" });
  return setupReducer(s, { type: "when", when: night });
}

describe("setup flow", () => {
  it("AT67: three steps in PR 1", () => {
    expect([...SETUP_STEPS]).toEqual(["occasion", "when", "where"]);
    expect(stepIndicator(0)).toBe("1 of 3");
    expect(stepIndicator(2)).toBe("3 of 3");
  });

  it("choosing moves on", () => {
    let s = setupReducer(initialFlow(), { type: "occasion", id: "birthday" });
    expect(s.step).toBe(1);
    expect(s.occasion).toBe("birthday");
    s = setupReducer(s, { type: "when", when: night });
    expect(s.step).toBe(2);
  });

  it("AT2: back keeps answers", () => {
    let s = afterTwo();
    s = setupReducer(setupReducer(s, { type: "back" }), { type: "back" });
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
    s = setupReducer(s, { type: "when", when: night });
    expect(s.step).toBe(2);
  });

  it("area", () => {
    const s = setupReducer(initialFlow(), { type: "area", text: "Pune" });
    expect(s.area).toBe("Pune");
    expect(s.step).toBe(0);
  });

  it("prefill", () => {
    const s = initialFlow({ occasion: "date", when: { kind: "none" }, area: "Pune", groupSize: null });
    expect(s).toEqual({ step: 0, occasion: "date", when: { kind: "none" }, area: "Pune" });
  });

  it("form fields", () => {
    expect(setupFormFields(initialFlow())).toBeNull();
    expect(setupFormFields(initialFlow({ occasion: "date", when: null, area: "", groupSize: null }))).toBeNull();
    expect(setupFormFields(initialFlow({ occasion: null, when: { kind: "none" }, area: "", groupSize: null }))).toBeNull();
    expect(setupFormFields(afterTwo())).toEqual({ occasion: "birthday", when: "night" });
    expect(setupFormFields(initialFlow({ occasion: "date", when: { kind: "none" }, area: "", groupSize: null }))).toEqual({
      occasion: "date",
      when: "none",
    });
    expect(
      setupFormFields(initialFlow({ occasion: "date", when: { kind: "custom", start: 1260, end: 120 }, area: "", groupSize: null })),
    ).toEqual({ occasion: "date", when: "custom", timeStart: "1260", timeEnd: "120" });
  });

  it("AT67: no group size in PR 1", () => {
    expect(setupFormFields(afterTwo())).not.toHaveProperty("groupSize");
  });
});
