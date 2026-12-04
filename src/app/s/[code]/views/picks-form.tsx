"use client";

import { useActionState, useState } from "react";
import { submitPicks } from "../actions";
import type { Category } from "@/lib/core/categories";
import type { ChipSet, PlacesChipId } from "@/lib/core/places";
import { MAX_TEXT_LENGTH, MIN_CHIPS, type PicksState } from "@/lib/core/picks-input";
import { PickTile } from "./pick-tile";
import { TextField } from "./text-field";
import { PrimaryButton, ScreenActions } from "./ui";

const CHIPS: readonly { id: Category; emoji: string; label: string }[] = [
  { id: "food-drink", emoji: "🍜", label: "Food & drink" },
  { id: "entertainment", emoji: "🍿", label: "Entertainment" },
  { id: "active", emoji: "🎳", label: "Active" },
  { id: "outdoors", emoji: "🌳", label: "Outdoors" },
  { id: "culture", emoji: "🎭", label: "Culture" },
  { id: "chill", emoji: "☕", label: "Chill" },
];

const PLACES_CHIPS_UI: readonly { id: PlacesChipId; emoji: string; label: string }[] = [
  { id: "eat", emoji: "🍜", label: "Eat" },
  { id: "drinks", emoji: "🍸", label: "Drinks" },
  { id: "coffee", emoji: "☕", label: "Coffee" },
  { id: "games", emoji: "🎳", label: "Games" },
  { id: "parks", emoji: "🌳", label: "Parks" },
  { id: "museums", emoji: "🖼️", label: "Museums" },
];

export function PicksForm({ code, chipSet, mixInCount }: { code: string; chipSet: ChipSet; mixInCount: number }) {
  const chips: readonly { id: string; emoji: string; label: string }[] = chipSet === "places" ? PLACES_CHIPS_UI : CHIPS;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Controlled, so React's post-action form reset doesn't wipe the text after an error.
  const [text, setText] = useState("");
  const [state, formAction, pending] = useActionState<PicksState, FormData>(
    submitPicks.bind(null, code),
    { error: null },
  );
  const n = selected.size;

  function toggle(id: string) {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  }

  return (
    <form action={formAction} className="flex w-full flex-1 flex-col gap-6">
      {mixInCount > 0 && (
        <p className="text-body text-ink-muted">
          {mixInCount === 1
            ? "We'll mix in the interests of 1 saved friend or group."
            : `We'll mix in the interests of ${mixInCount} saved friends and groups.`}
        </p>
      )}
      <div role="group" aria-label="Categories" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {chips.map(({ id, emoji, label }) => (
          <PickTile
            key={id}
            emoji={emoji}
            label={label}
            selected={selected.has(id)}
            disabled={pending}
            onToggle={() => toggle(id)}
          />
        ))}
      </div>
      {chips.filter((c) => selected.has(c.id)).map((c) => (
        <input key={c.id} type="hidden" name="category" value={c.id} />
      ))}
      <p aria-live="polite" className="text-body-sm text-ink-muted">
        {n < MIN_CHIPS ? `Pick ${MIN_CHIPS - n} more` : ""}
      </p>
      <TextField
        id="picks-text"
        name="text"
        label="Anything specific? (optional)"
        help="The other person never sees what you type."
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={MAX_TEXT_LENGTH}
        rows={2}
        placeholder="e.g. bowling, pottery, something cosy"
        disabled={pending}
      />
      <ScreenActions>
        <PrimaryButton type="submit" disabled={n < MIN_CHIPS || pending}>
          {pending ? "Picking your cards…" : "Continue"}
        </PrimaryButton>
        {state.error && (
          <p role="alert" className="text-body-sm text-danger">
            {state.error}
          </p>
        )}
      </ScreenActions>
    </form>
  );
}
