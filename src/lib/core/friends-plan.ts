import { MIX_IN_MAX } from "./mix-in";
import type { PlacesChipId } from "./places";
import { splitProfiles, type ProfileRow } from "./profiles";

export type PlanState =
  | { mode: "list" }
  | { mode: "select"; selected: string[]; full: boolean }
  | { mode: "setup"; selected: string[]; sets: PlacesChipId[][] };

export type PlanAction =
  | { type: "start" }
  | { type: "toggle"; id: string }
  | { type: "cancel" }
  | { type: "next"; profiles: readonly ProfileRow[] }
  | { type: "back" }
  | { type: "reset" };

export const PLAN_LIST: PlanState = { mode: "list" };

export const showPlanButton = (profiles: readonly ProfileRow[]): boolean => profiles.length > 0;

// Chip ids only, in the Friends list order (friends, then groups), for the selected profiles that still exist.
export function toMixInSets(selected: readonly string[], profiles: readonly ProfileRow[]): PlacesChipId[][] {
  const { friends, groups } = splitProfiles(profiles);
  return [...friends, ...groups].filter((p) => selected.includes(p.id)).map((p) => [...p.interests]);
}

export function planReducer(s: PlanState, a: PlanAction): PlanState {
  if (a.type === "reset") return PLAN_LIST;
  switch (s.mode) {
    case "list":
      return a.type === "start" ? { mode: "select", selected: [], full: false } : s;
    case "select": {
      if (a.type === "cancel") return PLAN_LIST;
      if (a.type === "toggle") {
        let selected: string[];
        if (s.selected.includes(a.id)) selected = s.selected.filter((id) => id !== a.id);
        else if (s.selected.length < MIX_IN_MAX) selected = [...s.selected, a.id];
        else return s;
        return { mode: "select", selected, full: selected.length === MIX_IN_MAX };
      }
      if (a.type === "next") {
        if (s.selected.length === 0) return s;
        return { mode: "setup", selected: s.selected, sets: toMixInSets(s.selected, a.profiles) };
      }
      return s;
    }
    case "setup":
      return a.type === "back"
        ? { mode: "select", selected: s.selected, full: s.selected.length === MIX_IN_MAX }
        : s;
  }
}
