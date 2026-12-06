"use client";

import { useActionState, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import { PickTile } from "@/app/s/[code]/views/pick-tile";
import { PrimaryButton, ScreenActions } from "@/app/s/[code]/views/ui";
import { guardSubmit } from "@/lib/core/account-client";
import { INTEREST_FIELD, INTERESTS_IDLE, saveNotice, type InterestId, type InterestsSaveState } from "@/lib/core/interests";
import { saveInterests } from "./actions";

const TILES: readonly { id: InterestId; emoji: string; label: string }[] = [
  { id: "eat", emoji: "🍜", label: "Eat" },
  { id: "drinks", emoji: "🍸", label: "Drinks" },
  { id: "coffee", emoji: "☕", label: "Coffee" },
  { id: "games", emoji: "🎳", label: "Games" },
  { id: "parks", emoji: "🌳", label: "Parks" },
  { id: "museums", emoji: "🖼️", label: "Museums" },
];

// Next keeps a navigated-away page mounted (hidden by <Activity>) with its state. Re-key the form
// when it is hidden, so coming back re-seeds the tiles from the stored set and drops old notices.
export function InterestsForm({ saved }: { saved: InterestId[] }) {
  const [generation, setGeneration] = useState(0);
  useLayoutEffect(() => () => setGeneration((g) => g + 1), []);
  return <Form key={generation} saved={saved} />;
}

function Form({ saved }: { saved: InterestId[] }) {
  const [selected, setSelected] = useState<Set<InterestId>>(() => new Set(saved));
  const [dismissed, setDismissed] = useState<InterestsSaveState>(INTERESTS_IDLE);
  // The screen shows what was stored: after a save, sync the tiles to the server's answer.
  const saveAndSync = async (prev: InterestsSaveState, fd: FormData): Promise<InterestsSaveState> => {
    let r: InterestsSaveState;
    try {
      r = await saveInterests(prev, fd);
    } catch (err) {
      // A redirect (signed out) must still happen; a failed request keeps the selection.
      unstable_rethrow(err);
      return { kind: "failed" };
    }
    if (r.kind === "saved") setSelected(new Set(r.selected));
    if (r.kind === "cleared") setSelected(new Set());
    return r;
  };
  const [state, formAction, pending] = useActionState(saveAndSync, INTERESTS_IDLE);
  // One submission at a time: a ref, because two presses can land before `pending` re-renders.
  const busy = useRef(false);
  useEffect(() => {
    if (!pending) busy.current = false;
  }, [pending]);
  const guard = (e: FormEvent<HTMLFormElement>) => guardSubmit(busy, e);
  const notice = saveNotice(state, dismissed);

  function toggle(id: InterestId) {
    if (busy.current) return;
    setDismissed(state);
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  }

  return (
    <form action={formAction} onSubmit={guard} className="flex w-full flex-1 flex-col gap-6">
      <div role="group" aria-label="Interests" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {TILES.map(({ id, emoji, label }) => (
          <PickTile key={id} emoji={emoji} label={label} selected={selected.has(id)} disabled={pending} onToggle={() => toggle(id)} />
        ))}
      </div>
      {TILES.filter((t) => selected.has(t.id)).map((t) => (
        <input key={t.id} type="hidden" name={INTEREST_FIELD} value={t.id} />
      ))}
      <ScreenActions>
        <PrimaryButton type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </PrimaryButton>
        <p role="status" aria-live="polite" className="text-body-sm text-ink-muted">
          {notice === "saved" ? "Saved." : notice === "cleared" ? "Interests cleared." : ""}
        </p>
        {notice === "failed" && (
          <p role="alert" className="text-body-sm text-danger">
            {"Couldn't save. Please try again."}
          </p>
        )}
      </ScreenActions>
    </form>
  );
}
