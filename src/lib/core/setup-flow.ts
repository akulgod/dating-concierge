import type { OccasionId, SetupPrefill, WhenAnswer } from "./setup";

export const SETUP_STEPS = ["occasion", "who", "when", "where"] as const;

export type WhoTile = "me" | "two" | "double" | "group";

export const WHO_TILES = [
  { key: "me", emoji: "🙋", label: "Just me", size: 1 },
  { key: "two", emoji: "👯", label: "The two of us", size: 2 },
  { key: "double", emoji: "💑💑", label: "Double date", size: 4 },
  { key: "group", emoji: "🎉", label: "A group", size: null },
] as const;

export function stepGroupSize(n: number, delta: 1 | -1): number {
  return Math.min(6, Math.max(3, n + delta));
}

export type FlowState = {
  step: number;
  occasion: OccasionId | null;
  who: { tile: WhoTile; size: number } | null;
  when: WhenAnswer | null;
  area: string;
};

export type FlowAction =
  | { type: "occasion"; id: OccasionId }
  | { type: "who"; tile: WhoTile; size: number }
  | { type: "when"; when: WhenAnswer }
  | { type: "area"; text: string }
  | { type: "back" };

function whoFrom(n: number | null | undefined): FlowState["who"] {
  if (n == null) return null;
  if (n === 1) return { tile: "me", size: 1 };
  if (n === 2) return { tile: "two", size: 2 };
  if (n === 4) return { tile: "double", size: 4 };
  return { tile: "group", size: n };
}

export function initialFlow(prefill?: SetupPrefill): FlowState {
  return {
    step: 0,
    occasion: prefill?.occasion ?? null,
    who: whoFrom(prefill?.groupSize),
    when: prefill?.when ?? null,
    area: prefill?.area ?? "",
  };
}

const next = (step: number) => Math.min(step + 1, SETUP_STEPS.length - 1);

export function setupReducer(s: FlowState, a: FlowAction): FlowState {
  switch (a.type) {
    case "occasion":
      return { ...s, occasion: a.id, step: next(s.step) };
    case "who":
      return { ...s, who: { tile: a.tile, size: a.size }, step: next(s.step) };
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
  if (!s.occasion || !s.when || !s.who) return null;
  const groupSize = String(s.who.size);
  if (s.when.kind === "custom") {
    return {
      occasion: s.occasion,
      groupSize,
      when: "custom",
      timeStart: String(s.when.start),
      timeEnd: String(s.when.end),
    };
  }
  return { occasion: s.occasion, groupSize, when: s.when.kind === "none" ? "none" : s.when.id };
}
