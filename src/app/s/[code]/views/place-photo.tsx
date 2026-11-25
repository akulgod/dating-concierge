"use client";

import { useState } from "react";
import { categoryArt } from "./activity-card";

// Row photos that failed in this page load, so a row remounted elsewhere doesn't request them again.
const failedRowSrcs = new Set<string>();

// Our own photo URL, loaded with no referrer; the kind's emoji tile stands in when there is none or it fails.
export function PlacePhoto({
  src,
  emoji,
  art,
  size,
}: {
  src: string | null;
  emoji: string;
  art: string;
  size: "card" | "row";
}) {
  const [failed, setFailed] = useState(() => size === "row" && src !== null && failedRowSrcs.has(src));
  const card = size === "card";
  if (src === null || failed) {
    return (
      <div
        className={`flex items-center justify-center ${categoryArt(art)} ${
          card ? "min-h-30 flex-1" : "size-14 shrink-0 rounded-tile"
        }`}
      >
        <span aria-hidden className={`leading-none ${card ? "text-8xl" : "text-3xl"}`}>
          {emoji}
        </span>
      </div>
    );
  }
  const fail = () => {
    if (size === "row") failedRowSrcs.add(src);
    setFailed(true);
  };
  return (
    // eslint-disable-next-line @next/next/no-img-element -- self-hosted logo / our own gated photo route; next/image would fetch and cache server-side
    <img
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      decoding="async"
      draggable={false}
      // A server-rendered photo can fail before hydration, when no error handler is attached yet.
      ref={
        card
          ? undefined
          : (img) => {
              if (img?.complete && img.naturalWidth === 0) fail();
            }
      }
      onError={fail}
      className={`bg-surface-sunken object-cover ${
        card ? "min-h-30 w-full flex-1" : "size-14 shrink-0 rounded-tile"
      }`}
    />
  );
}
