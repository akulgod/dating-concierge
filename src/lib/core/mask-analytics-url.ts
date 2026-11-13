// Session links are capability URLs: the code in /s/<code> is the only secret.
// Analytics events must never carry it, so rewrite the path before they leave the browser.
export function maskAnalyticsUrl(url: string): string {
  return url.replace(/\/s\/[^/?#]+/g, "/s/[code]");
}
