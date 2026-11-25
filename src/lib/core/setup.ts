import { DAY_UNSURE, formatDay, inCreateRange, isCalendarDate, type DayAnswer } from "./plan-day";

export const OCCASIONS = [
  { id: "date", emoji: "💘", label: "Date" },
  { id: "night_out", emoji: "🍻", label: "Night out with friends" },
  { id: "birthday", emoji: "🎂", label: "Birthday" },
  { id: "solo", emoji: "🧭", label: "Solo adventure" },
  { id: "family", emoji: "🏡", label: "Family time" },
  { id: "hanging_out", emoji: "🛋️", label: "Just hanging out" },
] as const;
export type OccasionId = (typeof OCCASIONS)[number]["id"];

export const TIME_BLOCKS = [
  { id: "brunch", emoji: "🥞", label: "Brunch o'clock", start: 660, end: 840 },
  { id: "afternoon", emoji: "☀️", label: "Lazy afternoon", start: 840, end: 1080 },
  { id: "dinner", emoji: "🍝", label: "Dinner and a bit", start: 1140, end: 1320 },
  { id: "night", emoji: "🌙", label: "Night out", start: 1140, end: 60 },
  { id: "late", emoji: "🦉", label: "What's a curfew?", start: 1260, end: 180 },
] as const;
export type TimeBlockId = (typeof TIME_BLOCKS)[number]["id"];

export const NOT_SURE = { emoji: "🤷", label: "Not sure yet" } as const;
export const PICK_OWN = { emoji: "✏️", label: "Pick my own" } as const;

export type TimeWindow = { block: TimeBlockId | "custom"; start: number; end: number };
/** The stored part of the setup (SessionRow.setup); the group size is stored apart. */
export type StoredSetup = { occasion: OccasionId; time: TimeWindow | null; day: string | null };
export type SetupAnswers = StoredSetup & { groupSize: number };
export type WhenAnswer =
  | { kind: "none" }
  | { kind: "block"; id: TimeBlockId }
  | { kind: "custom"; start: number; end: number };
export type SetupPrefill = {
  occasion: OccasionId | null;
  when: WhenAnswer | null;
  area: string;
  groupSize: number | null;
  day?: DayAnswer | null;
};

export function windowMinutes(start: number, end: number): number {
  return (end - start + 1440) % 1440;
}

export function isValidWindow(start: number, end: number): boolean {
  const ok = (n: number) => Number.isInteger(n) && n % 30 === 0 && n >= 0 && n <= 1410;
  if (!ok(start) || !ok(end)) return false;
  const w = windowMinutes(start, end);
  return w >= 60 && w <= 720;
}

export function formatTime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const suffix = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function formatWindow(start: number, end: number): string {
  return `${formatTime(start)} – ${formatTime(end)}`;
}

export const TIME_OPTIONS: readonly number[] = Array.from({ length: 48 }, (_, i) => i * 30);

export function occasionInfo(id: OccasionId): { emoji: string; label: string } {
  const o = OCCASIONS.find((x) => x.id === id)!;
  return { emoji: o.emoji, label: o.label };
}

export function summaryLine(setup: StoredSetup, groupSize: number): string {
  const { emoji, label } = occasionInfo(setup.occasion);
  const size = groupSize === 1 ? "Just you" : `${groupSize} people`;
  let line = `${emoji} ${label} · ${size}`;
  if (setup.day) line += ` · ${formatDay(setup.day)}`;
  if (setup.time) line += ` · ${formatWindow(setup.time.start, setup.time.end)}`;
  return line;
}

const DIGITS = /^\d{1,4}$/;

export function parseSetup(raw: {
  occasion: unknown;
  when: unknown;
  timeStart: unknown;
  timeEnd: unknown;
  groupSize: unknown;
  day?: unknown;
}, now: Date): SetupAnswers | null {
  if (typeof raw.groupSize !== "string" || !/^[1-6]$/.test(raw.groupSize)) return null;
  const groupSize = Number(raw.groupSize);
  const occ = OCCASIONS.find((o) => typeof raw.occasion === "string" && o.id === raw.occasion);
  if (!occ) return null;
  // The day goes with a time window: required with one, refused without (planner R29).
  const withDay = (time: TimeWindow | null): SetupAnswers | null => {
    if (time === null) {
      return raw.day !== null && raw.day !== undefined ? null : { occasion: occ.id, time, day: null, groupSize };
    }
    if (typeof raw.day !== "string") return null;
    if (raw.day === DAY_UNSURE) return { occasion: occ.id, time, day: null, groupSize };
    return isCalendarDate(raw.day) && inCreateRange(raw.day, now)
      ? { occasion: occ.id, time, day: raw.day, groupSize }
      : null;
  };
  const when = raw.when;
  if (typeof when !== "string") return null;
  if (when === "custom") {
    if (typeof raw.timeStart !== "string" || typeof raw.timeEnd !== "string") return null;
    if (!DIGITS.test(raw.timeStart) || !DIGITS.test(raw.timeEnd)) return null;
    const start = Number(raw.timeStart);
    const end = Number(raw.timeEnd);
    if (!isValidWindow(start, end)) return null;
    return withDay({ block: "custom", start, end });
  }
  if (raw.timeStart !== null || raw.timeEnd !== null) return null;
  if (when === "none") return withDay(null);
  const block = TIME_BLOCKS.find((b) => b.id === when);
  if (!block) return null;
  return withDay({ block: block.id, start: block.start, end: block.end });
}

export function prefillFrom(row: {
  setup: StoredSetup | null;
  areaText: string | null;
  groupSize: number;
}): SetupPrefill {
  const area = row.areaText ?? "";
  if (!row.setup) return { occasion: null, when: null, area, groupSize: null, day: null };
  const t = row.setup.time;
  const when: WhenAnswer = !t
    ? { kind: "none" }
    : t.block === "custom"
      ? { kind: "custom", start: t.start, end: t.end }
      : { kind: "block", id: t.block };
  const day: DayAnswer | null = !t ? null : row.setup.day ? { kind: "date", day: row.setup.day } : { kind: "unsure" };
  return { occasion: row.setup.occasion, when, area, groupSize: row.groupSize, day };
}
