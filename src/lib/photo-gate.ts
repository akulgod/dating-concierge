import "server-only";
import type { PhotoGate } from "@/lib/core/photo-access";
import { getPhotoSession, getPoolCardPlace, isSessionParticipant } from "@/lib/db/photo";
import { readCallerTokenHash } from "@/lib/participant";
import type { PhotoTokenPayload } from "@/lib/places/photo-token";

/** State for canServePhoto. No pool read for non-participants or without a token. */
export async function loadPhotoGate(
  code: string,
  cardId: string,
  token: PhotoTokenPayload | null,
): Promise<Omit<PhotoGate, "now"> | null> {
  const session = await getPhotoSession(code);
  if (!session) return null;
  const isParticipant = await isSessionParticipant(session.id, await readCallerTokenHash(session.id));
  const card = isParticipant && token ? await getPoolCardPlace(session.id, cardId) : null;
  return {
    expiresAt: session.expiresAt,
    poolStatus: session.poolStatus,
    isParticipant,
    sessionId: session.id,
    cardId,
    card,
    token,
  };
}
