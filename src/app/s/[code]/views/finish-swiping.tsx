"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { finishSwiping } from "../actions";
import { SecondaryButton } from "./ui";

// Every card is swiped but finished_at isn't set (the last save was interrupted): repair it.
// router.refresh() keeps this component's state, so a failure offers a retry (which bumps
// `attempt` and re-runs the effect) rather than relying on a remount.
export function FinishSwiping({ code }: { code: string }) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [failedAttempt, setFailedAttempt] = useState<number | null>(null);

  useEffect(() => {
    let current = true;
    finishSwiping(code)
      .then((result) => {
        if (!result.ok && result.reason !== "not_allowed") throw new Error(result.reason);
        // ok, or not_allowed (the server already shows another view): let it pick.
        router.refresh();
      })
      .catch((err) => {
        console.error(err);
        if (current) setFailedAttempt(attempt);
      });
    return () => {
      current = false;
    };
  }, [code, router, attempt]);

  if (failedAttempt !== attempt) return <p className="text-body text-ink-muted">Wrapping up…</p>;
  return (
    <div role="alert" className="flex w-full flex-col items-center gap-3">
      <p className="text-body-sm text-danger">Couldn&apos;t finish up.</p>
      <SecondaryButton onClick={() => setAttempt((n) => n + 1)}>Try again</SecondaryButton>
    </div>
  );
}
