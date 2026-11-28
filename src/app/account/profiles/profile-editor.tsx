"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import { PickTile } from "@/app/s/[code]/views/pick-tile";
import { TextInput } from "@/app/s/[code]/views/text-field";
import { PrimaryButton, SecondaryButton } from "@/app/s/[code]/views/ui";
import { guardSubmit } from "@/lib/core/account-client";
import type { PlacesChipId } from "@/lib/core/places";
import { PROFILE_FIELDS, PROFILE_IDLE, type ProfileActionState, type ProfileKind, type ProfileRow } from "@/lib/core/profiles";
import { saveProfile } from "./actions";

const TILES: readonly { id: PlacesChipId; emoji: string; label: string }[] = [
  { id: "eat", emoji: "🍜", label: "Eat" },
  { id: "drinks", emoji: "🍸", label: "Drinks" },
  { id: "coffee", emoji: "☕", label: "Coffee" },
  { id: "games", emoji: "🎳", label: "Games" },
  { id: "parks", emoji: "🌳", label: "Parks" },
  { id: "museums", emoji: "🖼️", label: "Museums" },
];

const save = async (prev: ProfileActionState, fd: FormData): Promise<ProfileActionState> => {
  try {
    return await saveProfile(prev, fd);
  } catch (err) {
    // A redirect (signed out) must still happen; a failed request shows the failure.
    unstable_rethrow(err);
    return { kind: "failed" };
  }
};

export function ProfileEditor({
  kind,
  profile,
  onDone,
  onCancel,
}: {
  kind: ProfileKind;
  profile: ProfileRow | null;
  onDone(state: "saved"): void;
  onCancel(): void;
}) {
  const [name, setName] = useState(profile?.name ?? "");
  const [selected, setSelected] = useState<Set<PlacesChipId>>(() => new Set(profile?.interests ?? []));
  const [state, formAction, pending] = useActionState(save, PROFILE_IDLE);
  // One submission at a time: a ref, because two presses can land before `pending` re-renders.
  const busy = useRef(false);
  useEffect(() => {
    if (!pending) busy.current = false;
  }, [pending]);
  const guard = (e: FormEvent<HTMLFormElement>) => guardSubmit(busy, e);

  const handled = useRef<ProfileActionState | null>(null);
  useEffect(() => {
    if (state.kind !== "saved" || handled.current === state) return;
    handled.current = state;
    onDone("saved");
  }, [state, onDone]);

  function toggle(id: PlacesChipId) {
    if (busy.current) return;
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  }

  const nameError =
    state.kind === "name_invalid"
      ? "Use 1 to 30 letters. No emails, links or phone numbers."
      : state.kind === "name_taken"
        ? kind === "friend"
          ? "You already have a friend called that."
          : "You already have a group called that."
        : null;
  const otherError =
    state.kind === "interests_missing"
      ? "Pick at least one."
      : state.kind === "limit"
        ? kind === "friend"
          ? "You can save up to 20 friends."
          : "You can save up to 10 groups."
        : state.kind === "not_found" || state.kind === "failed"
          ? "That didn't save. Try again."
          : null;

  return (
    <form action={formAction} onSubmit={guard} className="flex w-full flex-col gap-4 text-left">
      <TextInput
        id="profile-name"
        name={PROFILE_FIELDS.name}
        label="Name"
        help="A first name or nickname is enough."
        maxLength={60}
        autoComplete="off"
        spellCheck={false}
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={nameError}
      />
      <div role="group" aria-label="Interests" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {TILES.map(({ id, emoji, label }) => (
          <PickTile key={id} emoji={emoji} label={label} selected={selected.has(id)} disabled={pending} onToggle={() => toggle(id)} />
        ))}
      </div>
      {TILES.filter((t) => selected.has(t.id)).map((t) => (
        <input key={t.id} type="hidden" name="interest" value={t.id} />
      ))}
      {profile ? <input type="hidden" name="id" value={profile.id} /> : <input type="hidden" name="kind" value={kind} />}
      {otherError && (
        <p role="alert" className="text-body-sm text-danger">
          {otherError}
        </p>
      )}
      <PrimaryButton type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </PrimaryButton>
      <SecondaryButton type="button" onClick={onCancel}>
        Cancel
      </SecondaryButton>
    </form>
  );
}
