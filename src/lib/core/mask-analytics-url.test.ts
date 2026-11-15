import { describe, expect, it } from "vitest";
import { maskAnalyticsUrl } from "./mask-analytics-url";

describe("maskAnalyticsUrl", () => {
  it("masks the session code in a full url", () => {
    expect(maskAnalyticsUrl("https://x.app/s/AbC123xyz")).toBe("https://x.app/s/[code]");
  });
  it("masks it with a query string or hash", () => {
    expect(maskAnalyticsUrl("https://x.app/s/AbC123?a=1#h")).toBe("https://x.app/s/[code]?a=1#h");
  });
  it("masks a bare path", () => {
    expect(maskAnalyticsUrl("/s/AbC123")).toBe("/s/[code]");
  });
  it("leaves other urls alone", () => {
    expect(maskAnalyticsUrl("https://x.app/")).toBe("https://x.app/");
  });
});
