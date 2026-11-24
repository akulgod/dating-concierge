"use client";

import { useState } from "react";
import { DAY_UNSURE, dayTiles, localDate, type DayAnswer } from "@/lib/core/plan-day";
import { NOT_SURE } from "@/lib/core/setup";
import { ChoiceScreen } from "./choice-screen";

export function DayStep({
  stepLabel,
  value,
  onChoose,
  onBack,
}: {
  stepLabel: string;
  value: DayAnswer | null;
  onChoose: (d: DayAnswer) => void;
  onBack: () => void;
}) {
  const [today] = useState(() => localDate(new Date()));

  const options = [
    ...dayTiles(today).map((t) => ({ key: t.key, emoji: "📅", label: t.label })),
    { key: DAY_UNSURE, ...NOT_SURE },
  ];

  const selectedKey = value === null ? null : value.kind === "unsure" ? DAY_UNSURE : value.day;

  return (
    <ChoiceScreen
      stepLabel={stepLabel}
      question="Which day?"
      options={options}
      selectedKey={selectedKey}
      onChoose={(key) => onChoose(key === DAY_UNSURE ? { kind: "unsure" } : { kind: "date", day: key })}
      onBack={onBack}
    />
  );
}
