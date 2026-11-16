import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import type { PhotoSize } from "@/lib/core/places";

// Sealed photo tokens (plan P15). Photo names and avatar URLs can't be stored (R29)
// and must never appear in HTML (R26), so the page hands each one to the photo
// endpoint inside an AES-256-GCM token bound to the session, card and size.
// No server-only: the key is injected (server.ts derives it from the Google key).
// Never throws and never logs: a ref must not reach an error message (R33).

export type PhotoTokenPayload = { sessionId: string; cardId: string; size: PhotoSize; ref: string };
export const PHOTO_TOKEN_MAX = 2048;

const IV_BYTES = 12;
const TAG_BYTES = 16;
const TOKEN_RE = /^[A-Za-z0-9_-]+$/;

const SealedSchema = z.strictObject({
  s: z.uuid(),
  c: z.uuid(),
  z: z.enum(["card", "row", "avatar"]),
  r: z.string().min(1).max(1100), // photo name ≤ 1000 or avatar URL ≤ 500 (T01b)
});

export function photoTokenKey(apiKey: string): Buffer {
  return createHash("sha256").update("real-places photo token v1\0" + apiKey).digest();
}

function sealRaw(key: Buffer, plaintext: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return Buffer.concat([iv, ct, cipher.getAuthTag()]).toString("base64url");
}

export function sealPhotoToken(key: Buffer, p: PhotoTokenPayload): string {
  return sealRaw(key, JSON.stringify({ s: p.sessionId, c: p.cardId, z: p.size, r: p.ref }));
}

export function openPhotoToken(key: Buffer, token: string): PhotoTokenPayload | null {
  try {
    if (typeof token !== "string" || token.length > PHOTO_TOKEN_MAX || !TOKEN_RE.test(token)) return null;
    const raw = Buffer.from(token, "base64url");
    if (raw.length < IV_BYTES + TAG_BYTES + 1) return null;
    const iv = raw.subarray(0, IV_BYTES);
    const tag = raw.subarray(raw.length - TAG_BYTES);
    const ct = raw.subarray(IV_BYTES, raw.length - TAG_BYTES);
    const decipher = createDecipheriv("aes-256-gcm", key, iv, { authTagLength: TAG_BYTES });
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
    const parsed = SealedSchema.safeParse(JSON.parse(plaintext));
    if (!parsed.success) return null;
    const { s, c, z: size, r } = parsed.data;
    return { sessionId: s, cardId: c, size, ref: r };
  } catch {
    return null;
  }
}
