"use client";

import type { ComponentProps } from "react";
import { isHeldEnter, LIKE_KEY, PASS_KEY } from "@/lib/core/deck-keys";

export function ActionButton({
  kind,
  ...props
}: { kind: "pass" | "like" } & Omit<ComponentProps<"button">, "className" | "children" | "type" | "aria-label" | "aria-keyshortcuts" | "onKeyDown">) {
  return (
    <button
      type="button"
      aria-label={kind === "like" ? "Like" : "Pass"}
      {...props}
      aria-keyshortcuts={kind === "like" ? LIKE_KEY : PASS_KEY}
      onKeyDown={(e) => {
        if (isHeldEnter(e)) e.preventDefault();
      }}
      className={`inline-flex size-(--size-action) items-center justify-center rounded-pill bg-glass text-3xl leading-none shadow-(--shadow-float) backdrop-blur-glass backdrop-saturate-160 transition-transform duration-(--dur-press) ease-spring active:scale-90 disabled:scale-100 disabled:opacity-60 motion-reduce:scale-100 motion-reduce:active:scale-100 reduce-transparency:bg-surface-raised reduce-transparency:backdrop-filter-none ${kind === "like" ? "text-like" : "text-pass"}`}
    >
      {kind === "like" ? "♥" : "✕"}
    </button>
  );
}
