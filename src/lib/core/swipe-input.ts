import { z } from "zod";
import type { Progress } from "./session-state";
import { isValidCode } from "./code";

// Separate from actions.ts because a "use server" file may only export async functions.
export const SwipeInputSchema = z.object({
  code: z.string().refine(isValidCode),
  activityId: z.uuid(),
  liked: z.boolean(),
});

export type SwipeResult =
  | { ok: true; finished: boolean; match: boolean; progress?: Progress }
  | { ok: false; reason: "invalid" | "not_allowed" | "finished" | "not_in_deck" };
