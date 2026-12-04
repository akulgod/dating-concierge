import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Session links are per-person (resolveView). Next already sends no-store for
  // this request-time route; this makes it explicit so a default change can't
  // let a shared cache store someone's view. `same-origin`: no referrer
  // leaves for another site, so a Google link never receives the session link
  // (R28). Not `no-referrer`: that makes browsers send `Origin: null` on a
  // pre-hydration form POST, and Next rejects that Server Action.
  async headers() {
    return [
      {
        source: "/s/:code",
        headers: [
          { key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
      // The photo endpoint and anything else under a session link (R27, R28).
      {
        source: "/s/:code/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
      // Friend links are capability URLs too: never cached or indexed.
      {
        source: "/f/:code",
        headers: [
          { key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/f/:code/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      // The account page, Google routes and anything under them (accounts R27). `same-origin`,
      // not `no-referrer`, for the same pre-hydration Server Action reason as `/s/:code`.
      {
        source: "/account",
        headers: [
          { key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
      {
        source: "/account/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
