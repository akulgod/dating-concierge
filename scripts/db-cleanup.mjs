// Deletes sessions that expired more than a day ago (cascades to participants, picks and swipes)
// and llm-call-log rows older than 30 days (llm-call-log R11).
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set (see .env.example).");
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const cutoffIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
let failed = false;

const { data, error } = await db.from("sessions").delete().lt("expires_at", cutoffIso).select("id");
if (error) {
  console.error(`Cleanup failed: ${error.message}`);
  failed = true;
} else {
  console.log(`Deleted ${data.length} expired session(s).`);
}

// Always runs, so a missing function never stops the session retention above.
const { data: purged, error: purgeError } = await db.rpc("purge_old_llm_calls");
if (purgeError) {
  console.error(`LLM call log purge failed: ${purgeError.message}`);
  failed = true;
} else {
  console.log(`Deleted ${purged} LLM call log row(s) older than 30 days.`);
}

if (failed) process.exit(1);
