import { z } from "zod";
import { isValidCode } from "@/lib/core/code";
import { getPoolCards } from "@/lib/db/pool";
import { loadPlaceViews } from "@/lib/place-view-loader";
import { loadSessionView } from "@/lib/session-view";

// One pool card's fresh view as JSON (R35). A Route Handler, not a Server Action, so a
// slow details fetch never queues behind recordSwipe replies. Every rejection is an
// empty 404 and happens before any Google call; nothing is logged or stored.

const HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
} as const;

const notFound = () => new Response(null, { status: 404, headers: HEADERS });

export async function GET(_req: Request, ctx: RouteContext<"/s/[code]/card/[card]">): Promise<Response> {
  try {
    const { code, card } = await ctx.params;
    if (!isValidCode(code) || !z.uuid().safeParse(card).success) return notFound();

    const state = await loadSessionView(code, { skipShare: true });
    if (state.view !== "swipe" || !state.pool || !state.remaining.includes(card)) return notFound();

    const [ref] = await getPoolCards(state.session.id, [card]);
    if (!ref) return notFound();

    const [view] = await loadPlaceViews({ code, sessionId: state.session.id, cards: [ref], photo: "card" });
    return new Response(JSON.stringify(view), {
      status: 200,
      headers: { ...HEADERS, "Content-Type": "application/json" },
    });
  } catch {
    return notFound();
  }
}
