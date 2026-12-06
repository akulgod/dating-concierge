"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { PickTile } from "@/app/s/[code]/views/pick-tile";
import { DangerButton, PrimaryButton, ScreenActions, ScreenHeader, SecondaryButton } from "@/app/s/[code]/views/ui";
import type { PlacesChipId } from "@/lib/core/places";
import { FRIEND_LINK_FIELDS, FRIEND_LINK_IDLE, savedMessage, type FriendLinkState } from "@/lib/core/profile-links";
import { friendLinkAction } from "./actions";
import { LinkGone } from "./link-gone";

const TILES: readonly { id: PlacesChipId; emoji: string; label: string }[] = [
  { id: "eat", emoji: "🍜", label: "Eat" },
  { id: "drinks", emoji: "🍸", label: "Drinks" },
  { id: "coffee", emoji: "☕", label: "Coffee" },
  { id: "games", emoji: "🎳", label: "Games" },
  { id: "parks", emoji: "🌳", label: "Parks" },
  { id: "museums", emoji: "🖼️", label: "Museums" },
];

const run = async (prev: FriendLinkState, fd: FormData): Promise<FriendLinkState> => {
  try {
    return await friendLinkAction(prev, fd);
  } catch {
    return { kind: "failed" };
  }
};

export function FriendLinkForm({ code }: { code: string }) {
  const [selected, setSelected] = useState<Set<PlacesChipId>>(() => new Set());
  const [confirming, setConfirming] = useState(false);
  const [state, formAction, pending] = useActionState(run, FRIEND_LINK_IDLE);
  // One submission at a time: a ref, because two presses can land before `pending` re-renders.
  const busy = useRef(false);
  useEffect(() => {
    if (!pending) busy.current = false;
  }, [pending]);
  const guard = (e: FormEvent<HTMLFormElement>) => {
    if (busy.current) {
      e.preventDefault();
      return;
    }
    busy.current = true;
  };

  if (state.kind === "saved")
    return (
      <p role="status" className="text-body text-ink">
        {savedMessage(state.until)}
      </p>
    );
  if (state.kind === "removed")
    return (
      <p role="status" className="text-body text-ink">
        Your answers are removed.
      </p>
    );
  if (state.kind === "gone") return <LinkGone />;

  function toggle(id: PlacesChipId) {
    if (busy.current) return;
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  }

  const alert =
    state.kind === "pick_one"
      ? "Pick at least one."
      : state.kind === "limited"
        ? "Too many tries. Try again later."
        : state.kind === "invalid" || state.kind === "failed"
          ? "That didn't save. Try again."
          : null;
  const alertLine = alert && (
    <p role="alert" className="text-body-sm text-danger">
      {alert}
    </p>
  );

  return (
    <>
      <ScreenHeader title="A friend wants to know what you enjoy" />
      <p className="text-body text-ink-muted">
        Tap the things you like doing. The friend who sent this link will see your picks, under the name they saved for you, and use them to suggest plans.
        You don&apos;t need an account. You can change or remove your picks with this link while it works.
      </p>
      {confirming ? (
        <>
          <p className="text-body text-ink">
            Remove your answers? Your friend&apos;s list will no longer include them, and this link will stop working.
          </p>
          <form action={formAction} onSubmit={guard} className="flex w-full flex-1 flex-col gap-6">
            <input type="hidden" name={FRIEND_LINK_FIELDS.op} value="remove" />
            <input type="hidden" name={FRIEND_LINK_FIELDS.code} value={code} />
            <ScreenActions>
              <DangerButton type="submit" disabled={pending}>
                Remove
              </DangerButton>
              <SecondaryButton type="button" onClick={() => setConfirming(false)}>
                Cancel
              </SecondaryButton>
            </ScreenActions>
          </form>
        </>
      ) : (
        <form action={formAction} onSubmit={guard} className="flex w-full flex-1 flex-col gap-6 text-left">
          <div role="group" aria-label="Interests" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {TILES.map(({ id, emoji, label }) => (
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
          {TILES.filter((t) => selected.has(t.id)).map((t) => (
            <input key={t.id} type="hidden" name={FRIEND_LINK_FIELDS.interest} value={t.id} />
          ))}
          <input type="hidden" name={FRIEND_LINK_FIELDS.op} value="save" />
          <input type="hidden" name={FRIEND_LINK_FIELDS.code} value={code} />
          <ScreenActions>
            {alertLine}
            <PrimaryButton type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </PrimaryButton>
            <button
              type="button"
              className="min-h-12 self-center px-2 text-body-sm text-ink-muted underline underline-offset-4"
              onClick={() => setConfirming(true)}
            >
              Remove my answers
            </button>
          </ScreenActions>
        </form>
      )}
    </>
  );
}
