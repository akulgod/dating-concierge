import { describe, expect, it } from "vitest";
import { NUDGE_DONE_MESSAGE, NUDGE_RESULTS_MESSAGE, nudgeText } from "./nudge";

const url = "https://x.test/s/abcDEF1234";

describe("nudge", () => {
  it("AT30: done message and link", () => {
    expect(nudgeText(NUDGE_DONE_MESSAGE, url)).toBe("I'm done, your turn: https://x.test/s/abcDEF1234");
  });

  it("AT30: results message", () => {
    expect(nudgeText(NUDGE_RESULTS_MESSAGE, url)).toBe("Our results are in: " + url);
  });

  it("AT30: the message is a constant", async () => {
    expect(nudgeText.length).toBe(2);
    expect(Object.keys(await import("./nudge")).sort()).toEqual([
      "NUDGE_DONE_MESSAGE",
      "NUDGE_PICKED_MESSAGE",
      "NUDGE_RESULTS_MESSAGE",
      "nudgeText",
    ]);
  });
});
