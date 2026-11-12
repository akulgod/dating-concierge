// Participant tokens (CLAUDE.md "Roles"): the raw token lives only in the
// participant's httpOnly cookie; the database stores only its SHA-256 hex hash.
import { createHash } from "node:crypto";

/** 32 random bytes, base64url (43 chars). */
export function generateToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Buffer.from(bytes).toString("base64url");
}

/** SHA-256 hex, matching participants.token_hash's check constraint. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Cookie values we accept before hashing: what generateToken produces. */
export function isWellFormedToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}
