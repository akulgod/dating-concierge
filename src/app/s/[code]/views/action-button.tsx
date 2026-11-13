import type { ComponentProps } from "react";

export function ActionButton({
  kind,
  ...props
}: { kind: "pass" | "like" } & Omit<ComponentProps<"button">, "className" | "children" | "type" | "aria-label">) {
  return (
    <button
      type="button"
      aria-label={kind === "like" ? "Like" : "Pass"}
      {...props}
      className={`inline-flex size-16 items-center justify-center rounded-pill border-2 border-current bg-surface-raised text-3xl leading-none shadow-(--shadow-button) transition-transform duration-120 ease-out active:scale-90 disabled:opacity-40 disabled:active:scale-100 ${kind === "like" ? "text-like" : "text-pass"}`}
    >
      {kind === "like" ? "♥" : "✕"}
    </button>
  );
}
