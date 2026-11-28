import { z } from "zod";
import { localDate } from "./plan-day";
import { SAVE_HANDOFF_PATH, type PlanStatus, type SeatStatus } from "./plan-handoff";
import type { PlaceKind } from "./places";
import { OCCASIONS, TIME_BLOCKS, summaryLine, type StoredSetup } from "./setup";

export const PLANS_PATH = "/account/plans";
export const PROFILES_PATH = "/account/profiles";
export const MATCH_REQUESTS_PER_HOUR = 20;
export const NEXT_FIELD = "next";
export const NEXT_PLANS = "plans";
export const NEXT_PROFILES = "profiles";
export type SignInNext = "plans" | "profiles";

export function parseNext(v: unknown): SignInNext | null {
  return v === NEXT_PLANS || v === NEXT_PROFILES ? v : null;
}
export const NEXT_COOKIE = "acct_next";
export const NEXT_COOKIE_MAX_AGE_S = 600;

export const PLAN_SAVED = "plan_saved";
export const PLAN_ALREADY = "plan_already";
export const PLAN_SAVE_FAILED = "plan_save_failed";

export type PlansNotice = "plan_saved" | "plan_already" | "plan_save_failed" | "google_failed" | null;

export function parsePlansNotice(value: string | undefined): PlansNotice {
  return value === PLAN_SAVED || value === PLAN_ALREADY || value === PLAN_SAVE_FAILED || value === "google_failed"
    ? value
    : null;
}

export function snapshotSetup(row: {
  occasion: string | null;
  time_block: string | null;
  time_start: number | null;
  time_end: number | null;
  plan_day: string | null;
}): StoredSetup | null {
  if (row.occasion === null) return null;
  const occasion = OCCASIONS.find((o) => o.id === row.occasion);
  if (!occasion) throw new Error("unknown occasion");
  if (row.time_block === null) return { occasion: occasion.id, time: null, day: null };
  const block = row.time_block === "custom" ? "custom" : TIME_BLOCKS.find((b) => b.id === row.time_block)?.id;
  if (!block) throw new Error("unknown time_block");
  return {
    occasion: occasion.id,
    time: { block, start: row.time_start!, end: row.time_end! },
    day: row.plan_day,
  };
}

export function planTitle(setup: StoredSetup | null, groupSize: number): string {
  if (setup) return summaryLine(setup, groupSize);
  return groupSize === 1 ? "A plan · Just you" : `A plan · ${groupSize} people`;
}

export type Ended = "matches" | "none" | "unfinished";

export function endedOutcome(matchIds: readonly string[] | null): Ended {
  if (matchIds === null) return "unfinished";
  return matchIds.length === 0 ? "none" : "matches";
}

export type SavedPlanRecord = {
  id: string;
  participantId: string | null;
  savedAt: Date;
  setup: StoredSetup | null;
  groupSize: number;
  matchSource: "catalogue" | "places" | null;
  matchIds: string[] | null;
  matchKinds: PlaceKind[] | null;
};

export type PlanRowData = {
  id: string;
  title: string;
  day: string | null;
  savedAt: string;
  live: { area: string | null; status: PlanStatus; inviteCode: string | null } | null;
  ended: Ended | null;
};

export function toPlanRow(rec: SavedPlanRecord, seat: SeatStatus | null): PlanRowData {
  const base = {
    id: rec.id,
    title: planTitle(rec.setup, rec.groupSize),
    day: rec.setup?.day ?? null,
    savedAt: rec.savedAt.toISOString(),
  };
  if (seat) {
    return {
      ...base,
      live: {
        area: seat.areaText,
        status: seat.status,
        inviteCode: seat.groupSize > 1 && seat.joined < seat.groupSize ? seat.code : null,
      },
      ended: null,
    };
  }
  return { ...base, live: null, ended: endedOutcome(rec.matchIds) };
}

export function splitPlans<T extends Pick<PlanRowData, "day" | "savedAt" | "live">>(
  rows: readonly T[],
  today: string,
): { upcoming: T[]; past: T[] } {
  const upcoming: T[] = [];
  const past: T[] = [];
  for (const r of rows) {
    if (r.live === null || (r.day !== null && r.day < today)) past.push(r);
    else upcoming.push(r);
  }
  const bySaved = (a: T, b: T) => (a.savedAt < b.savedAt ? 1 : a.savedAt > b.savedAt ? -1 : 0);
  upcoming.sort((a, b) => {
    if (a.day !== b.day) {
      if (a.day === null) return 1;
      if (b.day === null) return -1;
      return a.day < b.day ? -1 : 1;
    }
    return bySaved(a, b);
  });
  const key = (r: T) => r.day ?? localDate(new Date(r.savedAt));
  past.sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    if (ka !== kb) return ka < kb ? 1 : -1;
    return bySaved(a, b);
  });
  return { upcoming, past };
}

export function inviteFor(row: PlanRowData, section: "upcoming" | "past"): string | null {
  return section === "upcoming" ? (row.live?.inviteCode ?? null) : null;
}

export function afterSignInPath(i: {
  pendingSave: boolean;
  next: unknown;
}): "/account" | "/account/plans" | "/account/plans/save" | "/account/profiles" {
  if (i.pendingSave) return SAVE_HANDOFF_PATH;
  if (i.next === NEXT_PLANS) return PLANS_PATH;
  if (i.next === NEXT_PROFILES) return PROFILES_PATH;
  return "/account";
}

export const PlansActionInputSchema = z.object({ op: z.enum(["remove", "open"]), id: z.uuid() });

export type PlansActionState =
  | { kind: "idle" }
  | { kind: "removed"; live: boolean }
  | { kind: "failed" }
  | { kind: "limited" }
  | { kind: "open"; href: string };
