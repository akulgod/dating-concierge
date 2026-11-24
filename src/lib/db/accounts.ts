import "server-only";
import { db, derivedSecret } from "./client";

// Account data access with the secret key. Errors become booleans or a fixed message, so no
// Supabase error text (which can quote ids) leaves this file (accounts R36).

// Hard delete: GoTrue removes the user and their identities and sessions.
export async function deleteAuthUser(id: string): Promise<boolean> {
  try {
    return !(await db().auth.admin.deleteUser(id)).error;
  } catch {
    return false;
  }
}

// The attempt id, or null when the email's limit is reached. Throws on storage errors (fail closed).
export async function beginPasswordAttempt(key: string): Promise<number | null> {
  const { data, error } = await db().rpc("begin_password_attempt", { p_key: key });
  if (error) throw new Error("password_attempts");
  return data === null ? null : Number(data);
}

export async function forgetPasswordAttempt(id: number): Promise<void> {
  const { error } = await db().rpc("forget_password_attempt", { p_id: id });
  if (error) throw new Error("password_attempts");
}

export function passwordAttemptSecret(): Uint8Array {
  return derivedSecret("accounts password-attempt key v1");
}

// my-interests: the holder's selected ids. Errors become one fixed message (R22): no ids or Supabase text.
export async function readAccountInterests(userId: string): Promise<unknown> {
  const { data, error } = await db().from("account_interests").select("interests").eq("user_id", userId).maybeSingle();
  if (error) throw new Error("account_interests");
  return data?.interests ?? null;
}

export async function writeAccountInterests(userId: string, ids: readonly string[]): Promise<void> {
  const { error } = await db().rpc("set_account_interests", { p_user: userId, p_interests: [...ids] });
  if (error) throw new Error("account_interests");
}
