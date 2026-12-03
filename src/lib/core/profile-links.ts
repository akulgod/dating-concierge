import type { PlacesChipId } from "./places";
import { parseProfileInterests } from "./profiles";

// Must equal the SQL functions: 30-day links, 10 saves per hour (removal is never limited), 5 waiting asks.
export const FRIEND_LINK_DAYS = 30;
export const FRIEND_LINK_TAPS_PER_HOUR = 10;
export const WAITING_ASKS_MAX = 5;
export const friendLinkPath = (code: string): string => `/f/${code}`;
export const FRIEND_SHARE_TEXT = "What do you enjoy doing? Tap a few things so I can plan stuff we'll both like:";
export const FRIEND_LINK_FIELDS = { op: "op", code: "code", interest: "interest" } as const;
export const FRIEND_LINK_OPS = ["save", "remove"] as const;
export const LINK_ROW_FIELDS = { op: "op", id: "id", name: "name" } as const;
export const LINK_ROW_OPS = ["new_link", "stop_link", "rename"] as const;
export const ASK_NAME_FIELD = "name";

export const parseFriendPicks = (values: unknown[]): PlacesChipId[] | "missing" | null =>
  parseProfileInterests(values);

export function untilText(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone }).format(new Date(iso));
}

export const savedMessage = (iso: string, timeZone?: string): string =>
  `Thanks, your picks are saved. You can change them with this link until ${untilText(iso, timeZone)}.`;

export type AskState =
  | { kind: "idle" }
  | { kind: "asked"; name: string; code: string }
  | { kind: "name_invalid" }
  | { kind: "name_taken" }
  | { kind: "limit" }
  | { kind: "waiting_limit" }
  | { kind: "failed" };
export type LinkRowState =
  | { kind: "idle" }
  | { kind: "linked"; code: string }
  | { kind: "stopped" }
  | { kind: "renamed" }
  | { kind: "name_invalid" }
  | { kind: "name_taken" }
  | { kind: "not_found" }
  | { kind: "failed" };
export type FriendLinkState =
  | { kind: "idle" }
  | { kind: "saved"; until: string }
  | { kind: "pick_one" }
  | { kind: "invalid" }
  | { kind: "limited" }
  | { kind: "removed" }
  | { kind: "gone" }
  | { kind: "failed" };
export const ASK_IDLE: AskState = { kind: "idle" };
export const LINK_ROW_IDLE: LinkRowState = { kind: "idle" };
export const FRIEND_LINK_IDLE: FriendLinkState = { kind: "idle" };
