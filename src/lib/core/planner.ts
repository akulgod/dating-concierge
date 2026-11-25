import type { PlaceKind } from "./places";
import { formatWindow, windowMinutes } from "./setup";

export type PlanRole = "meal" | "drinks" | "treat" | "activity";

export const CURATED_ROLES: Readonly<Record<string, PlanRole>> = {
  "new-restaurant": "meal",
  "street-food": "meal",
  "cooking-together": "meal",
  "cocktail-bar": "drinks",
  "coffee-walk": "treat",
  "dessert-run": "treat",
};

export const KIND_ROLES: Readonly<Record<PlaceKind, PlanRole>> = {
  restaurant: "meal",
  bar: "drinks",
  cafe: "treat",
  bowling_alley: "activity",
  arcade: "activity",
  escape_room: "activity",
  park: "activity",
  museum: "activity",
};

export function roleForSlug(slug: string): PlanRole {
  return Object.hasOwn(CURATED_ROLES, slug) ? CURATED_ROLES[slug] : "activity";
}

export function roleForKind(kind: PlaceKind): PlanRole {
  return KIND_ROLES[kind];
}

/** Minutes from midnight of the window's first day; end may exceed 1440. */
export type Span = { start: number; end: number };

export const NOMINAL_EVENING = { start: 1140, end: 60 } as const;

export function blockCount(minutes: number): number {
  return Math.min(4, Math.max(1, Math.floor(minutes / 90)));
}

export function splitWindow(start: number, end: number): Span[] {
  const length = windowMinutes(start, end);
  const n = blockCount(length);
  const steps = length / 30;
  const base = Math.floor(steps / n);
  const extra = steps % n;
  const spans: Span[] = [];
  let at = start;
  for (let i = 0; i < n; i++) {
    const len = (base + (i < extra ? 1 : 0)) * 30;
    spans.push({ start: at, end: at + len });
    at += len;
  }
  return spans;
}

export function rolePreference(startMinute: number): readonly [PlanRole, PlanRole, PlanRole, PlanRole] {
  const c = startMinute % 1440;
  if (c >= 300 && c < 690) return ["meal", "treat", "activity", "drinks"];
  if (c >= 690 && c < 840) return ["meal", "activity", "treat", "drinks"];
  if (c >= 840 && c < 1050) return ["activity", "treat", "meal", "drinks"];
  if (c >= 1050 && c < 1260) return ["meal", "activity", "drinks", "treat"];
  return ["drinks", "activity", "meal", "treat"];
}

export function blockLabel(role: PlanRole, startMinute: number): string {
  const c = startMinute % 1440;
  switch (role) {
    case "meal":
      if (c >= 300 && c < 690) return "Brunch";
      if (c >= 690 && c < 1020) return "Lunch";
      if (c >= 1020 && c < 1350) return "Dinner";
      return "Late-night bite";
    case "drinks":
      return c >= 1350 || c < 300 ? "Late-night drinks" : "Drinks";
    case "treat":
      return "Coffee & sweets";
    case "activity":
      return "Something fun";
  }
}

export const FREE_TIME = "Free time";
export const FREE_TIME_SUBLINE = "Nothing you matched fits here. Wander, rest or improvise.";

export type PlanItem = { id: string; role: PlanRole };
export type Fill = { span: Span; id: string | null; role: PlanRole | null };

export function fillBlocks(
  spans: readonly Span[],
  items: readonly PlanItem[],
  fits: (id: string, span: Span) => boolean,
): { fills: Fill[]; rest: string[] } {
  const fills: Fill[] = spans.map((span) => ({ span, id: null, role: null }));
  const used = new Set<string>();
  let mealPlaced = false;
  for (let k = 0; k < 4; k++) {
    for (let b = 0; b < spans.length; b++) {
      if (fills[b].id !== null) continue;
      const want = rolePreference(spans[b].start)[k];
      if (want === "meal" && mealPlaced) continue;
      const pick = items.find((it) => !used.has(it.id) && it.role === want && fits(it.id, spans[b]));
      if (pick) {
        fills[b] = { span: spans[b], id: pick.id, role: want };
        used.add(pick.id);
        if (want === "meal") mealPlaced = true;
      }
    }
  }
  const rest = items.filter((it) => !used.has(it.id)).map((it) => it.id);
  return { fills, rest };
}

export function timedLine(span: Span, label: string): string {
  return `${formatWindow(span.start % 1440, span.end % 1440)} · ${label}`;
}

export function untimedLine(n: number, label: string): string {
  return `${n} · ${label}`;
}
