// Deletes sessions that expired more than a day ago (cascades to participants and swipes).
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set (see .env.example).");
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const cutoffIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
const { data, error } = await db.from("sessions").delete().lt("expires_at", cutoffIso).select("id");
if (error) {
  console.error(`Cleanup failed: ${error.message}`);
  process.exit(1);
}
console.log(`Deleted ${data.length} expired session(s).`);
