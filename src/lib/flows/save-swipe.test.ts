import { describe, expect, it, vi } from "vitest";
import { EMPTY_MATCH_QUEUE, addMatch, currentMatch } from "../core/match-queue";
import { saveWithRetry } from "./save-swipe";

const M = { ok: true, finished: false, match: true } as const;
const R = { ok: false, reason: "not_allowed" } as const;
const BACKOFF = [500, 1000, 2000];

describe("saveWithRetry", () => {
  it("returns the first result", async () => {
    const send = vi.fn(async () => M);
    const sleep = vi.fn(async () => {});
    expect(await saveWithRetry(send, { backoffMs: BACKOFF, sleep })).toBe(M);
    expect(send).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("AT14: reply lost then retry succeeds -> one pop-up", async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error("net")).mockResolvedValueOnce(M);
    const sleep = vi.fn(async () => {});
    const onError = vi.fn();
    const result = await saveWithRetry(send, { backoffMs: BACKOFF, sleep, onError });
    expect(result).toBe(M);
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(500);
    expect(onError).toHaveBeenCalledTimes(1);
    const q = addMatch(EMPTY_MATCH_QUEUE, "a", result!);
    expect(currentMatch(q)).toBe("a");
    expect(addMatch(q, "a", result!).queue).toHaveLength(1);
  });

  it("gives up after 4 attempts", async () => {
    const send = vi.fn().mockRejectedValue(new Error("net"));
    const sleep = vi.fn(async () => {});
    expect(await saveWithRetry(send, { backoffMs: BACKOFF, sleep })).toBeNull();
    expect(send).toHaveBeenCalledTimes(4);
    expect(sleep.mock.calls.map((c) => (c as unknown[])[0])).toEqual([500, 1000, 2000]);
  });

  it("AT17 (client side): save failure -> no pop-up", async () => {
    const send = vi.fn().mockRejectedValue(new Error("net"));
    const result = await saveWithRetry(send, { backoffMs: BACKOFF, sleep: async () => {} });
    expect(result).toBeNull();
  });

  it("returns ok:false results as-is", async () => {
    const send = vi.fn(async () => R);
    expect(await saveWithRetry(send, { backoffMs: BACKOFF, sleep: async () => {} })).toBe(R);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
