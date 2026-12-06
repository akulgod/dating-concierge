import "server-only";
import { db } from "./client";

// Shared-link access with the secret key. Every failure becomes one fixed message, so no
// Supabase error text (which can quote names or codes) leaves this file.

export async function askFriend(
  userId: string,
  p: { name: string; key: string; hash: string },
): Promise<"created" | "limit" | "waiting_limit" | "duplicate"> {
  const { data, error } = await db().rpc("create_profile_ask", {
    p_user: userId,
    p_name: p.name,
    p_name_key: p.key,
    p_code_hash: p.hash,
  });
  if (error || (data !== "created" && data !== "limit" && data !== "waiting_limit" && data !== "duplicate")) {
    throw new Error("profile_links");
  }
  return data;
}

export async function renewLink(userId: string, id: string, hash: string): Promise<"renewed" | "not_found"> {
  const { data, error } = await db().rpc("renew_profile_link", { p_user: userId, p_id: id, p_code_hash: hash });
  if (error || (data !== "renewed" && data !== "not_found")) throw new Error("profile_links");
  return data;
}

export async function stopLink(userId: string, id: string): Promise<"stopped" | "not_found"> {
  const { data, error } = await db().rpc("stop_profile_link", { p_user: userId, p_id: id });
  if (error || (data !== "stopped" && data !== "not_found")) throw new Error("profile_links");
  return data;
}

export async function renameLinkProfile(
  userId: string,
  id: string,
  p: { name: string; key: string },
): Promise<"renamed" | "not_found" | "duplicate"> {
  const { data, error } = await db().rpc("rename_account_profile", {
    p_user: userId,
    p_id: id,
    p_name: p.name,
    p_name_key: p.key,
  });
  if (error || (data !== "renamed" && data !== "not_found" && data !== "duplicate")) throw new Error("profile_links");
  return data;
}
