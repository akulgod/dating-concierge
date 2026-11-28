import type { GroupKind } from "./group";
import type { View } from "./view";

export const SAVE_COOKIE = "plan_save";
export const SAVE_COOKIE_PATH = "/account";
export const SAVE_HANDOFF_PATH = "/account/plans/save";
export const SAVE_CODE_TTL_S = 600;
// Longer than the code, so an expired code still reaches the server and gets the failure message.
export const SAVE_COOKIE_MAX_AGE_S = 900;
export const SAVE_TAPS_PER_HOUR = 10;

export const MOVE_CODE_TTL_S = 60;
export const MOVE_COOKIE_MAX_AGE_S = 60;
export const MOVES_PER_HOUR = 5;

export const OWN_SEAT_PARAM = "seat";
export const OWN_SEAT_VALUE = "own";

export function moveCookieName(sessionId: string): string {
  return "mv_" + sessionId;
}

export function movePath(code: string): string {
  return `/s/${code}/open`;
}

export function ownSeatPath(code: string): string {
  return `/s/${code}?${OWN_SEAT_PARAM}=${OWN_SEAT_VALUE}`;
}

export function canSave(view: View, kind: GroupKind): boolean {
  switch (view) {
    case "share":
    case "waiting":
    case "results":
      return true;
    case "waiting_pool":
      return kind !== "solo";
    default:
      return false;
  }
}

export type SaveStartState = { kind: "idle" | "ok" | "limited" | "failed" | "not_allowed" };

export type PlanStatus = "your_turn" | "waiting" | "results";

export function planStatus(view: View): PlanStatus | null {
  switch (view) {
    case "share":
    case "picks":
    case "waiting_picks":
    case "swipe":
      return "your_turn";
    case "waiting":
    case "waiting_pool":
      return "waiting";
    case "results":
      return "results";
    default:
      return null;
  }
}

export type SeatStatus = {
  code: string;
  areaText: string | null;
  status: PlanStatus;
  joined: number;
  groupSize: number;
};
