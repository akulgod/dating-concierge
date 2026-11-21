import "server-only";
import { logEvent } from "@/lib/core/log-event";
import { photoSrc, toPlaceView, type PlaceView, type PoolCardRef } from "@/lib/core/place-view";
import { getPlaceDetailsWithEnv, sealPhotoRefWithEnv } from "@/lib/places/server";

// Fresh Place Details per card, never stored or cached (R29). A failed card is an
// "unavailable" view plus one fixed log event; nothing about the place or error is logged (R33).
export async function loadPlaceViews(i: {
  code: string;
  sessionId: string;
  cards: readonly PoolCardRef[];
  photo: "card" | "row" | "none";
}): Promise<PlaceView[]> {
  return Promise.all(
    i.cards.map(async (card) => {
      const d = await getPlaceDetailsWithEnv(card.placeId);
      const view = toPlaceView(card, d.ok ? d.value : null, {
        photo: i.photo,
        photoUrl: (size, ref) => {
          const t = sealPhotoRefWithEnv({ sessionId: i.sessionId, cardId: card.id, size, ref });
          return t === null ? null : photoSrc(i.code, card.id, t);
        },
      });
      if (view.status === "unavailable") logEvent("places_details_failed");
      return view;
    }),
  );
}
