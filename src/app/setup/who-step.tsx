"use client";

import { useState } from "react";
import { WHO_TILES, stepGroupSize, type FlowState, type WhoTile } from "@/lib/core/setup-flow";
import { PrimaryButton, SecondaryButton } from "../s/[code]/views/ui";
import { ChoiceScreen } from "./choice-screen";

export function WhoStep({
  stepLabel,
  value,
  onChoose,
  onBack,
}: {
  stepLabel: string;
  value: FlowState["who"];
  onChoose: (tile: WhoTile, size: number) => void;
  onBack: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(value?.tile === "group" ? value.size : 3);
  return (
    <ChoiceScreen
      stepLabel={stepLabel}
      question="Who's coming?"
      options={WHO_TILES.map((t) => ({ key: t.key, emoji: t.emoji, label: t.label }))}
      selectedKey={open ? "group" : (value?.tile ?? null)}
      onChoose={(key) => {
        const tile = WHO_TILES.find((t) => t.key === key);
        if (!tile) return;
        if (tile.size === null) setOpen(true);
        else {
          setOpen(false);
          onChoose(tile.key, tile.size);
        }
      }}
      onBack={onBack}
      actions={
        open ? (
          <PrimaryButton type="button" onClick={() => onChoose("group", n)}>
            {"That's us"}
          </PrimaryButton>
        ) : undefined
      }
    >
      {open && (
        <div className="flex w-full flex-col items-center gap-4">
          <div className="flex w-full items-center gap-6">
            <SecondaryButton aria-label="Fewer people" disabled={n <= 3} onClick={() => setN(stepGroupSize(n, -1))}>
              −
            </SecondaryButton>
            <p aria-live="polite" className="text-title text-ink">
              {n}
            </p>
            <SecondaryButton aria-label="More people" disabled={n >= 6} onClick={() => setN(stepGroupSize(n, 1))}>
              +
            </SecondaryButton>
          </div>
        </div>
      )}
    </ChoiceScreen>
  );
}
