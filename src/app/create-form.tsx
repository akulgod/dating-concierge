"use client";

import { useActionState, useState } from "react";
import { createSession, type CreateState } from "./actions";
import { TextInput } from "./s/[code]/views/text-field";
import { PrimaryButton } from "./s/[code]/views/ui";

export function CreateForm() {
  const [state, formAction, pending] = useActionState<CreateState, FormData>(createSession, {
    error: null,
  });
  // Controlled so the typed text stays after a server error (React resets uncontrolled forms).
  const [area, setArea] = useState("");
  return (
    <form action={formAction} className="flex w-full flex-col items-center gap-4">
      <TextInput
        id="area"
        name="area"
        label="Where?"
        placeholder="e.g. Koregaon Park, Pune"
        help="A city or neighbourhood, not your address."
        maxLength={60}
        autoComplete="off"
        value={area}
        onChange={(e) => setArea(e.target.value)}
        disabled={pending}
        error={state.error}
      />
      <PrimaryButton type="submit" disabled={pending}>
        {pending ? "Starting…" : "Start"}
      </PrimaryButton>
    </form>
  );
}
