"use client";

import { useRef, useState, startTransition } from "react";
import { ActivityRow, PlaceRow } from "@/app/s/[code]/views/results";
import { SecondaryButton } from "@/app/s/[code]/views/ui";
import type { MatchItem } from "@/lib/flows/my-plans-matches";
import { retryMatch, showMatches } from "./actions";

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "shown"; items: MatchItem[] }
  | { kind: "limited" }
  | { kind: "failed" };

export function PastMatches({ planId }: { planId: string }) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [retrying, setRetrying] = useState<number | null>(null);
  // Refs, because two taps can land before a re-render.
  const busy = useRef(false);

  function show() {
    if (busy.current) return;
    busy.current = true;
    setState({ kind: "loading" });
    startTransition(async () => {
      try {
        const r = await showMatches(planId);
        if (r.kind === "ok") setState({ kind: "shown", items: r.items });
        else setState({ kind: r.kind === "limited" ? "limited" : "failed" });
      } catch {
        setState({ kind: "failed" });
      } finally {
        busy.current = false;
      }
    });
  }

  function retry(index: number) {
    if (busy.current) return;
    busy.current = true;
    setRetrying(index);
    startTransition(async () => {
      try {
        const r = await retryMatch(planId, index);
        if (r.kind === "ok_one") {
          setState((s) =>
            s.kind === "shown"
              ? { kind: "shown", items: s.items.map((it) => (it.kind === "place" && it.index === index ? r.item : it)) }
              : s,
          );
        }
      } catch {
        // The row stays as it was, with Try again still offered.
      } finally {
        busy.current = false;
        setRetrying(null);
      }
    });
  }

  if (state.kind === "loading") return <p className="text-body-sm text-ink-muted">Loading…</p>;
  if (state.kind === "shown") {
    return (
      <ul className="flex w-full flex-col gap-3">
        {state.items.map((item) => (
          <li key={item.kind === "place" ? item.index : item.activity.id} className="flex flex-col gap-2">
            {item.kind === "activity" ? (
              <ActivityRow a={item.activity} as="div" />
            ) : (
              <>
                <PlaceRow view={item.view} photos={false} as="div" />
                {item.view.status === "unavailable" && (
                  <div className="flex justify-center">
                    <SecondaryButton disabled={retrying !== null} onClick={() => retry(item.index)}>
                      {retrying === item.index ? "Loading…" : "Try again"}
                    </SecondaryButton>
                  </div>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <>
      {state.kind === "limited" && (
        <p role="status" className="text-body-sm text-ink">
          Too many tries. Try again in a while.
        </p>
      )}
      {state.kind === "failed" && (
        <p role="status" className="text-body-sm text-ink">
          {"That didn't work. Try again."}
        </p>
      )}
      <div className="flex justify-center">
        <SecondaryButton onClick={show}>Show matches</SecondaryButton>
      </div>
    </>
  );
}
