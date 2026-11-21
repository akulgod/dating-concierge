import { z } from "zod";
import { isValidCode } from "./code";
import { CATEGORY_IDS } from "./categories";
import { chipIdsFor, PLACES_CHIP_IDS, type ChipSet } from "./places";

// Separate from actions because a "use server" file may only export async functions.
export const MIN_CHIPS = 3;
export const MAX_CHIPS = 6;
export const MAX_TEXT_LENGTH = 200;
export const MAX_RAW_TEXT_LENGTH = 2000;

// Length is JS string.length, the same unit as the textarea's maxLength.
const TextSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((v) => v ?? "")
  .refine((v) => v.length <= MAX_RAW_TEXT_LENGTH)
  .transform((v) => v.trim())
  .refine((v) => v.length <= MAX_TEXT_LENGTH)
  .transform((v) => (v === "" ? null : v));

export const PicksInputSchema = z.object({
  code: z.string().refine(isValidCode),
  categories: z
    .array(z.enum([...CATEGORY_IDS, ...PLACES_CHIP_IDS]))
    .min(MIN_CHIPS)
    .max(MAX_CHIPS)
    .refine((c) => new Set(c).size === c.length, "no duplicates"),
  text: TextSchema,
});

// The schema checks shape only; this checks the ids belong to the session's chip set.
export function chipsMatchSet(categories: readonly string[], chipSet: ChipSet): boolean {
  const allowed = chipIdsFor(chipSet);
  return categories.every((c) => allowed.includes(c));
}

export type PicksInput = z.output<typeof PicksInputSchema>;

// Form state for submitPicks.
export type PicksState = { error: string | null };
