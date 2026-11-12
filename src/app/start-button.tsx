"use client";

import { useActionState } from "react";
import { createSession, type CreateState } from "./actions";
import { PrimaryButton } from "./s/[code]/views/ui";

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
          className="w-full rounded-full border-2 border-foreground/15 px-8 py-3 font-semibold transition active:scale-95"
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
