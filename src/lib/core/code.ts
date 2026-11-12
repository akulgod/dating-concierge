// Share codes for session links (/s/<code>). Spec R3: at least 10 chars from
// [A-Za-z0-9], unguessable. 12 chars of base62 is ~71 bits of randomness.

export const CODE_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
export const CODE_LENGTH = 12;

// Largest multiple of 62 that fits in a byte (62 * 4 = 248). Bytes at or above
// it are discarded so every character is equally likely (no modulo bias).
const UNBIASED_LIMIT = 256 - (256 % CODE_ALPHABET.length);

export function generateCode(length: number = CODE_LENGTH): string {
  let code = "";
  // Small fixed buffer: getRandomValues rejects requests over 64 KiB.
  const bytes = new Uint8Array(64);
  while (code.length < length) {
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte >= UNBIASED_LIMIT) continue;
      code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
      if (code.length === length) break;
    }
  }
  return code;
}

// Cheap shape check before touching the database with a code from a URL.
export function isValidCode(code: string): boolean {
  return /^[A-Za-z0-9]{10,64}$/.test(code);
}
