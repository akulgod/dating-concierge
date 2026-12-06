import { isValidCode } from "@/lib/core/code";
import type { LogEvent } from "@/lib/core/log-event";
import type { PlacesChipId } from "@/lib/core/places";
import {
  parseFriendPicks,
  type FriendLinkState,
} from "@/lib/core/profile-links";

type Saved =
  | { outcome: "saved"; until: string }
  | { outcome: "limited" }
  | { outcome: "gone" };

/** Every dead link, malformed or not, gives the same answer. */
export async function loadFriendLink(
  deps: {
    hash(code: string): string;
    check(hash: string): Promise<boolean>;
    log(e: LogEvent): void;
  },
  code: unknown,
): Promise<{ kind: "open" } | { kind: "gone" } | { kind: "failed" }> {
  if (typeof code !== "string" || !isValidCode(code)) return { kind: "gone" };
  try {
    return (await deps.check(deps.hash(code)))
      ? { kind: "open" }
      : { kind: "gone" };
  } catch {
    deps.log("profile_link_load_failed");
    return { kind: "failed" };
  }
}

/** Saves or removes a friend's picks by link code. Never logs the code, picks or error. */
export async function handleFriendLink(
  deps: {
    hash(code: string): string;
    save(hash: string, interests: readonly PlacesChipId[]): Promise<Saved>;
    remove(hash: string): Promise<"removed" | "gone">;
    log(e: LogEvent): void;
  },
  input: { op: unknown; code: unknown; interests: unknown[] },
): Promise<FriendLinkState> {
  if (input.op === "save") {
    const picks = parseFriendPicks(input.interests);
    if (picks === "missing") return { kind: "pick_one" };
    if (picks === null) return { kind: "invalid" };
    if (typeof input.code !== "string" || !isValidCode(input.code))
      return { kind: "gone" };
    try {
      const r = await deps.save(deps.hash(input.code), picks);
      if (r.outcome === "saved") return { kind: "saved", until: r.until };
      if (r.outcome === "limited") return { kind: "limited" };
      return { kind: "gone" };
    } catch {
      deps.log("profile_link_save_failed");
      return { kind: "failed" };
    }
  }
  if (input.op === "remove") {
    if (typeof input.code !== "string" || !isValidCode(input.code))
      return { kind: "gone" };
    try {
      return (await deps.remove(deps.hash(input.code))) === "removed"
        ? { kind: "removed" }
        : { kind: "gone" };
    } catch {
      deps.log("profile_link_save_failed");
      return { kind: "failed" };
    }
  }
  return { kind: "failed" };
}
