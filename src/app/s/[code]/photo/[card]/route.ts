import { z } from "zod";
import { isValidCode } from "@/lib/core/code";
import { logEvent } from "@/lib/core/log-event";
import { canServePhoto } from "@/lib/core/photo-access";
import { PHOTO_WIDTH } from "@/lib/core/places";
import { loadPhotoGate } from "@/lib/photo-gate";
import { fetchAvatarWithEnv, fetchPhotoMediaWithEnv, openPhotoRefWithEnv } from "@/lib/places/server";

// Photo and avatar endpoint (R27, R35). Lives under /s/<code> so the participant
// cookie (path /s/<code>) is sent. Every rejection is an empty 404 with no Google
// call; nothing about the token, ref or error is logged (R33).

const HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
} as const;

const notFound = () => new Response(null, { status: 404, headers: HEADERS });

export async function GET(request: Request, ctx: RouteContext<"/s/[code]/photo/[card]">): Promise<Response> {
  try {
    const { code, card } = await ctx.params;
    const t = new URL(request.url).searchParams.get("t");
    if (!isValidCode(code) || !z.uuid().safeParse(card).success || !t) return notFound();

    const token = openPhotoRefWithEnv(t);
    const gate = await loadPhotoGate(code, card, token);
    if (!gate || !token || !canServePhoto({ ...gate, now: new Date() })) return notFound();

    // Only past the gate may Google be called.
    const r = token.size === "avatar"
      ? await fetchAvatarWithEnv(token.ref, PHOTO_WIDTH.avatar)
      : await fetchPhotoMediaWithEnv(token.ref, PHOTO_WIDTH[token.size]);
    if (!r.ok) {
      logEvent("places_photo_failed");
      return new Response(null, { status: 502, headers: HEADERS });
    }
    return new Response(r.body, { status: 200, headers: { ...HEADERS, "Content-Type": r.contentType } });
  } catch {
    return notFound();
  }
}
