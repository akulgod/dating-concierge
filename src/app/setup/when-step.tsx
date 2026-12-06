"use client";

import { useState } from "react";
import {
  NOT_SURE,
  PICK_OWN,
  TIME_BLOCKS,
  TIME_OPTIONS,
  formatTime,
  formatWindow,
  isValidWindow,
  type WhenAnswer,
} from "@/lib/core/setup";
import { PrimaryButton } from "../s/[code]/views/ui";
import { ChoiceScreen } from "./choice-screen";

const selectClass =
  "min-h-12 w-full rounded-pill border-[1.5px] border-line-strong bg-surface-raised px-5 py-3 text-body text-ink transition-colors duration-(--dur-instant) ease-out focus:border-ink";

function TimeSelect({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex w-full flex-col gap-2 text-left text-ink">
      <label htmlFor={id} className="text-row-title">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(Number(e.target.value))} className={selectClass}>
        {TIME_OPTIONS.map((min) => (
          <option key={min} value={min}>
            {formatTime(min)}
          </option>
        ))}
      </select>
    </div>
  );
}

export function WhenStep({
  stepLabel,
  value,
  onChoose,
  onBack,
}: {
  stepLabel: string;
  value: WhenAnswer | null;
  onChoose: (w: WhenAnswer) => void;
  onBack: () => void;
}) {
  const [open, setOpen] = useState(value?.kind === "custom");
  const [from, setFrom] = useState(value?.kind === "custom" ? value.start : 1140);
  const [until, setUntil] = useState(value?.kind === "custom" ? value.end : 1320);
  const [error, setError] = useState(false);

  const options = [
    ...TIME_BLOCKS.map((b) => ({
      key: b.id as string,
      emoji: b.emoji,
      label: `${b.label} · ${formatWindow(b.start, b.end)}`,
    })),
    { key: "none", ...NOT_SURE },
    { key: "custom", ...PICK_OWN },
  ];

  const selectedKey = open
    ? "custom"
    : value === null
      ? null
      : value.kind === "block"
        ? value.id
        : value.kind;

  function choose(key: string) {
    if (key === "custom") {
      setOpen(true);
      return;
    }
    setOpen(false);
    if (key === "none") onChoose({ kind: "none" });
    else onChoose({ kind: "block", id: key as (typeof TIME_BLOCKS)[number]["id"] });
  }

  function lockIn() {
    if (isValidWindow(from, until)) onChoose({ kind: "custom", start: from, end: until });
    else setError(true);
  }

  return (
    <ChoiceScreen
      stepLabel={stepLabel}
      question="When are we doing this?"
      options={options}
      selectedKey={selectedKey}
      onChoose={choose}
      onBack={onBack}
      actions={
        open ? (
          <PrimaryButton type="button" onClick={lockIn}>
            Lock it in
          </PrimaryButton>
        ) : undefined
      }
    >
      {open && (
        <div className="flex w-full flex-col gap-4">
          <TimeSelect
            id="time-from"
            label="From"
            value={from}
            onChange={(n) => {
              setFrom(n);
              setError(false);
            }}
          />
          <TimeSelect
            id="time-until"
            label="Until"
            value={until}
            onChange={(n) => {
              setUntil(n);
              setError(false);
            }}
          />
          {error && (
            <p role="alert" className="text-body-sm text-danger">
              Pick between 1 and 12 hours.
            </p>
          )}
        </div>
      )}
    </ChoiceScreen>
  );
}
