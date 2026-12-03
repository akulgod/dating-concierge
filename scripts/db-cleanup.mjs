// In order: erases stored free text and place queries of expired sessions, erases area bounds
// older than 29 days, deletes sessions that expired more than a day ago (cascades to participants,
// picks, pool cards and swipes) and purges llm-call-log rows older than 30 days,
// then purges password-attempt rows older than 15 minutes and expired plan hand-off codes and taps,
// then expired friend links and their hour-old tap rows. It never touches `auth`.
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

// The two erase steps always run, so a missing function never stops the session retention below.
const { data: erasedTexts, error: textsError } = await db.rpc("erase_expired_pick_texts");
if (textsError) {
  console.error(`Free-text erase failed: ${textsError.message}`);
  failed = true;
} else {
  console.log(`Erased stored free text from ${erasedTexts} pick(s) of expired sessions.`);
}

const { data: erasedBounds, error: boundsError } = await db.rpc("erase_old_area_bounds");
if (boundsError) {
  console.error(`Area bounds erase failed: ${boundsError.message}`);
  failed = true;
} else {
  console.log(`Erased area bounds older than 29 days from ${erasedBounds} session(s).`);
}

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

const { data: attemptsPurged, error: attemptsError } = await db.rpc("purge_old_password_attempts");
if (attemptsError) {
  console.error(`Password-attempt purge failed: ${attemptsError.message}`);
  failed = true;
} else {
  console.log(`Deleted ${attemptsPurged} password-attempt row(s) older than 15 minutes.`);
}

const { data: handoffsPurged, error: handoffsError } = await db.rpc("purge_plan_handoffs");
if (handoffsError) {
  console.error(`Plan hand-off purge failed: ${handoffsError.message}`);
  failed = true;
} else {
  console.log(`Deleted ${handoffsPurged} expired plan hand-off row(s).`);
}

const { data: linksPurged, error: linksError } = await db.rpc("purge_profile_links");
if (linksError) {
  console.error(`Friend link purge failed: ${linksError.message}`);
  failed = true;
} else {
  console.log(`Deleted ${linksPurged} expired friend link and hour-old link tap row(s).`);
}

if (failed) process.exit(1);
