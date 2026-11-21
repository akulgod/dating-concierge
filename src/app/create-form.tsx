"use client";

import { useActionState, useState } from "react";
import { AreaCombobox } from "./area-combobox";
import { createSession, type CreateState } from "./actions";
import { PrimaryButton } from "./s/[code]/views/ui";

export function CreateForm() {
  const [state, formAction, pending] = useActionState<CreateState, FormData>(createSession, {
    error: null,
  });
  // Controlled so the typed text stays after a server error (React resets uncontrolled forms).
  const [area, setArea] = useState("");
  return (
    <form action={formAction} className="flex w-full flex-col items-center gap-4">
      <AreaCombobox
        id="area"
        name="area"
        label="Where?"
        placeholder="e.g. Koregaon Park, Pune"
        help="A city or neighbourhood, not your address."
        maxLength={60}
        value={area}
        onValueChange={setArea}
        disabled={pending}
        error={state.error}
      />
      <PrimaryButton type="submit" disabled={pending}>
        {pending ? "Starting…" : "Start"}
      </PrimaryButton>
    </form>
  );
}
