import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Session links are per-person (resolveView). Next already sends no-store for
  // this request-time route; this makes it explicit so a default change can't
  // let a shared cache store someone's view. No referrer, so a Google link never
  // receives the session link (R28).
  async headers() {
    return [
      {
        source: "/s/:code",
        headers: [
          { key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      // The photo endpoint and anything else under a session link (R27, R28).
      {
        source: "/s/:code/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" },
          { key: "Referrer-Policy", value: "no-referrer" },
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
