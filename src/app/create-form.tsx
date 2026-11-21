"use client";

import { useActionState } from "react";
import { AreaCombobox } from "./area-combobox";
import { createSession, type CreateState } from "./actions";
import { PrimaryButton, SecondaryButton } from "./s/[code]/views/ui";

export function CreateForm({
  stepLabel,
  fields,
  area,
  onAreaChange,
  onBack,
  fromCode,
}: {
  stepLabel: string;
  fields: Record<string, string>;
  area: string;
  onAreaChange(text: string): void;
  onBack(): void;
  fromCode?: string;
}) {
  const [state, formAction, pending] = useActionState<CreateState, FormData>(createSession, {
    error: null,
  });
  // The flow owns the area (controlled), so it survives a server error and Back.
  return (
    <form action={formAction} className="flex w-full flex-col items-center gap-4">
      <p className="text-body-sm text-ink-muted">{stepLabel}</p>
      <AreaCombobox
        id="area"
        name="area"
        label="Where?"
        placeholder="e.g. Koregaon Park, Pune"
        help="A city or neighbourhood, not your address."
        maxLength={60}
        value={area}
        onValueChange={onAreaChange}
        disabled={pending}
        error={state.error}
      />
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {fromCode && <input type="hidden" name="fromCode" value={fromCode} />}
      <PrimaryButton type="submit" disabled={pending || Object.keys(fields).length === 0}>
        {pending ? "Starting…" : "Start"}
      </PrimaryButton>
      <SecondaryButton onClick={onBack} disabled={pending}>
        Back
      </SecondaryButton>
    </form>
  );
}
