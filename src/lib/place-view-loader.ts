import "server-only";
import { logEvent } from "@/lib/core/log-event";
import type { PlaceHours } from "@/lib/core/opening-hours";
import { photoSrc, toPlaceView, type PlaceView, type PoolCardRef } from "@/lib/core/place-view";
import { getPlaceDetailsWithEnv, sealPhotoRefWithEnv } from "@/lib/places/server";

// Fresh Place Details per card, never stored or cached (R29). A failed card is an
// "unavailable" view plus one fixed log event; nothing about the place or error is logged (R33).
// Hours (when asked) come back beside the view, never inside it.
export async function loadPlaceDetailsViews(i: {
  code: string;
  sessionId: string;
  cards: readonly PoolCardRef[];
  photo: "card" | "row" | "none";
  hours: boolean;
}): Promise<{ view: PlaceView; hours: PlaceHours | null }[]> {
  return Promise.all(
    i.cards.map(async (card) => {
      const d = await getPlaceDetailsWithEnv(card.placeId, { hours: i.hours });
      const view = toPlaceView(card, d.ok ? d.value : null, {
        photo: i.photo,
        photoUrl: (size, ref) => {
          const t = sealPhotoRefWithEnv({ sessionId: i.sessionId, cardId: card.id, size, ref });
          return t === null ? null : photoSrc(i.code, card.id, t);
        },
      });
      if (view.status === "unavailable") logEvent("places_details_failed");
      const hours = d.ok ? d.value.hours ?? null : null;
      return { view, hours };
    }),
  );
}

export async function loadPlaceViews(i: {
  code: string;
  sessionId: string;
  cards: readonly PoolCardRef[];
  photo: "card" | "row" | "none";
}): Promise<PlaceView[]> {
  return (await loadPlaceDetailsViews({ ...i, hours: false })).map((x) => x.view);
}
