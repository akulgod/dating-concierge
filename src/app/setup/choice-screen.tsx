"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { PickTile } from "../s/[code]/views/pick-tile";
import { ScreenActions, SecondaryButton } from "../s/[code]/views/ui";

export function ChoiceScreen({
  stepLabel,
  question,
  options,
  selectedKey,
  onChoose,
  onBack,
  actions,
  children,
}: {
  stepLabel: string;
  question: string;
  options: { key: string; emoji: string; label: string }[];
  selectedKey: string | null;
  onChoose: (key: string) => void;
  onBack?: () => void;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div data-step={stepLabel} className="flex w-full flex-1 flex-col items-center gap-6">
      <p className="text-body-sm text-ink-muted">{stepLabel}</p>
      <h1 ref={headingRef} tabIndex={-1} className="text-title text-ink">
        {question}
      </h1>
      <div role="group" aria-label={question} className="grid w-full grid-cols-2 gap-3">
        {options.map((o) => (
          <PickTile
            key={o.key}
            emoji={o.emoji}
            label={o.label}
            selected={o.key === selectedKey}
            onToggle={() => onChoose(o.key)}
          />
        ))}
      </div>
      {children}
      {(actions || onBack) && (
        <ScreenActions>
          {actions}
          {onBack && <SecondaryButton onClick={onBack}>Back</SecondaryButton>}
        </ScreenActions>
      )}
    </div>
  );
}
