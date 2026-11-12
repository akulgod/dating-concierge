"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { finishSwiping } from "../actions";

// Every card is swiped but finished_at isn't set (the last save was interrupted): repair it once.
export function FinishSwiping({ code }: { code: string }) {
  const router = useRouter();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    finishSwiping(code)
      .catch((err) => console.error(err))
      .finally(() => router.refresh());
  }, [code, router]);
  return <p className="text-foreground/60">Wrapping up…</p>;
}
