import "server-only";
import { db } from "./client";

const fail = () => new Error("profile_links");

/** True while the link is live. */
export async function checkProfileLink(hash: string): Promise<boolean> {
  const { data, error } = await db().rpc("check_profile_link", {
    p_code_hash: hash,
  });
  if (error || typeof data !== "boolean") throw fail();
  return data;
}

export type SaveLinkResult =
  | { outcome: "saved"; until: string }
  | { outcome: "limited" }
  | { outcome: "gone" };

/** Replaces the picks behind a link; "limited" once the link's hourly taps are used. */
export async function saveProfileLink(
  hash: string,
  interests: readonly string[],
): Promise<SaveLinkResult> {
  const { data, error } = await db().rpc("save_profile_link", {
    p_code_hash: hash,
    p_interests: [...interests],
  });
  if (error || !Array.isArray(data) || data.length !== 1) throw fail();
  const row = data[0] as { outcome?: unknown; valid_until?: unknown } | null;
  if (!row) throw fail();
  if (row.outcome === "saved" && typeof row.valid_until === "string") {
    return { outcome: "saved", until: row.valid_until };
  }
  if (row.outcome === "limited") return { outcome: "limited" };
  if (row.outcome === "gone") return { outcome: "gone" };
  throw fail();
}

/** Deletes the friend's profile and its link. Never rate-limited. */
export async function removeProfileLink(
  hash: string,
): Promise<"removed" | "gone"> {
  const { data, error } = await db().rpc("remove_profile_link", {
    p_code_hash: hash,
  });
  if (error || (data !== "removed" && data !== "gone")) throw fail();
  return data;
}
