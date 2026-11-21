import { AREA_TEXT_HEADER } from "@/lib/core/area-suggest";
import { logEvent } from "@/lib/core/log-event";
import { handleAreaSuggest } from "@/lib/flows/area-suggest";
import { autocompleteAreasWithEnv } from "@/lib/places/server";

// Area suggestions as JSON. The typed text arrives in a header, never the URL, so it
// stays out of access logs. No cookie, no session, no storage; always 200.

const HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Type": "application/json",
} as const;

export async function GET(req: Request): Promise<Response> {
  try {
    const header = req.headers.get(AREA_TEXT_HEADER);
    const reply = await handleAreaSuggest({ autocomplete: autocompleteAreasWithEnv, log: logEvent }, header);
    return new Response(JSON.stringify(reply), { status: 200, headers: HEADERS });
  } catch {
    return new Response(JSON.stringify({ suggestions: [] }), { status: 200, headers: HEADERS });
  }
}
