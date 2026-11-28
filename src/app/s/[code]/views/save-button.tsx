"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, type FormEvent } from "react";
import { SAVE_HANDOFF_PATH, type SaveStartState } from "@/lib/core/plan-handoff";
import { startSave } from "../save-action";
import { SecondaryButton } from "./ui";

export function SaveButton({ code }: { code: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(startSave.bind(null, code), { kind: "idle" } as SaveStartState);
  // One submission at a time: a ref, because two presses can land before `pending` re-renders.
  const busy = useRef(false);
  useEffect(() => {
    if (!pending) busy.current = false;
  }, [pending]);
  const guard = (e: FormEvent<HTMLFormElement>) => {
    if (busy.current) e.preventDefault();
    else busy.current = true;
  };
  useEffect(() => {
    if (state.kind === "ok") window.location.assign(SAVE_HANDOFF_PATH);
    else if (state.kind === "not_allowed") router.refresh();
  }, [state, router]);
  return (
    <form action={action} onSubmit={guard} className="flex w-full flex-col items-center gap-2">
      <SecondaryButton type="submit" disabled={pending}>
        Save to My Plans
      </SecondaryButton>
      {state.kind === "limited" && (
        <p role="status" className="text-body-sm text-danger">
          Too many tries. Try again in a while.
        </p>
      )}
      {state.kind === "failed" && (
        <p role="status" className="text-body-sm text-danger">
          Something went wrong. Try again?
        </p>
      )}
    </form>
  );
}
