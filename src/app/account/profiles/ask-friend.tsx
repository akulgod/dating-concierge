"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import { TextInput } from "@/app/s/[code]/views/text-field";
import { PrimaryButton, SecondaryButton } from "@/app/s/[code]/views/ui";
import { guardSubmit } from "@/lib/core/account-client";
import { ASK_IDLE, ASK_NAME_FIELD, type AskState } from "@/lib/core/profile-links";
import { askFriendAction } from "./link-actions";
import { LinkSharePanel } from "./link-share";

const ask = async (prev: AskState, fd: FormData): Promise<AskState> => {
  try {
    return await askFriendAction(prev, fd);
  } catch (err) {
    // A redirect (signed out) must still happen; a failed request shows the failure.
    unstable_rethrow(err);
    return { kind: "failed" };
  }
};

export function AskFriend() {
  const [open, setOpenRaw] = useState(false);
  const [shown, setShown] = useState<{ name: string; code: string } | null>(null);
  const [state, formAction, pending] = useActionState(ask, ASK_IDLE);
  // A result already on screen when the form opens or closes is old news: don't show its error again.
  const [cleared, setCleared] = useState<AskState | null>(null);
  const fresh = state !== cleared;
  const setOpen = (o: boolean) => {
    setCleared(state);
    setOpenRaw(o);
  };
  // One submission at a time: a ref, because two presses can land before `pending` re-renders.
  const busy = useRef(false);
  useEffect(() => {
    if (!pending) busy.current = false;
  }, [pending]);
  const guard = (e: FormEvent<HTMLFormElement>) => guardSubmit(busy, e);

  const handled = useRef<AskState | null>(null);
  useEffect(() => {
    if (state.kind !== "asked" || handled.current === state) return;
    handled.current = state;
    setShown({ name: state.name, code: state.code });
    setOpenRaw(false);
  }, [state]);

  if (shown) {
    return <LinkSharePanel name={shown.name} code={shown.code} onDone={() => setShown(null)} />;
  }
  if (!open) {
    return (
      <SecondaryButton type="button" onClick={() => setOpen(true)}>
        Ask a friend
      </SecondaryButton>
    );
  }

  const nameError = !fresh
    ? null
    : state.kind === "name_invalid"
      ? "Use 1 to 30 letters. No emails, links or phone numbers."
      : state.kind === "name_taken"
        ? "You already have a friend called that."
        : null;
  const otherError = !fresh
    ? null
    : state.kind === "limit"
      ? "You can save up to 20 friends."
      : state.kind === "waiting_limit"
        ? "You can have 5 friends waiting at a time."
        : state.kind === "failed"
          ? "That didn't save. Try again."
          : null;

  return (
    <form action={formAction} onSubmit={guard} className="flex w-full flex-col gap-4 text-left">
      <TextInput
        id="ask-name"
        name={ASK_NAME_FIELD}
        label="Who are you asking?"
        help="A first name or nickname is enough. They won't see it."
        maxLength={60}
        autoComplete="off"
        spellCheck={false}
        error={nameError}
      />
      {otherError && (
        <p role="alert" className="text-body-sm text-danger">
          {otherError}
        </p>
      )}
      <PrimaryButton type="submit" disabled={pending}>
        {pending ? "Getting the link…" : "Get the link"}
      </PrimaryButton>
      <SecondaryButton type="button" onClick={() => setOpen(false)}>
        Cancel
      </SecondaryButton>
    </form>
  );
}
