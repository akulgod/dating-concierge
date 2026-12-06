"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PrimaryLink, SecondaryButton } from "./ui";

const subscribe = () => () => {};

export function ShareControls({
  code,
  showStart = true,
  startLabel = "Start swiping",
  path,
  shareText,
}: {
  code: string;
  showStart?: boolean;
  startLabel?: string;
  path?: string;
  shareText?: string;
}) {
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

  const url = origin === null ? null : `${origin}${path ?? `/s/${code}`}`;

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
      await navigator.share({ title: "Swipe it out", text: shareText ?? "Help me decide what we should do", url });
    } catch (err) {
      // AbortError: the user closed the share sheet.
      if (!(err instanceof DOMException && err.name === "AbortError")) console.error(err);
    }
  }

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <p
        data-testid="share-link"
        className="min-h-12 w-full select-all break-all rounded-md bg-surface-sunken px-4 py-3 text-body-sm text-ink"
      >
        {url ?? " "}
      </p>
      <SecondaryButton onClick={copy} disabled={!url}>
        {status === "copied" ? "Copied!" : "Copy link"}
      </SecondaryButton>
      {status === "failed" && (
        <p role="status" className="text-body-sm text-danger">
          Couldn&apos;t copy; select the link instead.
        </p>
      )}
      {canShare && <SecondaryButton onClick={share}>Share</SecondaryButton>}
      {showStart && <PrimaryLink href={`/s/${code}?swipe=1`}>{startLabel}</PrimaryLink>}
    </div>
  );
}
