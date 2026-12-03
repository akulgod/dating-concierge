import { PLACES_CHIP_IDS, type PlacesChipId } from "./places";

export const MIX_IN_FIELD = "mixIn";
export const MIX_IN_MAX = 5;
export const MIX_IN_SET_MAX = 6;

const known = (id: unknown): id is PlacesChipId => typeof id === "string" && (PLACES_CHIP_IDS as readonly string[]).includes(id);

const inChipOrder = (ids: readonly string[]): PlacesChipId[] => PLACES_CHIP_IDS.filter((c) => ids.includes(c));

export function encodeMixIn(set: readonly string[]): string {
  return inChipOrder(set).join(",");
}

export function parseMixIns(values: readonly unknown[], groupSize: number): PlacesChipId[][] | null {
  if (values.length === 0) return [];
  if (groupSize !== 1 || values.length > MIX_IN_MAX) return null;
  const sets: PlacesChipId[][] = [];
  for (const v of values) {
    if (typeof v !== "string" || v.length > 64 || !/^[a-z_]+(,[a-z_]+)*$/.test(v)) return null;
    const parts = v.split(",");
    if (parts.length > MIX_IN_SET_MAX || new Set(parts).size !== parts.length || !parts.every(known)) return null;
    sets.push(inChipOrder(parts));
  }
  return sets;
}

export function storedMixIns(raw: unknown): PlacesChipId[][] {
  if (!Array.isArray(raw) || raw.length > MIX_IN_MAX) return [];
  const sets: PlacesChipId[][] = [];
  for (const s of raw) {
    if (!Array.isArray(s) || s.length < 1 || s.length > MIX_IN_SET_MAX) return [];
    if (!s.every(known) || new Set(s).size !== s.length) return [];
    sets.push(inChipOrder(s));
  }
  return sets;
}

export function mixInChips(own: readonly string[], sets: readonly (readonly string[])[]): string[] {
  const out = [...own];
  for (const set of sets) for (const id of set) if (!out.includes(id)) out.push(id);
  return out;
}
