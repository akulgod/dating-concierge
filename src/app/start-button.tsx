"use client";

import { useActionState } from "react";
import { createSession, type CreateState } from "./actions";
import { PrimaryButton, SecondaryButton } from "./s/[code]/views/ui";

export function StartButton({
  label = "Start",
  variant = "primary",
  fromCode,
}: {
  label?: string;
  variant?: "primary" | "secondary";
  fromCode?: string;
}) {
  const [state, formAction, pending] = useActionState<CreateState, FormData>(createSession, {
    error: null,
  });
  return (
    <form action={formAction} className="flex w-full flex-col items-center gap-3">
      {fromCode && <input type="hidden" name="fromCode" value={fromCode} />}
      {variant === "primary" ? (
        <PrimaryButton type="submit" disabled={pending}>
          {pending ? "Starting…" : label}
        </PrimaryButton>
      ) : (
        <SecondaryButton type="submit" disabled={pending}>
          {pending ? "Starting…" : label}
        </SecondaryButton>
      )}
      {state.error && (
        <p role="alert" className="text-body-sm text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}
