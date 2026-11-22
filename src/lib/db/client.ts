import "server-only";
import { createHash } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

// Server-only Supabase client using the secret key (bypasses RLS, which denies
// everything else). Never import this from a Client Component.
let client: SupabaseClient<Database> | null = null;
const MISSING = "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set (see .env.example)";

export function db(): SupabaseClient<Database> {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error(MISSING);
  }
  client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}

// A server-side secret derived from the secret key, one per label, so this file stays the
// only reader of SUPABASE_SECRET_KEY (accounts P7).
export function derivedSecret(label: string): Buffer {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error(MISSING);
  return createHash("sha256").update(label + "\0" + key).digest();
}
