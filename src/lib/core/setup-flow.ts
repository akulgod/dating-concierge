import type { OccasionId, SetupPrefill, WhenAnswer } from "./setup";

export const SETUP_STEPS = ["occasion", "when", "where"] as const;

export type FlowState = {
  step: number;
  occasion: OccasionId | null;
  when: WhenAnswer | null;
  area: string;
};

export type FlowAction =
  | { type: "occasion"; id: OccasionId }
  | { type: "when"; when: WhenAnswer }
  | { type: "area"; text: string }
  | { type: "back" };

export function initialFlow(prefill?: SetupPrefill): FlowState {
  return {
    step: 0,
    occasion: prefill?.occasion ?? null,
    when: prefill?.when ?? null,
    area: prefill?.area ?? "",
  };
}

const next = (step: number) => Math.min(step + 1, SETUP_STEPS.length - 1);

export function setupReducer(s: FlowState, a: FlowAction): FlowState {
  switch (a.type) {
    case "occasion":
      return { ...s, occasion: a.id, step: next(s.step) };
    case "when":
      return { ...s, when: a.when, step: next(s.step) };
    case "area":
      return { ...s, area: a.text };
    case "back":
      return { ...s, step: Math.max(s.step - 1, 0) };
  }
}

export function stepIndicator(step: number): string {
  return `${step + 1} of ${SETUP_STEPS.length}`;
}

export function setupFormFields(s: FlowState): Record<string, string> | null {
  if (!s.occasion || !s.when) return null;
  if (s.when.kind === "custom") {
    return {
      occasion: s.occasion,
      when: "custom",
      timeStart: String(s.when.start),
      timeEnd: String(s.when.end),
    };
  }
  return { occasion: s.occasion, when: s.when.kind === "none" ? "none" : s.when.id };
}
