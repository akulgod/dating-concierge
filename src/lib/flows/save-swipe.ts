import type { SwipeResult } from "../core/swipe-input";

/** The deck's retry loop: up to backoffMs.length + 1 attempts, sleeping backoffMs[i] after failed attempt i (none after the last). null when every attempt throws. */
export async function saveWithRetry(
  send: () => Promise<SwipeResult>,
  opts: {
    backoffMs: readonly number[];
    sleep: (ms: number) => Promise<void>;
    onError?: (err: unknown) => void;
  },
): Promise<SwipeResult | null> {
  for (let i = 0; i <= opts.backoffMs.length; i++) {
    try {
      return await send();
    } catch (err) {
      opts.onError?.(err);
      if (i < opts.backoffMs.length) await opts.sleep(opts.backoffMs[i]);
    }
  }
  return null;
}
