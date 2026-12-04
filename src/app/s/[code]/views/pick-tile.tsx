"use client";

import type { ComponentProps } from "react";

const base =
  "relative flex min-h-24 w-full flex-col items-start justify-between gap-3 rounded-md border-2 p-4 text-left text-ink transition-transform duration-(--dur-press) ease-spring active:scale-96 disabled:scale-100 disabled:opacity-60 motion-reduce:scale-100 motion-reduce:active:scale-100";
const on = "border-ink bg-surface-raised";
const off = "border-transparent bg-surface-sunken";

export function PickTile({
  emoji,
  label,
  selected,
  onToggle,
  ...rest
}: {
  emoji: string;
  label: string;
  selected: boolean;
  onToggle: () => void;
} & Omit<ComponentProps<"button">, "className" | "children" | "onClick" | "type" | "aria-pressed">) {
  return (
    <button
      type="button"
      {...rest}
      aria-pressed={selected}
      onClick={onToggle}
      className={`${base} ${selected ? on : off}`}
    >
      <span aria-hidden className="text-3xl leading-none">
        {emoji}
      </span>
      <span className="text-row-title hyphens-auto wrap-break-word">{label}</span>
      {selected && (
        <span
          aria-hidden
          className="absolute right-3 top-3 flex size-6 items-center justify-center rounded-pill bg-ink text-sm leading-none font-extrabold text-surface"
        >
          ✓
        </span>
      )}
    </button>
  );
}
