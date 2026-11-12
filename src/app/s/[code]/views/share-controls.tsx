"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PrimaryLink } from "./ui";

const subscribe = () => () => {};
const secondary =
  "w-full rounded-full border-2 border-foreground/15 px-8 py-3 font-semibold transition active:scale-95";

export function ShareControls({ code, showStart = true }: { code: string; showStart?: boolean }) {
  // Browser-only values, read after hydration so server and client HTML match.
  const origin = useSyncExternalStore(subscribe, () => window.location.origin, () => null);
  const canShare = useSyncExternalStore(
    subscribe,
    () => typeof navigator.share === "function",
    () => false,
  );
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const url = origin === null ? null : `${origin}/s/${code}`;

  async function copy() {
    if (!url) return;
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
      timer.current = setTimeout(() => setStatus("idle"), 2000);
    } catch {
      setStatus("failed");
    }
  }

  async function share() {
    if (!url) return;
    try {
      await navigator.share({ title: "Swipe it out", text: "Help me decide what we should do", url });
    } catch (err) {
      // AbortError: the user closed the share sheet.
      if (!(err instanceof DOMException && err.name === "AbortError")) console.error(err);
    }
  }

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <p
        data-testid="share-link"
        className="min-h-12 w-full select-all break-all rounded-2xl bg-foreground/5 px-4 py-3 text-sm"
      >
        {url ?? " "}
      </p>
      <button type="button" onClick={copy} disabled={!url} className={secondary}>
        {status === "copied" ? "Copied!" : "Copy link"}
      </button>
      {status === "failed" && (
        <p role="status" className="text-sm text-foreground/70">
          Couldn&apos;t copy; select the link instead.
        </p>
      )}
      {canShare && (
        <button type="button" onClick={share} className={secondary}>
          Share
        </button>
      )}
      {showStart && <PrimaryLink href={`/s/${code}?swipe=1`}>Start swiping</PrimaryLink>}
    </div>
  );
}
