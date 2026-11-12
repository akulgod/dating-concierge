"use client";

import { useActionState } from "react";
import { createSession, type CreateState } from "./actions";
import { PrimaryButton } from "./s/[code]/views/ui";

export function StartButton() {
  const [state, formAction, pending] = useActionState<CreateState, FormData>(createSession, {
    error: null,
  });
  return (
    <form action={formAction} className="flex w-full flex-col items-center gap-3">
      <PrimaryButton type="submit" disabled={pending}>
        {pending ? "Starting…" : "Start"}
      </PrimaryButton>
      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}
