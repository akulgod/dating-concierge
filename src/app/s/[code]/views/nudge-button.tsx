"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { nudgeText } from "@/lib/core/nudge";
import { PrimaryButton, SecondaryButton } from "./ui";

const subscribe = () => () => {};

export function NudgeButton({
  code,
  label,
  message,
  variant,
}: {
  code: string;
  label: string;
  message: string;
  variant: "primary" | "secondary";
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

  const url = origin === null ? null : `${origin}/s/${code}`;

  async function nudge() {
    if (!url) return;
    clearTimeout(timer.current);
    if (canShare) {
      try {
        await navigator.share({ title: "Swipe it out", text: message, url });
        return;
      } catch (err) {
        // AbortError: the user closed the share sheet.
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(nudgeText(message, url));
      setStatus("copied");
      timer.current = setTimeout(() => setStatus("idle"), 2000);
    } catch {
      setStatus("failed");
    }
  }

  const Button = variant === "primary" ? PrimaryButton : SecondaryButton;

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <Button onClick={nudge} disabled={!url}>
        {label}
      </Button>
      {status === "copied" && (
        <p role="status" className="text-body-sm text-ink-muted">
          Copied! Paste it in your chat.
        </p>
      )}
      {status === "failed" && (
        <>
          <p role="status" className="text-body-sm text-danger">
            Couldn&apos;t copy; select the link instead.
          </p>
          <p
            data-testid="nudge-link"
            className="min-h-12 w-full select-all break-all rounded-md bg-surface-sunken px-4 py-3 text-body-sm text-ink"
          >
            {url}
          </p>
        </>
      )}
    </div>
  );
}
