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
