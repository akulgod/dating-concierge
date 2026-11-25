import { formatDay } from "./plan-day";
import { hoursVerdict, type HoursVerdict, type PlaceHours } from "./opening-hours";
import {
  FREE_TIME,
  NOMINAL_EVENING,
  blockLabel,
  fillBlocks,
  splitWindow,
  timedLine,
  untimedLine,
  type PlanRole,
  type Span,
} from "./planner";
import { formatWindow, type StoredSetup } from "./setup";

export type PlanMatch = { id: string; role: PlanRole; place: boolean; hours: PlaceHours | null };
// fits: ids of the matches that can go in that block (every match, when nothing rules one out).
export type PlanBlock = { lead: string; start: number; fits: string[] };
type PlanBase = { blocks: PlanBlock[]; matches: { id: string; role: PlanRole }[]; rest: string[]; note: string };
export type ResultsPlan =
  | (PlanBase & { kind: "timed"; items: { line: string; id: string | null }[] }) // id null = Free time
  | (PlanBase & { kind: "untimed"; items: { line: string; id: string }[] });

export const NOTE_GENERIC = "Just a suggestion. Check opening times before you go.";
export const NOTE_UNTIMED = "No time set, so here's an order to try. Check opening times before you go.";

export function noteChecked(day: string): string {
  return `Opening hours checked for ${formatDay(day)}. They can change, so check before you go.`;
}

export function wantsHours(setup: StoredSetup | null, matchCount: number): boolean {
  return setup !== null && setup.time !== null && setup.day !== null && matchCount > 0;
}

// Pure: only the setup, the matches in results order and the fetch time go in.
export function resultsPlan(i: { setup: StoredSetup | null; matches: readonly PlanMatch[]; fetchedAt: Date }): ResultsPlan | null {
  const { setup, matches, fetchedAt } = i;
  if (setup === null || matches.length === 0) return null;
  const roles = matches.map((m) => ({ id: m.id, role: m.role }));

  if (setup.time === null) {
    const spans = splitWindow(NOMINAL_EVENING.start, NOMINAL_EVENING.end);
    const { fills, rest } = fillBlocks(spans, matches, () => true);
    const items: { line: string; id: string }[] = [];
    const blocks: PlanBlock[] = [];
    for (const f of fills) {
      if (f.id === null || f.role === null) continue;
      items.push({ line: untimedLine(items.length + 1, blockLabel(f.role, f.span.start)), id: f.id });
      blocks.push({ lead: String(items.length), start: f.span.start, fits: matches.map((m) => m.id) });
    }
    return { kind: "untimed", items, blocks, matches: roles, rest, note: NOTE_UNTIMED };
  }

  const day = setup.day;
  const spans = splitWindow(setup.time.start, setup.time.end);
  const byId = new Map(matches.map((m) => [m.id, m]));
  const verdict = (m: PlanMatch, span: Span): HoursVerdict =>
    !m.place || day === null ? "unknown" : hoursVerdict(m.hours, day, span, fetchedAt);
  const fit = (m: PlanMatch, span: Span): boolean => verdict(m, span) !== "closed";
  const { fills, rest } = fillBlocks(spans, matches, (id, span) => {
    const m = byId.get(id);
    return m === undefined || fit(m, span);
  });
  if (fills.every((f) => f.id === null)) return null;
  const items = fills.map((f) => ({
    line: timedLine(f.span, f.id !== null && f.role !== null ? blockLabel(f.role, f.span.start) : FREE_TIME),
    id: f.id,
  }));
  const blocks = fills.map((f) => ({
    lead: formatWindow(f.span.start % 1440, f.span.end % 1440),
    start: f.span.start,
    fits: matches.filter((m) => fit(m, f.span)).map((m) => m.id),
  }));
  const note =
    day !== null && matches.some((m) => m.place && spans.some((sp) => verdict(m, sp) !== "unknown"))
      ? noteChecked(day)
      : NOTE_GENERIC;
  return { kind: "timed", items, blocks, matches: roles, rest, note };
}
