"use client";

import { useActionState } from "react";
import { createSession, type CreateState } from "./actions";
import { PrimaryButton, secondaryButton } from "./s/[code]/views/ui";

export function StartButton({
  label = "Start",
  variant = "primary",
}: {
  label?: string;
  variant?: "primary" | "secondary";
}) {
  const [state, formAction, pending] = useActionState<CreateState, FormData>(createSession, {
    error: null,
  });
  return (
    <form action={formAction} className="flex w-full flex-col items-center gap-3">
      {variant === "primary" ? (
        <PrimaryButton type="submit" disabled={pending}>
          {pending ? "Starting…" : label}
        </PrimaryButton>
      ) : (
        <button
          type="submit"
          disabled={pending}
          className={secondaryButton}
        >
          {pending ? "Starting…" : label}
        </button>
      )}
      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}
