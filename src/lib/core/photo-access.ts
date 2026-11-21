import type { PhotoTokenPayload } from "@/lib/places/photo-token";
import { isAvatarUrl } from "./place-view";
import { PHOTO_NAME_RE } from "./places";

// The photo endpoint's gate (R27, R35): a participant of a live session whose pool
// is built, a card in that pool, and a ref that is a photo of that card's place or
// an avatar on Google's image host. Anything else is "not found", with no Google call.

export type PhotoGate = {
  now: Date;
  expiresAt: Date;
  poolStatus: string | null;
  isParticipant: boolean;
  sessionId: string;
  cardId: string;
  card: { placeId: string } | null;
  token: PhotoTokenPayload | null;
};

const MAX_PHOTO_NAME = 1000; // T01b

export function canServePhoto(g: PhotoGate): boolean {
  if (!(g.now < g.expiresAt) || g.poolStatus !== "built" || !g.isParticipant) return false;
  if (g.card === null || g.token === null) return false;
  if (g.token.sessionId !== g.sessionId || g.token.cardId !== g.cardId) return false;
  const ref = g.token.ref;
  if (g.token.size === "avatar") return isAvatarUrl(ref);
  return ref.length <= MAX_PHOTO_NAME && PHOTO_NAME_RE.test(ref) && ref.startsWith(`places/${g.card.placeId}/photos/`);
}
