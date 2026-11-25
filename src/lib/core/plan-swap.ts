import type { GroupKind } from "./group";
import { blockLabel, FREE_TIME, type PlanRole } from "./planner";
import type { ResultsPlan } from "./results-plan";

// null = Free time
export type SwapPick = string | null;
export type SwapState = { placed: readonly (string | null)[]; open: number | null; said: string };
export type SwapAction =
  | { type: "toggle"; block: number }
  | { type: "close" }
  | { type: "choose"; block: number; pick: SwapPick };

export const SWAP_IN = "Swap in:";
export const KEEP_THIS = "Keep this";
export const SWAP_HINT = "Swap";

export function initialSwap(plan: ResultsPlan): SwapState {
  return { placed: plan.items.map((i) => i.id), open: null, said: "" };
}

// Titles must tell the buttons apart: repeats get " 2", " 3"… so two failed same-kind matches stay distinct.
export function uniqueTitles(entries: readonly { id: string; title: string }[]): Record<string, string> {
  const taken = new Set(entries.map((e) => e.title));
  const seen = new Map<string, number>();
  const out: Record<string, string> = {};
  for (const { id, title } of entries) {
    const n = (seen.get(title) ?? 0) + 1;
    seen.set(title, n);
    let t = title;
    if (n > 1) {
      let k = n;
      while (taken.has(`${title} ${k}`)) k++;
      t = `${title} ${k}`;
      taken.add(t);
    }
    out[id] = t;
  }
  return out;
}

export function alsoMatches(plan: ResultsPlan, placed: readonly (string | null)[]): string[] {
  const used = new Set(placed);
  return plan.matches.filter((m) => !used.has(m.id)).map((m) => m.id);
}

function roleOf(plan: ResultsPlan, id: string): PlanRole | null {
  return plan.matches.find((m) => m.id === id)?.role ?? null;
}

export function swapOptions(plan: ResultsPlan, placed: readonly (string | null)[], block: number): SwapPick[] {
  const b = plan.blocks[block];
  if (b === undefined) return [];
  const mealElsewhere = placed.some((id, i) => i !== block && id !== null && roleOf(plan, id) === "meal");
  const out: SwapPick[] = alsoMatches(plan, placed).filter(
    (id) => b.fits.includes(id) && !(mealElsewhere && roleOf(plan, id) === "meal"),
  );
  if (plan.kind === "timed" && placed[block] !== null) out.push(null);
  return out;
}

export function tileLine(plan: ResultsPlan, placed: readonly (string | null)[], block: number): string {
  const b = plan.blocks[block];
  const id = placed[block];
  const role = id === null || id === undefined ? null : roleOf(plan, id);
  const label = role === null ? FREE_TIME : blockLabel(role, b.start);
  return `${b.lead} · ${label}`;
}

export function swapAnnouncement(plan: ResultsPlan, block: number, title: string): string {
  const lead = plan.blocks[block].lead;
  return plan.kind === "timed" ? `${lead} is now ${title}` : `Step ${lead} is now ${title}`;
}

export function anySwappable(plan: ResultsPlan, placed: readonly (string | null)[]): boolean {
  return plan.blocks.some((_, i) => swapOptions(plan, placed, i).length > 0);
}

export function swapReducer(
  plan: ResultsPlan,
  titles: Readonly<Record<string, string>>,
  s: SwapState,
  a: SwapAction,
): SwapState {
  switch (a.type) {
    case "toggle":
      if (swapOptions(plan, s.placed, a.block).length === 0) return s;
      return { ...s, open: s.open === a.block ? null : a.block };
    case "close":
      return s.open === null ? s : { ...s, open: null };
    case "choose": {
      if (s.open !== a.block || !swapOptions(plan, s.placed, a.block).includes(a.pick)) return s;
      const placed = s.placed.slice();
      placed[a.block] = a.pick;
      const title = a.pick === null ? FREE_TIME : (titles[a.pick] ?? "");
      return { placed, open: null, said: swapAnnouncement(plan, a.block, title) };
    }
  }
}

export function planExplanation(kind: GroupKind, swappable: boolean): string {
  const lead =
    kind === "pair"
      ? "Made from what you both said yes to."
      : kind === "group"
        ? "Made from what your group said yes to."
        : "Made from what you liked.";
  return swappable
    ? `${lead} Tap a block to swap it. Swaps are just on your screen.`
    : `${lead} Swaps are just on your screen.`;
}
