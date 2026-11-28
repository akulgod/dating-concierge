"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { guardSubmit } from "@/lib/core/account-client";
import type { SignInNext } from "@/lib/core/my-plans";
import { SAVE_HANDOFF_PATH } from "@/lib/core/plan-handoff";
import { PasswordInput, TextInput } from "@/app/s/[code]/views/text-field";
import { PrimaryButton } from "@/app/s/[code]/views/ui";
import { signInWithPassword } from "../actions";

export function PasswordForm({ next }: { next?: SignInNext }) {
  const [state, formAction, pending] = useActionState(signInWithPassword, { failed: false });
  const [email, setEmail] = useState("");
  const [resetKey, setResetKey] = useState(0);
  // One submission at a time: a ref, because two presses can land before `pending` re-renders.
  const busy = useRef(false);
  useEffect(() => {
    if (!pending) busy.current = false;
  }, [pending]);
  const guard = (e: FormEvent<HTMLFormElement>) => guardSubmit(busy, e);
  // Signed in with a save pending: a full page load of the save route, so its cookies reach this browser.
  useEffect(() => {
    if (state.handoff) window.location.assign(SAVE_HANDOFF_PATH);
  }, [state]);
  // A failed attempt empties the password field; the email stays.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- remounting the field is the only way to clear an uncontrolled input after an action
    if (state.failed) setResetKey((k) => k + 1);
  }, [state]);
  return (
    <form action={formAction} onSubmit={guard} className="flex w-full flex-col gap-4">
      {next && <input type="hidden" name="next" value={next} />}
      <TextInput
        id="email"
        name="email"
        label="Email"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={254}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <PasswordInput key={resetKey} id="password" name="password" label="Password" autoComplete="current-password" maxLength={1024} />
      {state.failed && (
        <p role="alert" className="text-body text-danger">
          {"That email and password didn't work."}
        </p>
      )}
      <PrimaryButton type="submit" disabled={pending || state.handoff}>
        {pending || state.handoff ? "Signing in…" : "Sign in"}
      </PrimaryButton>
    </form>
  );
}
