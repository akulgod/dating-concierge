"use client";

import { useActionState, useState } from "react";
import { submitPicks } from "../actions";
import type { Category } from "@/lib/core/categories";
import { MAX_TEXT_LENGTH, MIN_CHIPS, type PicksState } from "@/lib/core/picks-input";
import { PrimaryButton } from "./ui";

const CHIPS: readonly { id: Category; emoji: string; label: string }[] = [
  { id: "food-drink", emoji: "🍜", label: "Food & drink" },
  { id: "entertainment", emoji: "🍿", label: "Entertainment" },
  { id: "active", emoji: "🎳", label: "Active" },
  { id: "outdoors", emoji: "🌳", label: "Outdoors" },
  { id: "culture", emoji: "🎭", label: "Culture" },
  { id: "chill", emoji: "☕", label: "Chill" },
];

const chipBase =
  "rounded-2xl border-2 px-4 py-3 font-semibold transition active:scale-95 focus-visible:ring-2 focus-visible:ring-pink-500 focus-visible:ring-offset-2";
const chipOff = "border-foreground/15";
const chipOn = "border-transparent bg-gradient-to-r from-pink-500 to-orange-400 text-white";

export function PicksForm({ code }: { code: string }) {
  const [selected, setSelected] = useState<Set<Category>>(new Set());
  // Controlled, so React's post-action form reset doesn't wipe the text after an error.
  const [text, setText] = useState("");
  const [state, formAction, pending] = useActionState<PicksState, FormData>(
    submitPicks.bind(null, code),
    { error: null },
  );
  const n = selected.size;

  function toggle(id: Category) {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  }

  return (
    <form action={formAction} className="flex w-full flex-col gap-5">
      <div role="group" aria-label="Categories" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {CHIPS.map(({ id, emoji, label }) => {
          const on = selected.has(id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              disabled={pending}
              onClick={() => toggle(id)}
              className={`${chipBase} ${on ? chipOn : chipOff}`}
            >
              <span aria-hidden>{emoji}</span> {label}
            </button>
          );
        })}
      </div>
      {CHIPS.filter((c) => selected.has(c.id)).map((c) => (
        <input key={c.id} type="hidden" name="category" value={c.id} />
      ))}
      <p aria-live="polite" className="text-sm text-foreground/60">
        {n < MIN_CHIPS ? `Pick ${MIN_CHIPS - n} more` : ""}
      </p>
      <div className="flex flex-col gap-2 text-left">
        <label htmlFor="picks-text" className="font-semibold">
          Anything specific? (optional)
        </label>
        <textarea
          id="picks-text"
          name="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={MAX_TEXT_LENGTH}
          rows={2}
          placeholder="e.g. bowling, pottery, something cosy"
          aria-describedby="picks-text-help"
          disabled={pending}
          className="w-full rounded-2xl border-2 border-foreground/15 bg-transparent px-4 py-3"
        />
        <p id="picks-text-help" className="text-sm text-foreground/60">
          The other person never sees what you type.
        </p>
      </div>
      <PrimaryButton type="submit" disabled={n < MIN_CHIPS || pending}>
        {pending ? "Picking your cards…" : "Continue"}
      </PrimaryButton>
      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}
