"use client";

import { useActionState, useEffect, useRef } from "react";
import type { AreaSuggesterHost } from "./use-area-suggestions";
import { AreaCombobox } from "./area-combobox";
import { MIX_IN_FIELD } from "@/lib/core/mix-in";
import { createSession, type CreateState } from "./actions";
import { PrimaryButton, ScreenActions, SecondaryButton } from "./s/[code]/views/ui";

export function CreateForm({
  stepLabel,
  fields,
  area,
  onAreaChange,
  onBack,
  fromCode,
  mixIn,
  host,
}: {
  stepLabel: string;
  fields: Record<string, string>;
  area: string;
  onAreaChange(text: string): void;
  onBack(): void;
  fromCode?: string;
  mixIn?: readonly string[];
  host: AreaSuggesterHost;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  // Move focus into the step when it opens, like ChoiceScreen.
  useEffect(() => {
    formRef.current?.querySelector<HTMLInputElement>("#area")?.focus();
  }, []);
  const [state, formAction, pending] = useActionState<CreateState, FormData>(createSession, {
    error: null,
  });
  // The flow owns the area (controlled), so it survives a server error and Back.
  return (
    <form ref={formRef} action={formAction} className="flex w-full flex-1 flex-col items-center gap-6">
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
        host={host}
      />
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {mixIn?.map((v, i) => (
        <input key={`mix-${i}`} type="hidden" name={MIX_IN_FIELD} value={v} />
      ))}
      {fromCode && <input type="hidden" name="fromCode" value={fromCode} />}
      <ScreenActions>
        <PrimaryButton type="submit" disabled={pending || Object.keys(fields).length === 0}>
          {pending ? "Starting…" : "Start"}
        </PrimaryButton>
        <SecondaryButton onClick={onBack} disabled={pending}>
          Back
        </SecondaryButton>
      </ScreenActions>
    </form>
  );
}
