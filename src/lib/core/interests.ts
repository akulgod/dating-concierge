import { z } from "zod";
import { PLACES_CHIP_IDS, type PlacesChipId } from "./places";

// INTEREST_MAX must equal INTEREST_IDS.length (a test pins it). Any new id must not hint at
// health, religion, sexuality or politics (my-interests D2) and must match ^[a-z][a-z0-9_]{0,31}$
// (the SQL shape check).
export const INTEREST_IDS = PLACES_CHIP_IDS;
export type InterestId = PlacesChipId;
export const INTEREST_MAX = 6;
export const INTEREST_FIELD = "interest";
export const INTERESTS_PATH = "/account/interests";

export type InterestsSaveState =
  | { kind: "idle" }
  | { kind: "saved"; selected: InterestId[] }
  | { kind: "cleared" }
  | { kind: "failed" };
export const INTERESTS_IDLE: InterestsSaveState = { kind: "idle" };

export const InterestsInputSchema = z
  .array(z.enum(INTEREST_IDS))
  .max(INTEREST_MAX)
  .refine((a) => new Set(a).size === a.length);

export function parseInterests(input: unknown): InterestId[] | null {
  const r = InterestsInputSchema.safeParse(input);
  if (!r.success) return null;
  return INTEREST_IDS.filter((id) => r.data.includes(id));
}

export function visibleInterests(stored: unknown): InterestId[] {
  return Array.isArray(stored) ? INTEREST_IDS.filter((id) => stored.includes(id)) : [];
}

export function saveNotice(
  state: InterestsSaveState,
  dismissed: InterestsSaveState,
): "saved" | "cleared" | "failed" | null {
  if (state === dismissed || state.kind === "idle") return null;
  return state.kind;
}
