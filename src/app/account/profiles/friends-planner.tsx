"use client";

import { useEffect, useRef, type ActionDispatch } from "react";
import { SetupFlow } from "@/app/setup/setup-flow";
import { PickTile } from "@/app/s/[code]/views/pick-tile";
import { PrimaryButton, ScreenActions, SecondaryButton } from "@/app/s/[code]/views/ui";
import type { PlanAction, PlanState } from "@/lib/core/friends-plan";
import { splitProfiles, type ProfileRow } from "@/lib/core/profiles";

export function FriendsPlanner({
  profiles,
  state,
  dispatch,
  onCancel,
}: {
  profiles: ProfileRow[];
  state: PlanState;
  dispatch: ActionDispatch<[PlanAction]>;
  onCancel(): void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const selecting = state.mode === "select";
  useEffect(() => {
    if (selecting) headingRef.current?.focus();
  }, [selecting]);

  if (state.mode === "setup") {
    return <SetupFlow mixIn={{ sets: state.sets, onBack: () => dispatch({ type: "back" }) }} />;
  }
  if (state.mode !== "select") return null;

  const { friends, groups } = splitProfiles(profiles);
  const tiles = (label: string, rows: ProfileRow[], emoji: string) =>
    rows.length === 0 ? null : (
      <div role="group" aria-label={label} className="grid w-full grid-cols-2 gap-3">
        {rows.map((p) => (
          <PickTile
            key={p.id}
            emoji={emoji}
            label={p.name}
            selected={state.selected.includes(p.id)}
            disabled={state.full && !state.selected.includes(p.id)}
            onToggle={() => dispatch({ type: "toggle", id: p.id })}
          />
        ))}
      </div>
    );

  return (
    <div className="flex w-full flex-1 flex-col gap-6 text-left">
      <h2 ref={headingRef} tabIndex={-1} className="text-title text-ink">
        Who are you planning for?
      </h2>
      {tiles("Friends", friends, "🙂")}
      {tiles("Groups", groups, "👥")}
      {state.full && <p className="text-body-sm text-ink-muted">Up to 5 at a time.</p>}
      <ScreenActions>
        <PrimaryButton
          type="button"
          disabled={state.selected.length === 0}
          onClick={() => dispatch({ type: "next", profiles })}
        >
          Next
        </PrimaryButton>
        <SecondaryButton type="button" onClick={onCancel}>
          Cancel
        </SecondaryButton>
      </ScreenActions>
    </div>
  );
}
