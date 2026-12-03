import { DAY_UNSURE, addDays, type DayAnswer } from "./plan-day";
import type { OccasionId, SetupPrefill, WhenAnswer } from "./setup";

export const SETUP_STEPS = ["occasion", "who", "when", "day", "where"] as const;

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
  day: DayAnswer | null;
  area: string;
  soloOnly: boolean;
};

export type FlowAction =
  | { type: "occasion"; id: OccasionId }
  | { type: "who"; tile: WhoTile; size: number }
  | { type: "when"; when: WhenAnswer }
  | { type: "day"; day: DayAnswer }
  | { type: "area"; text: string }
  | { type: "back" };

function whoFrom(n: number | null | undefined): FlowState["who"] {
  if (n == null) return null;
  if (n === 1) return { tile: "me", size: 1 };
  if (n === 2) return { tile: "two", size: 2 };
  if (n === 4) return { tile: "double", size: 4 };
  return { tile: "group", size: n };
}

// `today` is the device's date (localDate), passed in by the client so this stays pure.
export function initialFlow(prefill: SetupPrefill | undefined, today: string, opts: { soloOnly?: boolean } = {}): FlowState {
  const soloOnly = opts.soloOnly === true;
  let day: DayAnswer | null = null;
  if (prefill?.when && prefill.when.kind !== "none") {
    day = prefill.day ?? null;
    // Only a day among the 7 tiles DayStep shows (today … today + 6) stays pre-selected.
    if (day?.kind === "date" && (day.day < today || day.day > addDays(today, 6))) day = null;
  }
  return {
    step: 0,
    occasion: prefill?.occasion ?? null,
    who: soloOnly ? { tile: "me", size: 1 } : whoFrom(prefill?.groupSize),
    when: prefill?.when ?? null,
    day,
    area: prefill?.area ?? "",
    soloOnly,
  };
}

const next = (step: number) => Math.min(step + 1, SETUP_STEPS.length - 1);

export function setupReducer(s: FlowState, a: FlowAction): FlowState {
  switch (a.type) {
    case "occasion":
      return { ...s, occasion: a.id, step: s.soloOnly ? 2 : next(s.step) };
    case "who":
      return { ...s, who: { tile: a.tile, size: a.size }, step: next(s.step) };
    case "when":
      if (a.when.kind === "none") return { ...s, when: a.when, day: null, step: 4 };
      return { ...s, when: a.when, step: 3 };
    case "day":
      return { ...s, day: a.day, step: 4 };
    case "area":
      return { ...s, area: a.text };
    case "back":
      if (s.step === 4) return { ...s, step: s.when?.kind === "none" ? 2 : 3 };
      if (s.step === 2 && s.soloOnly) return { ...s, step: 0 };
      return { ...s, step: Math.max(s.step - 1, 0) };
  }
}

export function stepIndicator(step: number, soloOnly = false): string {
  if (soloOnly) {
    const solo = SETUP_STEPS.filter((k) => k !== "who");
    const at = solo.indexOf(SETUP_STEPS[step] as (typeof solo)[number]);
    return `${Math.max(at, 0) + 1} of ${solo.length}`;
  }
  return `${step + 1} of ${SETUP_STEPS.length}`;
}

export function setupFormFields(s: FlowState): Record<string, string> | null {
  if (!s.occasion || !s.when || !s.who) return null;
  const groupSize = String(s.who.size);
  if (s.when.kind === "none") return { occasion: s.occasion, groupSize, when: "none" };
  if (s.day === null) return null;
  const day = s.day.kind === "unsure" ? DAY_UNSURE : s.day.day;
  if (s.when.kind === "custom") {
    return {
      occasion: s.occasion,
      groupSize,
      when: "custom",
      timeStart: String(s.when.start),
      timeEnd: String(s.when.end),
      day,
    };
  }
  return { occasion: s.occasion, groupSize, when: s.when.id, day };
}
