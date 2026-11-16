// Deterministic randomness for per-session deck selection (no Math.random).
import { createHash } from "node:crypto";

/** Floats in [0, 1) from a string seed: SHA-256 seeds a mulberry32 generator. */
export function seededRandom(seed: string): () => number {
  let a = createHash("sha256").update(seed, "utf8").digest().readUInt32LE(0);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher–Yates shuffle into a new array, drawing from `rng`. */
export function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
