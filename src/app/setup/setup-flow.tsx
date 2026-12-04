"use client";

import { useReducer, useState, type ReactNode } from "react";
import { OCCASIONS, type SetupPrefill } from "@/lib/core/setup";
import { SETUP_STEPS, initialFlow, setupFormFields, setupReducer, stepIndicator } from "@/lib/core/setup-flow";
import { localDate } from "@/lib/core/plan-day";
import { encodeMixIn } from "@/lib/core/mix-in";
import { useAreaSuggesterHost } from "../use-area-suggestions";
import { CreateForm } from "../create-form";
import { PrimaryButton, ScreenActions, SecondaryButton } from "../s/[code]/views/ui";
import { useSetupOpened } from "../shell/landing-shell";
import { ChoiceScreen } from "./choice-screen";
import { WhoStep } from "./who-step";
import { WhenStep } from "./when-step";
import { DayStep } from "./day-step";

export function SetupLauncher({
  label,
  variant,
  prefill,
  fromCode,
  children,
  before,
  after,
}: {
  label: string;
  variant: "primary" | "secondary";
  prefill?: SetupPrefill;
  fromCode?: string;
  children?: ReactNode;
  before?: ReactNode;
  after?: ReactNode;
}) {
  const opened = useSetupOpened();
  const [open, setOpen] = useState(false);
  if (open) return <SetupFlow prefill={prefill} fromCode={fromCode} />;
  const Button = variant === "primary" ? PrimaryButton : SecondaryButton;
  return (
    <>
      {children}
      <ScreenActions>
        {before}
        <Button type="button" onClick={() => {
            setOpen(true);
            opened();
          }}>
          {label}
        </Button>
        {after}
      </ScreenActions>
    </>
  );
}

export function SetupFlow({
  prefill,
  fromCode,
  mixIn,
}: {
  prefill?: SetupPrefill;
  fromCode?: string;
  mixIn?: { sets: readonly (readonly string[])[]; onBack(): void };
}) {
  const [s, dispatch] = useReducer(setupReducer, prefill, (p) =>
    initialFlow(p, localDate(new Date()), { soloOnly: mixIn !== undefined }),
  );
  const host = useAreaSuggesterHost();
  const stepLabel = stepIndicator(s.step, s.soloOnly);
  const back = () => dispatch({ type: "back" });
  switch (SETUP_STEPS[s.step]) {
    case "occasion":
      return (
        <ChoiceScreen
          stepLabel={stepLabel}
          question="What's the occasion?"
          options={OCCASIONS.map((o) => ({ key: o.id, emoji: o.emoji, label: o.label }))}
          selectedKey={s.occasion}
          onBack={mixIn?.onBack}
          onChoose={(id) => dispatch({ type: "occasion", id: id as (typeof OCCASIONS)[number]["id"] })}
        />
      );
    case "who":
      return (
        <WhoStep
          stepLabel={stepLabel}
          value={s.who}
          onChoose={(tile, size) => dispatch({ type: "who", tile, size })}
          onBack={back}
        />
      );
    case "when":
      return (
        <WhenStep
          stepLabel={stepLabel}
          value={s.when}
          onChoose={(when) => dispatch({ type: "when", when })}
          onBack={back}
        />
      );
    case "day":
      return (
        <DayStep
          stepLabel={stepLabel}
          value={s.day}
          onChoose={(day) => dispatch({ type: "day", day })}
          onBack={back}
        />
      );
    case "where":
      return (
        <CreateForm
          stepLabel={stepLabel}
          fields={setupFormFields(s) ?? {}}
          area={s.area}
          onAreaChange={(text) => dispatch({ type: "area", text })}
          onBack={back}
          fromCode={fromCode}
          mixIn={mixIn ? mixIn.sets.map(encodeMixIn) : undefined}
          host={host}
        />
      );
  }
}
