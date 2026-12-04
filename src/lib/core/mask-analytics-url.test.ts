import { describe, expect, it } from "vitest";
import { maskAnalyticsUrl } from "./mask-analytics-url";

describe("maskAnalyticsUrl", () => {
  it("masks the session code in a full url", () => {
    expect(maskAnalyticsUrl("https://x.app/s/AbC123xyz")).toBe("https://x.app/s/[code]");
  });
  it("masks it and drops a query string or hash", () => {
    expect(maskAnalyticsUrl("https://x.app/s/AbC123?a=1#h")).toBe("https://x.app/s/[code]");
  });
  it("masks a bare path", () => {
    expect(maskAnalyticsUrl("/s/AbC123")).toBe("/s/[code]");
  });
  it("leaves other urls alone", () => {
    expect(maskAnalyticsUrl("https://x.app/")).toBe("https://x.app/");
  });
  it("drops the query", () => {
    expect(maskAnalyticsUrl("https://x.app/?code=abc123")).toBe("https://x.app/");
  });
  it("drops a fragment", () => {
    expect(maskAnalyticsUrl("https://x.app/account#error=access_denied")).toBe("https://x.app/account");
  });
  it("masks and drops", () => {
    expect(maskAnalyticsUrl("https://x.app/s/AbCdEf12?swipe=1")).toBe("https://x.app/s/[code]");
  });
  it("plain paths unchanged", () => {
    expect(maskAnalyticsUrl("https://x.app/account")).toBe("https://x.app/account");
  });
  it("AT23 masks a friend link", () => {
    expect(maskAnalyticsUrl("https://x.app/f/AbC123xyz789")).toBe("https://x.app/f/[code]");
    expect(maskAnalyticsUrl("/f/AbC123xyz789?x=1#y")).toBe("/f/[code]");
    expect(maskAnalyticsUrl("https://x.app/s/Ab12/f/Cd34")).toBe("https://x.app/s/[code]/f/[code]");
  });
});
