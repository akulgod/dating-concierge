import "server-only";
import type { ProfileKind } from "@/lib/core/profiles";
import { db } from "./client";

// Account profile access with the secret key. Every failure becomes one fixed message, so no
// Supabase error text (which can quote names) leaves this file.

export async function listProfiles(userId: string): Promise<unknown[]> {
  const { data, error } = await db()
    .from("account_profiles")
    .select("id, kind, name, interests")
    .eq("user_id", userId);
  if (error) throw new Error("account_profiles");
  return data;
}

export async function createProfile(
  userId: string,
  p: { kind: ProfileKind; name: string; key: string; interests: readonly string[] },
): Promise<"created" | "limit" | "duplicate"> {
  const { data, error } = await db().rpc("create_account_profile", {
    p_user: userId,
    p_kind: p.kind,
    p_name: p.name,
    p_name_key: p.key,
    p_interests: [...p.interests],
  });
  if (error || (data !== "created" && data !== "limit" && data !== "duplicate")) throw new Error("account_profiles");
  return data;
}

export async function updateProfile(
  userId: string,
  id: string,
  p: { name: string; key: string; interests: readonly string[] },
): Promise<"updated" | "not_found" | "duplicate"> {
  const { data, error } = await db().rpc("update_account_profile", {
    p_user: userId,
    p_id: id,
    p_name: p.name,
    p_name_key: p.key,
    p_interests: [...p.interests],
  });
  if (error || (data !== "updated" && data !== "not_found" && data !== "duplicate")) throw new Error("account_profiles");
  return data;
}

export async function deleteProfile(userId: string, id: string): Promise<boolean> {
  const { data, error } = await db().from("account_profiles").delete().eq("id", id).eq("user_id", userId).select("id");
  if (error) throw new Error("account_profiles");
  return data.length === 1;
}
