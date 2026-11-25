// Google opening hours (Places API (New) currentOpeningHours / regularOpeningHours), parsed
// defensively and checked against one planner block. Pure: callers pass the fetch time.
// The hours are place-local and carry no time zone, so current hours are used only for the
// dates they surely cover (currentCoverage), and otherwise the regular weekly hours.
// Anything unreadable is null, and missing hours are "unknown", never "closed".

import { dayNumber, fromDayNumber, isCalendarDate, utcDate, weekdayOf } from "./plan-day";

export type HoursPoint = { date: string | null; day: number; minute: number; truncated: boolean }; // minute = hour*60 + minute; date only in current hours
export type HoursPeriod = { open: HoursPoint; close: HoursPoint | null };
export type OpeningHours = { periods: HoursPeriod[] };
export type PlaceHours = { current: OpeningHours | null; regular: OpeningHours | null }; // null = absent or unreadable
export type HoursVerdict = "open" | "closed" | "unknown";

const DAY_MIN = 1440;
const MAX_PERIODS = 100;
// Google can report a midnight close as 23:59; read it as the next midnight so the spans join.
const LAST_MINUTE = DAY_MIN - 1;

function closeEnd(end: number, minute: number): number {
  return minute === LAST_MINUTE ? end + 1 : end;
}

// The 24-hour sentinel: an untruncated open at Sunday 00:00 with no close.
function isAlwaysOpen(p: HoursPeriod): boolean {
  return p.close === null && !p.open.truncated && p.open.day === 0 && p.open.minute === 0;
}

type Span = [number, number];

function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function intIn(x: unknown, lo: number, hi: number): x is number {
  return Number.isInteger(x) && (x as number) >= lo && (x as number) <= hi;
}

function pad(n: number, width: number): string {
  return String(n).padStart(width, "0");
}

function parseDate(raw: unknown): string | null {
  if (!isObject(raw)) return null;
  const { year, month, day } = raw;
  if (!intIn(year, 0, 9999) || !intIn(month, 1, 12) || !intIn(day, 1, 31)) return null;
  const s = `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
  return isCalendarDate(s) ? s : null;
}

function parsePoint(raw: unknown, kind: "current" | "regular"): HoursPoint | null {
  if (!isObject(raw)) return null;
  const { day, hour, minute, truncated } = raw;
  if (!intIn(day, 0, 6) || !intIn(hour, 0, 23) || !intIn(minute, 0, 59)) return null;
  if (truncated !== undefined && typeof truncated !== "boolean") return null;
  let date: string | null = null;
  if (kind === "current") {
    date = parseDate(raw.date);
    if (date === null || weekdayOf(date) !== day) return null;
  }
  return { date, day, minute: hour * 60 + minute, truncated: truncated ?? false };
}

// Absolute minutes since the epoch's midnight; only for current points (which have a date).
function abs(p: HoursPoint): number {
  return dayNumber(p.date as string) * DAY_MIN + p.minute;
}

export function parseOpeningHours(raw: unknown, kind: "current" | "regular"): OpeningHours | null {
  if (!isObject(raw) || !Array.isArray(raw.periods) || raw.periods.length > MAX_PERIODS) return null;
  const periods: HoursPeriod[] = [];
  for (const el of raw.periods) {
    if (!isObject(el)) return null;
    const open = parsePoint(el.open, kind);
    if (open === null) return null;
    let close: HoursPoint | null = null;
    if (el.close !== undefined) {
      close = parsePoint(el.close, kind);
      if (close === null) return null;
    }
    if (kind === "current") {
      if (close !== null && !open.truncated && !close.truncated && abs(close) <= abs(open)) return null;
    } else if (close === null && !(open.day === 0 && open.minute === 0)) {
      return null;
    }
    periods.push({ open, close });
  }
  return { periods };
}

export function currentCoverage(current: OpeningHours, fetchedAt: Date): { first: number; last: number } | null {
  if (Number.isNaN(fetchedAt.getTime())) return null;
  // The place-local request date D0 is within a day of the UTC date (UTC−12…UTC+14).
  const u = dayNumber(utcDate(fetchedAt));
  let lo = u - 1;
  let hi = u + 1;
  // An untruncated open lies in [D0, D0 + 6]. Truncated and close points may lie outside it.
  for (const p of current.periods) {
    const { open } = p;
    if (open.truncated || isAlwaysOpen(p)) continue;
    const x = dayNumber(open.date as string);
    lo = Math.max(lo, x - 6);
    hi = Math.min(hi, x);
  }
  if (lo > hi) return null;
  // Dates covered whichever D0 in [lo, hi] is the true one.
  return { first: hi, last: lo + 6 };
}

function currentSpans(current: OpeningHours): Span[] {
  if (current.periods.some(isAlwaysOpen)) return [[-Infinity, Infinity]];
  return current.periods.map(({ open, close }) => [
    open.truncated ? -Infinity : abs(open),
    close === null || close.truncated ? Infinity : closeEnd(abs(close), close.minute),
  ]);
}

// Weekly periods laid out on the dates from a week before the block's first date to its last,
// so a period that started up to 7 days earlier is still followed into the block.
function regularSpans(regular: OpeningHours, firstT: number, lastT: number): Span[] {
  if (regular.periods.some((p) => p.close === null)) return [[-Infinity, Infinity]];
  const spans: Span[] = [];
  for (let d = firstT - 7; d <= lastT; d++) {
    const weekday = weekdayOf(fromDayNumber(d));
    for (const { open, close } of regular.periods) {
      if (close === null || open.day !== weekday) continue;
      const start = d * DAY_MIN + open.minute;
      let end = (d + ((close.day - open.day + 7) % 7)) * DAY_MIN + close.minute;
      if (end <= start) end += 7 * DAY_MIN;
      spans.push([start, closeEnd(end, close.minute)]);
    }
  }
  return spans;
}

// True when one merged span (overlapping or abutting periods joined) holds all of [s, e].
function covers(spans: Span[], s: number, e: number): boolean {
  const sorted = [...spans].sort((a, b) => a[0] - b[0]);
  let cur: Span | null = null;
  for (const next of sorted) {
    if (cur !== null && next[0] <= cur[1]) {
      cur[1] = Math.max(cur[1], next[1]);
      continue;
    }
    if (cur !== null && cur[0] <= s && cur[1] >= e) return true;
    cur = [next[0], next[1]];
  }
  return cur !== null && cur[0] <= s && cur[1] >= e;
}

export function hoursVerdict(
  hours: PlaceHours | null,
  planDay: string,
  span: { start: number; end: number },
  fetchedAt: Date,
): HoursVerdict {
  if (hours === null) return "unknown";
  // A bad day or block can't be checked; never let it read as closed.
  if (!isCalendarDate(planDay) || !Number.isFinite(span.start) || !Number.isFinite(span.end)) return "unknown";
  if (span.end <= span.start) return "unknown";
  const base = dayNumber(planDay) * DAY_MIN;
  const s = base + span.start;
  const e = base + span.end;
  const firstT = Math.floor(s / DAY_MIN);
  const lastT = Math.floor((e - 1) / DAY_MIN);

  if (hours.current !== null) {
    const cov = currentCoverage(hours.current, fetchedAt);
    if (cov !== null && cov.first <= firstT && lastT <= cov.last) {
      return covers(currentSpans(hours.current), s, e) ? "open" : "closed";
    }
  }
  if (hours.regular !== null) return covers(regularSpans(hours.regular, firstT, lastT), s, e) ? "open" : "closed";
  return "unknown";
}
