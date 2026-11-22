// Session links are capability URLs: the code in /s/<code> is the only secret.
// Analytics events must never carry it, so rewrite the path before they leave the browser.
// With accounts, any query or fragment is dropped too (a misrouted `?code=` or `#error=` from a
// sign-in redirect).
export function maskAnalyticsUrl(url: string): string {
  const masked = url.replace(/\/s\/[^/?#]+/g, "/s/[code]");
  return masked.split(/[?#]/, 1)[0];
}
